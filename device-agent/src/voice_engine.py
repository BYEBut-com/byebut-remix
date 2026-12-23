# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
Motor de voz — STT (faster-whisper local) + TTS (Daniela via Express).

- Push-to-talk: start_recording/stop_recording manual.
- Conversación continua: start_conversation() — VAD por energía detecta
  fin de habla (silencio) y transcribe solo. Barge-in: si el usuario
  habla mientras Daniela habla, la corta y lo escucha.
- TTS streameado: speak() parte el texto en oraciones, sintetiza en
  paralelo y reproduce en cola → primera frase suena en ~1s.

Todo local salvo el TTS que va al backend local :3102.
"""

import base64
import io
import os
import queue
import re
import tempfile
import threading
import urllib.request
import json
import wave
from typing import Optional, Callable, List


WHISPER_MODEL = os.getenv("BYEBUT_WHISPER_MODEL", "tiny")
WHISPER_MODEL_CONVERSATION = os.getenv("BYEBUT_WHISPER_MODEL_CONV", "small")
TTS_URL = os.getenv(
    "BYEBUT_TTS_URL",
    "http://127.0.0.1:3102/api/v1/speech/synthesize"
)
# Motor TTS: "edge" (voces neurales Microsoft, internet) o "piper" (local :3102)
TTS_ENGINE = os.getenv("BYEBUT_TTS_ENGINE", "edge")
TTS_VOICE = os.getenv("BYEBUT_TTS_VOICE", "es-UY-ValentinaNeural")
SAMPLE_RATE = 16000

# VAD por energía
SPEECH_THRESHOLD = float(os.getenv("BYEBUT_VAD_THRESHOLD", "0.012"))
SILENCE_END_MS = int(os.getenv("BYEBUT_VAD_SILENCE_MS", "900"))
MIN_SPEECH_MS = 250
MAX_UTTERANCE_S = 30

_SENTENCE_RE = re.compile(r"(?<=[.!?…])\s+")


def _split_sentences(text: str, max_len: int = 220) -> List[str]:
    """Parte texto en oraciones cortas para TTS incremental."""
    parts = []
    for sent in _SENTENCE_RE.split(text.strip()):
        sent = sent.strip()
        if not sent:
            continue
        # Sub-partir oraciones muy largas por comas
        while len(sent) > max_len:
            cut = sent.rfind(",", 0, max_len)
            if cut < max_len // 2:
                cut = max_len
            parts.append(sent[:cut].strip())
            sent = sent[cut:].lstrip(", ")
        parts.append(sent)
    return parts or [text[:max_len]]


class VoiceEngine:
    """STT + TTS + conversación continua para el chat del widget."""

    def __init__(self):
        self._whisper = None
        self._whisper_conv = None
        self._whisper_lock = threading.Lock()

        # Estado grabación manual
        self._recording = False
        self._rec_thread: Optional[threading.Thread] = None
        self._audio_chunks = []

        # Estado conversación continua
        self._conversing = False
        self._conv_thread: Optional[threading.Thread] = None

        # Estado TTS
        self._speaking = False
        self._tts_queue: "queue.Queue[Optional[bytes]]" = queue.Queue()
        self._tts_play_thread: Optional[threading.Thread] = None
        self._tts_synth_threads: List[threading.Thread] = []

        # Callbacks (se invocan desde threads → el caller debe marshalar a UI)
        self.on_transcript: Optional[Callable[[str], None]] = None
        self.on_utterance: Optional[Callable[[str], None]] = None   # modo conversación
        self.on_recording_state: Optional[Callable[[bool], None]] = None
        self.on_conversation_state: Optional[Callable[[bool], None]] = None
        self.on_barge_in: Optional[Callable[[], None]] = None
        self.on_speaking_state: Optional[Callable[[bool], None]] = None

    # ---------- Whisper (lazy) ----------

    def _get_whisper(self, model_name: str = WHISPER_MODEL):
        if model_name == WHISPER_MODEL_CONVERSATION and model_name != WHISPER_MODEL:
            if self._whisper_conv is None:
                from faster_whisper import WhisperModel
                self._whisper_conv = WhisperModel(
                    model_name, device="cpu", compute_type="int8"
                )
            return self._whisper_conv
        if self._whisper is None:
            from faster_whisper import WhisperModel
            self._whisper = WhisperModel(
                model_name, device="cpu", compute_type="int8"
            )
        return self._whisper

    # ---------- Utilidades de audio ----------

    @staticmethod
    def _rms(block) -> float:
        import numpy as np
        return float(np.sqrt(np.mean(block.astype(np.float64) ** 2)))

    def _transcribe_audio(self, audio_int16, model_name: str = WHISPER_MODEL):
        """Whisper sobre array int16 → texto. Corre en thread actual."""
        try:
            import numpy as np
            audio_f = audio_int16.astype(np.float32) / 32768.0
            model = self._get_whisper(model_name)
            segments, _ = model.transcribe(
                audio_f, language="es", beam_size=1,
                vad_filter=True, condition_on_previous_text=False
            )
            return " ".join(s.text for s in segments).strip()
        except Exception as e:
            print(f"[Voice] Whisper error: {e}")
            return ""

    # ---------- Push-to-talk manual ----------

    def start_recording(self) -> bool:
        if self._recording or self._conversing:
            return False
        try:
            import sounddevice as sd  # noqa
        except ImportError:
            print("[Voice] sounddevice no instalado")
            return False

        self._recording = True
        self._audio_chunks = []
        if self.on_recording_state:
            self.on_recording_state(True)

        def _rec():
            import sounddevice as sd
            try:
                with sd.InputStream(
                    samplerate=SAMPLE_RATE, channels=1,
                    dtype="float32", blocksize=2048,
                    callback=lambda indata, frames, ti, st: (
                        self._audio_chunks.append(indata.copy())
                        if self._recording else None
                    )
                ):
                    import time as _t
                    while self._recording:
                        _t.sleep(0.05)
            except Exception as e:
                print(f"[Voice] Recording error: {e}")
            finally:
                self._recording = False
                if self.on_recording_state:
                    self.on_recording_state(False)

        self._rec_thread = threading.Thread(target=_rec, daemon=True)
        self._rec_thread.start()
        return True

    def stop_recording(self) -> Optional[str]:
        if not self._recording:
            return None
        self._recording = False
        if self._rec_thread:
            self._rec_thread.join(timeout=3)
        audio = self._collect_audio()
        if audio is None or len(audio) < SAMPLE_RATE // 4:
            return None

        def _transcribe():
            text = self._transcribe_audio(audio)
            if text and self.on_transcript:
                self.on_transcript(text)

        threading.Thread(target=_transcribe, daemon=True).start()
        return "transcribing"

    def _collect_audio(self):
        if not self._audio_chunks:
            return None
        try:
            import numpy as np
            audio = np.concatenate(self._audio_chunks, axis=0).flatten()
            audio = np.clip(audio * 32767, -32768, 32767).astype(np.int16)
            self._audio_chunks = []
            return audio
        except Exception as e:
            print(f"[Voice] Audio concat error: {e}")
            return None

    # ---------- Conversación continua (VAD) ----------

    def start_conversation(self) -> bool:
        """Escucha continua: detecta cuando el usuario termina de hablar
        (silencio ~900ms) y transcribe solo. Barge-in incluido."""
        if self._conversing or self._recording:
            return False
        try:
            import sounddevice as sd  # noqa
            import numpy as np  # noqa
        except ImportError:
            print("[Voice] sounddevice/numpy no instalados")
            return False

        self._conversing = True
        if self.on_conversation_state:
            self.on_conversation_state(True)

        # Stream de audio con VAD por energía + worker de transcripción
        self._vad_queue = queue.Queue()
        self._conv_stop = threading.Event()

        def _stream():
            import sounddevice as sd
            import numpy as np
            import time as _t

            buf = []
            in_speech = False
            speech_blocks = 0
            silence_blocks = 0
            barge_fired = False
            block_dur = 2048 / SAMPLE_RATE
            silence_needed = max(1, int(SILENCE_END_MS / (block_dur * 1000)))
            min_blocks = max(1, int(MIN_SPEECH_MS / (block_dur * 1000)))
            max_blocks = int(MAX_UTTERANCE_S / block_dur)

            def cb(indata, frames, ti, st):
                nonlocal in_speech, speech_blocks, silence_blocks, barge_fired
                if not self._conversing:
                    return
                rms = float(np.sqrt(np.mean(indata.astype(np.float64) ** 2)))
                loud = rms > SPEECH_THRESHOLD

                # Barge-in: hablando Daniela + usuario habla → cortar TTS
                # (una sola vez por ráfaga de voz, no por cada bloque)
                if self._speaking and loud and not barge_fired:
                    barge_fired = True
                    self.stop_speaking()
                    if self.on_barge_in:
                        self.on_barge_in()
                elif not loud:
                    barge_fired = False

                if loud:
                    speech_blocks += 1
                    silence_blocks = 0
                    if not in_speech:
                        in_speech = True
                        buf.clear()
                    buf.append(indata.copy())
                elif in_speech:
                    silence_blocks += 1
                    buf.append(indata.copy())
                    total = speech_blocks + silence_blocks
                    # Fin de habla: silencio suficiente, o máximo, o bloque mínimo
                    if ((silence_blocks >= silence_needed and speech_blocks >= min_blocks)
                            or total >= max_blocks):
                        # Despachar buffers a transcripción
                        audio = np.concatenate(buf, axis=0).flatten()
                        # Recortar cola de silencio
                        trim = int(silence_blocks * 0.7)
                        if trim > 0 and len(audio) > trim * 2048:
                            audio = audio[:-trim * 2048]
                        buf.clear()
                        in_speech = False
                        speech_blocks = 0
                        silence_blocks = 0
                        if len(audio) > SAMPLE_RATE // 5:  # >200ms
                            self._vad_queue.put(audio.astype(np.float32))
                # else: silencio de fondo, no guardar

            try:
                with sd.InputStream(
                    samplerate=SAMPLE_RATE, channels=1,
                    dtype="float16", blocksize=2048, callback=cb
                ):
                    while self._conversing:
                        _t.sleep(0.1)
            except Exception as e:
                print(f"[Voice] Conv stream error: {e}")

        def _worker():
            import numpy as np
            while self._conversing:
                try:
                    audio = self._vad_queue.get(timeout=0.5)
                except queue.Empty:
                    continue
                if not self._conversing:
                    break
                # whisper espera float32 normalizado
                audio16 = np.clip(audio * 32767, -32768, 32767).astype(np.int16)
                text = self._transcribe_audio(audio16, WHISPER_MODEL_CONVERSATION)
                if text and self.on_utterance:
                    self.on_utterance(text)

        self._conv_thread = threading.Thread(target=_stream, daemon=True)
        self._worker_thread = threading.Thread(target=_worker, daemon=True)
        self._conv_thread.start()
        self._worker_thread.start()
        return True

    def stop_conversation(self):
        self._conversing = False
        if self.on_conversation_state:
            self.on_conversation_state(False)

    # ---------- TTS streameado por oraciones ----------

    def speak(self, text: str) -> bool:
        """Sintetiza por oraciones en paralelo y reproduce en cola."""
        if not text:
            return False
        sentences = _split_sentences(text, max_len=200)
        if not sentences:
            return False

        # Asegurar thread de playback
        if self._tts_play_thread is None or not self._tts_play_thread.is_alive():
            self._tts_queue = queue.Queue()
            self._tts_play_thread = threading.Thread(
                target=self._play_loop, daemon=True
            )
            self._tts_play_thread.start()

        self._speaking = True
        if self.on_speaking_state:
            self.on_speaking_state(True)

        # Sintetizar en paralelo pero encolar EN ORDEN (slot por oración)
        _PENDING = object()
        results: list = [_PENDING] * len(sentences)

        def _worker(i: int, sent: str):
            results[i] = self._synth_sentence(sent)

        threads = [
            threading.Thread(target=_worker, args=(i, s), daemon=True)
            for i, s in enumerate(sentences)
        ]
        for t in threads:
            t.start()

        def _feeder():
            import time as _t
            for r in results:
                while r is _PENDING:
                    _t.sleep(0.05)
                if r is not None:  # oración fallida → se saltea, no corta el mensaje
                    self._tts_queue.put(r)
            self._tts_queue.put(None)

        threading.Thread(target=_feeder, daemon=True).start()
        return True

    def _synth_sentence(self, text: str) -> Optional[bytes]:
        """Devuelve WAV bytes o None. Edge-TTS → fallback Piper."""
        wav = None
        try:
            if TTS_ENGINE == "edge":
                try:
                    wav = self._synth_edge(text[:500])
                except Exception as e:
                    print(f"[Voice] Edge-TTS falló ({e}) → fallback Piper")
            if wav is None:
                wav = self._synth_piper(text[:500])
        except Exception as e:
            print(f"[Voice] TTS synth error: {e}")
        return wav

    def _synth_piper(self, text: str) -> Optional[bytes]:
        """Voz local Daniela (Piper) via backend :3102 → WAV bytes."""
        payload = json.dumps({
            "text": text,
            "config": {"voice_profile": {"accent": "spanish"}}
        }).encode("utf-8")
        req = urllib.request.Request(
            TTS_URL, data=payload,
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        wav_b64 = data.get("audio_base64")
        return base64.b64decode(wav_b64) if wav_b64 else None

    def _synth_edge(self, text: str) -> Optional[bytes]:
        """Voz neuronal Edge-TTS (mp3) → ffmpeg → WAV bytes."""
        import asyncio
        import edge_tts

        async def _gen() -> bytes:
            communicate = edge_tts.Communicate(text, voice=TTS_VOICE)
            buf = io.BytesIO()
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    buf.write(chunk["data"])
            return buf.getvalue()

        mp3 = asyncio.run(_gen())
        if not mp3:
            return None
        return self._mp3_to_wav(mp3)

    @staticmethod
    def _mp3_to_wav(mp3_bytes: bytes) -> bytes:
        """mp3 → wav PCM 24kHz mono via ffmpeg (pipe, sin archivos)."""
        import subprocess
        proc = subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error",
             "-i", "pipe:0", "-f", "wav", "-acodec", "pcm_s16le",
             "-ar", "24000", "-ac", "1", "pipe:1"],
            input=mp3_bytes, capture_output=True, timeout=30
        )
        if proc.returncode != 0 or not proc.stdout:
            raise RuntimeError(f"ffmpeg mp3→wav falló: {proc.stderr[:200]}")
        return proc.stdout

    def _play_loop(self):
        while True:
            try:
                wav = self._tts_queue.get(timeout=1.0)
            except queue.Empty:
                if not self._speaking:
                    break
                continue
            if wav is None:
                # Fin de mensaje (o oración fallida)
                # Si quedan items en cola, seguir; si no, chequear speaking
                if self._tts_queue.empty():
                    self._speaking = False
                    if self.on_speaking_state:
                        self.on_speaking_state(False)
                    # Salir si no hay más trabajo pendiente
                    break
                continue
            self._play_wav_sync(wav)

    def _play_wav_sync(self, wav_bytes: bytes):
        tmp = None
        try:
            import winsound
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
                f.write(wav_bytes)
                tmp = f.name
            winsound.PlaySound(tmp, winsound.SND_FILENAME)  # bloqueante → orden
        except Exception as e:
            print(f"[Voice] Playback error: {e}")
        finally:
            if tmp:
                try:
                    os.unlink(tmp)
                except Exception:
                    pass

    def stop_speaking(self):
        """Corta TTS inmediato (barge-in o botón)."""
        self._speaking = False
        # Drenar cola
        try:
            while True:
                self._tts_queue.get_nowait()
        except queue.Empty:
            pass
        try:
            import winsound
            winsound.PlaySound(None, winsound.SND_PURGE)
        except Exception:
            pass
        if self.on_speaking_state:
            self.on_speaking_state(False)


# Standalone test
if __name__ == "__main__":
    v = VoiceEngine()
    print("=== Voice Engine Test ===")
    v.speak("Hola, soy Daniela. Esto es una prueba de voz continua.")
    import time
    time.sleep(8)
