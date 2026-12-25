#!/usr/bin/env python3
"""
Outpainting Bridge
Extiende imágenes más allá de límites originales
Dependencies: diffusers, transformers, torch, opencv-python
"""

import argparse
import base64
import json
import sys
import numpy as np
from pathlib import Path

try:
    import cv2
    import torch
    from diffusers import StableDiffusionInpaintPipeline
except ImportError as e:
    print(json.dumps({"error": f"Missing dependency: {e}"}))
    sys.exit(1)


def pad_image(img, direction, pad_pixels):
    """Añade espacio vacío en dirección especificada"""
    h, w = img.shape[:2]
    if direction == "left":
        padded = np.zeros((h, pad_pixels, 3), dtype=np.uint8)
        return np.concatenate([padded, img], axis=1)
    elif direction == "right":
        padded = np.zeros((h, pad_pixels, 3), dtype=np.uint8)
        return np.concatenate([img, padded], axis=1)
    elif direction == "top":
        padded = np.zeros((pad_pixels, w, 3), dtype=np.uint8)
        return np.concatenate([padded, img], axis=0)
    elif direction == "bottom":
        padded = np.zeros((pad_pixels, w, 3), dtype=np.uint8)
        return np.concatenate([img, padded], axis=0)
    elif direction == "all":
        padded = np.zeros((h + 2 * pad_pixels, w + 2 * pad_pixels, 3), dtype=np.uint8)
        padded[pad_pixels:-pad_pixels, pad_pixels:-pad_pixels] = img
        return padded
    else:
        return img


def main():
    parser = argparse.ArgumentParser(description="Apply outpainting")
    parser.add_argument("--input", required=True, help="Input image (base64 or path)")
    parser.add_argument("--direction", default="all", help="Outpaint direction")
    parser.add_argument("--prompt", required=True, help="Prompt for outpainting")
    parser.add_argument("--negative-prompt", default="blurry, worst quality", help="Negative prompt")
    parser.add_argument("--pad-pixels", type=int, default=256, help="Pad pixels")
    parser.add_argument("--steps", type=int, default=30, help="Denoising steps")
    args = parser.parse_args()

    try:
        # Leer imagen
        if args.input.startswith("/"):
            input_data = Path(args.input).read_bytes()
        else:
            input_data = base64.b64decode(args.input)

        img = cv2.imdecode(np.frombuffer(input_data, np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("Failed to decode image")

        # Pad imagen
        padded = pad_image(img, args.direction, args.pad_pixels)

        # Crear máscara (blanco = área nueva)
        h, w = padded.shape[:2]
        mask = np.zeros((h, w), dtype=np.uint8)
        if args.direction == "left":
            mask[:, :args.pad_pixels] = 255
        elif args.direction == "right":
            mask[:, -args.pad_pixels:] = 255
        elif args.direction == "top":
            mask[:args.pad_pixels, :] = 255
        elif args.direction == "bottom":
            mask[-args.pad_pixels:, :] = 255
        elif args.direction == "all":
            mask[:args.pad_pixels, :] = 255
            mask[-args.pad_pixels:, :] = 255
            mask[:, :args.pad_pixels] = 255
            mask[:, -args.pad_pixels:] = 255

        # Usar SDXL inpainting
        pipe = StableDiffusionInpaintPipeline.from_pretrained(
            "stabilityai/stable-diffusion-xl-base-1.0",
            torch_dtype=torch.float16,
            variant="inpainting"
        )

        # Outpainting
        result = pipe(
            prompt=args.prompt,
            negative_prompt=args.negative_prompt,
            image=padded,
            mask_image=mask,
            num_inference_steps=args.steps,
            strength=0.8,
            guidance_scale=7.5
        ).images[0]

        # Codificar resultado
        _, buffer = cv2.imencode(".png", result)
        result_b64 = base64.b64encode(buffer).decode("utf-8")

        response = {
            "result_image": result_b64,
            "model_used": "stable-diffusion-xl-inpainting",
            "latency_ms": 0
        }

        print(json.dumps(response))
        sys.exit(0)

    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
