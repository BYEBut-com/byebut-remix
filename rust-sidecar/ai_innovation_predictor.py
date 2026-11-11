#!/usr/bin/env python3
"""
Architecture Innovation Predictor con IA Real (Ollama)

Usa Ollama (Mistral 7B Q4_K_M) para analizar el proyecto y generar
predicciones de innovación arquitectónica específicas.

💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ
"""

import requests
import json
import os
from pathlib import Path

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL = "mistral:7b-instruct-q4_K_M"

def get_project_context():
    """Lee el contexto del proyecto para pasárselo al LLM"""
    context = ""

    # Leer AGENTS.md
    agents_path = Path("AGENTS.md")
    if agents_path.exists():
        with open(agents_path, 'r', encoding='utf-8') as f:
            content = f.read()
            context += "\n=== ESTADO DEL PROYECTO (AGENTS.md) ===\n"
            context += content[:2000]  # Reducido a 2000 caracteres
            context += "\n...\n"

    # Listar estructura de directorios (simplificado)
    context += "\n=== ESTRUCTURA DEL PROYECTO ===\n"
    for item in Path(".").iterdir():
        if item.is_dir() and not item.name.startswith('.'):
            context += f"- {item.name}\n"

    return context

def generate_innovation_predictions():
    """Genera predicciones de innovación usando Ollama"""

    print("[AI] Architecture Innovation Predictor con IA Real iniciado")
    print(f"Modelo: {MODEL}")
    print(f"URL: {OLLAMA_URL}")
    print("\n[!] ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ")
    print()

    # Obtener contexto del proyecto
    print("[READ] Leyendo contexto del proyecto...")
    project_context = get_project_context()
    print(f"[OK] Contexto cargado ({len(project_context)} caracteres)")

    # Crear prompt para el LLM (simplificado)
    prompt = f"""Analiza este proyecto: {project_context[:1000]}

Genera 3 innovaciones arquitectonicas. Responde SOLO en JSON array con este formato:
[{{"title":"Nombre","description":"Que hace","priority":50,"steps":["paso1"]}}]
Sin texto extra."""

    print("\n[AI] Generando predicciones de innovacion con IA...")
    print("   Esto puede tomar 30-60 segundos...")
    print()

    # Llamar a Ollama
    try:
        response = requests.post(OLLAMA_URL, json={
            "model": MODEL,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": 0.7,
                "top_p": 0.9,
                "top_k": 40,
                "num_predict": 2048
            }
        }, timeout=300)

        if response.status_code == 200:
            result = response.json()
            generated_text = result.get("response", "")

            print("[OK] Predicciones generadas")
            print("\n" + "="*80)
            print(generated_text)
            print("="*80)

            # Intentar parsear como JSON
            try:
                # Buscar el array JSON en la respuesta
                if "[" in generated_text and "]" in generated_text:
                    start = generated_text.index("[")
                    end = generated_text.rindex("]") + 1
                    json_str = generated_text[start:end]

                    predictions = json.loads(json_str)

                    print("\n[STRUCTURED] Predicciones estructuradas:")
                    for i, pred in enumerate(predictions, 1):
                        print(f"\n[Prediccion #{i}]")
                        print(f"   Titulo: {pred.get('title', 'N/A')}")
                        print(f"   Descripcion: {pred.get('description', 'N/A')[:100]}...")
                        print(f"   Impacto: {pred.get('impact_score', 0)}")
                        print(f"   Riesgo: {pred.get('risk_score', 0)}")
                        print(f"   Esfuerzo: {pred.get('effort_score', 0)}")
                        print(f"   Prioridad: {pred.get('priority_score', 0)}")
                        print(f"   Costo estimado: ${pred.get('estimated_cost_usd', 0)}")
                        print(f"   Tiempo estimado: {pred.get('estimated_time_hours', 0)} horas")
                        print(f"   Confianza: {pred.get('confidence_pct', 0)}%")
                        print(f"   Pasos de implementacion:")
                        for j, step in enumerate(pred.get('implementation_steps', []), 1):
                            print(f"      {j}. {step}")

                    # Recomendacion final
                    best = max(predictions, key=lambda x: x.get('priority_score', 0))
                    print("\n[RECOMMENDATION] RECOMENDACION FINAL")
                    print(f"   Arquitectura: {best.get('title', 'N/A')}")
                    print(f"   Razon: Mayor prioridad ({best.get('priority_score', 0)})")
                    print(f"   Confianza: {best.get('confidence_pct', 0)}%")

                    # Guardar en archivo
                    with open("ai_innovation_predictions.json", "w", encoding='utf-8') as f:
                        json.dump(predictions, f, indent=2, ensure_ascii=False)
                    print("\n[OK] Predicciones guardadas en ai_innovation_predictions.json")

                else:
                    print("\n[WARNING] No se encontro JSON array en la respuesta")

            except json.JSONDecodeError as e:
                print(f"\n[WARNING] Error parseando JSON: {e}")
                print("La respuesta generada no esta en formato JSON valido")

        else:
            print(f"[ERROR] Error de Ollama: {response.status_code}")
            print(response.text)

    except requests.exceptions.Timeout:
        print("[ERROR] Timeout: Ollama tardo demasiado en responder")
    except requests.exceptions.ConnectionError:
        print("[ERROR] Error de conexion: Asegurate de que Ollama este corriendo en localhost:11434")
    except Exception as e:
        print(f"[ERROR] Error: {e}")

    print("\n[!] ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ")

if __name__ == "__main__":
    # Cambiar al directorio del proyecto
    os.chdir(r"C:\Users\byebu\Desktop\ByeBut Remix")
    generate_innovation_predictions()
