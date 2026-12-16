#!/usr/bin/env python3
"""
transcribe.py — Transcribe WAV recordings with faster-whisper (CTranslate2).

Usage:
  python scripts/audio/transcribe.py <wav-file> [--model tiny|base|small] [--out-dir knowledge/audio-transcripts]

Outputs <name>.transcript.json (segments with timestamps) and <name>.transcript.md
"""
import argparse
import json
import sys
import time
import wave
from pathlib import Path

import numpy as np


def load_wav_16k(path: str) -> np.ndarray:
    """Read WAV -> mono float32 @16kHz using only stdlib (no av/ffmpeg needed)."""
    with wave.open(path, "rb") as w:
        n_channels = w.getnchannels()
        sw = w.getsampwidth()
        src_rate = w.getframerate()
        n_frames = w.getnframes()
        raw = w.readframes(n_frames)

    if sw == 2:
        data = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    elif sw == 4:
        data = np.frombuffer(raw, dtype=np.int32).astype(np.float32) / 2147483648.0
    elif sw == 1:
        data = (np.frombuffer(raw, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    else:
        raise ValueError(f"unsupported sample width {sw}")

    if n_channels > 1:
        data = data.reshape(-1, n_channels).mean(axis=1)

    # Linear resample to 16kHz if needed
    if src_rate != 16000:
        ratio = src_rate / 16000.0
        out_len = int(len(data) / ratio)
        idx = np.arange(out_len) * ratio
        i0 = np.floor(idx).astype(int)
        frac = (idx - i0).astype(np.float32)
        i1 = np.minimum(i0 + 1, len(data) - 1)
        data = data[i0] * (1 - frac) + data[i1] * frac

    return data.astype(np.float32)


def main() -> int:
    # Windows console defaults to cp1252 — Whisper output can contain any unicode
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    p = argparse.ArgumentParser()
    p.add_argument("wav")
    p.add_argument("--model", default="tiny", choices=["tiny", "base", "small"])
    p.add_argument("--out-dir", default="knowledge/audio-transcripts")
    p.add_argument("--language", default=None, help="e.g. 'es' — auto-detect if omitted")
    args = p.parse_args()

    wav_path = Path(args.wav)
    if not wav_path.exists():
        print(f"error: {wav_path} not found", file=sys.stderr)
        return 1

    name = wav_path.stem
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    audio = load_wav_16k(str(wav_path))
    duration = len(audio) / 16000.0
    print(f"[wav] {name}: {duration:.1f}s @16kHz mono", flush=True)

    from faster_whisper import WhisperModel

    t0 = time.time()
    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    print(f"[model] {args.model} loaded in {time.time() - t0:.1f}s", flush=True)

    t0 = time.time()
    segments_iter, info = model.transcribe(
        audio,
        language=args.language,
        beam_size=1,
        vad_filter=True,
        vad_parameters=dict(min_silence_duration_ms=500),
        condition_on_previous_text=False,
    )

    segments = []
    for i, s in enumerate(segments_iter):
        seg = {
            "index": i,
            "start_s": round(s.start, 2),
            "end_s": round(s.end, 2),
            "text": s.text.strip(),
        }
        segments.append(seg)
        print(f"[{s.start:7.1f}-{s.end:7.1f}] {s.text.strip()[:100]}", flush=True)

    transcript = " ".join(s["text"] for s in segments if s["text"])
    transcript = " ".join(transcript.split())
    elapsed = time.time() - t0

    result = {
        "source": name,
        "source_file": str(wav_path),
        "model": args.model,
        "language": info.language,
        "language_probability": round(info.language_probability, 3),
        "duration_seconds": round(duration, 2),
        "transcribed_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "processing_seconds": round(elapsed, 1),
        "realtime_factor": round(elapsed / max(duration, 0.001), 2),
        "segments": segments,
        "transcript": transcript,
    }

    json_path = out_dir / f"{name}.transcript.json"
    md_path = out_dir / f"{name}.transcript.md"
    json_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    md = [
        f"# Transcript: {name}",
        "",
        f"- **Fuente**: `{wav_path}`",
        f"- **Duración**: {duration:.1f}s",
        f"- **Modelo**: faster-whisper `{args.model}` ({info.language}, p={info.language_probability:.2f})",
        f"- **Proceso**: {elapsed:.1f}s (RTF {elapsed / max(duration, 0.001):.2f}x)",
        f"- **Chars**: {len(transcript)}",
        "",
        "## Transcripción completa",
        "",
        transcript or "_(sin texto reconocido)_",
        "",
        "## Segmentos",
        "",
        *[f"**[{s['start_s']}s → {s['end_s']}s]** {s['text'] or '_(vacío)_'}" for s in segments],
    ]
    md_path.write_text("\n".join(md), encoding="utf-8")

    print(f"\n[done] {len(segments)} segmentos en {elapsed:.1f}s (RTF {elapsed / max(duration, 0.001):.2f}x)")
    print(f"[out] {json_path}")
    print(f"[out] {md_path}")
    print(f"[text] {len(transcript)} chars")
    return 0


if __name__ == "__main__":
    sys.exit(main())
