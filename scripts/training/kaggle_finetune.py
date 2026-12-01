# %% [markdown]
# # ByeBut SFT — fine-tune LoRA sin GPU propia (Kaggle/Colab)
#
# Dataset: `byebut_sft_v1.jsonl` (1.583 records chatml curados de la battery).
# GPU: Kaggle T4/P100 (~30h/sem gratis) o Colab T4.
# Salida: adapter LoRA + GGUF listo para `llama-server` local.
#
# Setup en Kaggle: Settings → Accelerator → GPU (T4 x2 o P100). Subí
# `byebut_sft_v1.jsonl` como dataset privado o arrastralo al kernel.

# %%
# Instalar unsloth (incluye trl, peft, datasets, accelerate)
# Nota: en notebook usar `!pip install ...`; en script-kernel de Kaggle
# las líneas `!` no son válidas → subprocess.
import subprocess, sys
subprocess.run([sys.executable, "-m", "pip", "install", "-q",
    "unsloth[colab-new] @ git+https://github.com/unslothai/unsloth.git", "--no-deps"], check=True)
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--upgrade",
    "huggingface_hub", "trl", "peft", "accelerate", "datasets", "bitsandbytes",
    "sentencepiece", "protobuf", "modelscope"], check=True)

# %%
import json, random, torch
from datasets import Dataset

# ── Cargar dataset chatml ────────────────────────────────────────────
# Ajustá la ruta: en Kaggle suele ser /kaggle/input/<dataset>/byebut_sft_v1.jsonl
PATH = "/kaggle/input/byebut-sft/byebut_sft_v1.jsonl"
rows = []
with open(PATH) as f:
    for line in f:
        line = line.strip()
        if line:
            rows.append(json.loads(line))
print(f"records: {len(rows)}")

# Unsloth espera texto con chat template aplicado
def to_text(ex):
    msgs = ex["messages"]
    return {"text": tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=False)}

# %%
# Modelo base: Qwen3-4B-Instruct-2507 — generación nueva, español nativo
# superior, instruct sin thinking-mode (ideal para SFT). ~2.5GB en Q4,
# corre usable en CPU para tareas de agentes.
# Upgrade path: unsloth/Qwen3-8B-bnb-4bit si aceptás ~3-6 tok/s en CPU.
# Segundo adapter futuro: fine-tune aparte con datos de código del repo.
from unsloth import FastLanguageModel

model, tokenizer = FastLanguageModel.from_pretrained(
    model_name="unsloth/Qwen3-4B-Instruct-2507-bnb-4bit",
    max_seq_length=2048,
    dtype=None,
    load_in_4bit=True,
)

model = FastLanguageModel.get_peft_model(
    model,
    r=16,                    # rank LoRA — 16 es buen balance calidad/tamaño
    lora_alpha=16,
    lora_dropout=0,
    bias="none",
    use_gradient_checkpointing="unsloth",
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj",
                    "gate_proj", "up_proj", "down_proj"],
    random_state=42,
)

# %%
# Preparar dataset con chat template
random.seed(42)
ds = Dataset.from_list(rows).shuffle(seed=42)
ds = ds.map(to_text, remove_columns=ds.column_names)

# %%
# Entrenar — 2 epochs alcanza para 1.5K records de calidad
from trl import SFTTrainer, SFTConfig

trainer = SFTTrainer(
    model=model,
    tokenizer=tokenizer,
    train_dataset=ds,
    dataset_text_field="text",
    max_seq_length=2048,
    args=SFTConfig(
        per_device_train_batch_size=4,
        gradient_accumulation_steps=4,
        num_train_epochs=2,
        learning_rate=2e-4,
        lr_scheduler_type="cosine",
        warmup_ratio=0.03,
        logging_steps=10,
        save_strategy="epoch",
        output_dir="/kaggle/working/byebut-lora",
        report_to="none",
        seed=42,
    ),
)
trainer.train()

# %% [markdown]
# ## Exportar GGUF directo (listo para llama-server local)
# Unsloth fusiona el LoRA y cuantiza a Q4_K_M — el .gguf resultante corre
# con el `llama-server.exe` que ya está en el repo (sin Ollama, sin GPU).

# %%
model.save_pretrained_gguf(
    "/kaggle/working/byebut-qwen3-4b-Q4_K_M.gguf",
    tokenizer,
    quantization_method="q4_k_m",
)
print("GGUF exportado → /kaggle/working/byebut-qwen3-4b-Q4_K_M.gguf")

# %% [markdown]
# ## Deploy local (en tu máquina, después de bajar el .gguf)
#
# 1. Copiar el .gguf a `models/byebut-qwen3-4b-Q4_K_M.gguf`
# 2. Levantar llama-server (binario ya existe, NO necesita Ollama):
#    `llama-server.exe -m models/byebut-qwen3-4b-Q4_K_M.gguf --port 8086 -c 4096`
# 3. En `ecosystem.config.cjs` del llm-sidecar:
#    `BYEBUT_LLM_DISABLE_LOCAL: '0'` + apuntar `llama_bin`/`OLLAMA_MODELS`
#    al modelo propio → provider `byebut-local` en :8092.
# 4. Fallback intacto: si el local falla, :8092 sigue yendo a Groq/Gemini.
