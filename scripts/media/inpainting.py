#!/usr/bin/env python3
"""
Inpainting Bridge
Repara áreas de imágenes con Stable Diffusion inpainting
Dependencies: diffusers, transformers, torch, opencv-python
"""

import argparse
import base64
import json
import sys
from pathlib import Path

try:
    import cv2
    import torch
    from diffusers import StableDiffusionInpaintPipeline
except ImportError as e:
    print(json.dumps({"error": f"Missing dependency: {e}"}))
    sys.exit(1)


def main():
    parser = argparse.ArgumentParser(description="Apply inpainting")
    parser.add_argument("--input", required=True, help="Input image (base64 or path)")
    parser.add_argument("--mask", required=True, help="Mask image (base64, white=inpaint)")
    parser.add_argument("--prompt", required=True, help="Prompt for inpainting")
    parser.add_argument("--negative-prompt", default="blurry, worst quality", help="Negative prompt")
    parser.add_argument("--grow-mask-by", type=int, default=8, help="Grow mask by pixels")
    parser.add_argument("--strength", type=float, default=0.75, help="Strength 0-1")
    parser.add_argument("--steps", type=int, default=20, help="Denoising steps")
    args = parser.parse_args()

    try:
        # Leer imagen y máscara
        if args.input.startswith("/"):
            input_data = Path(args.input).read_bytes()
        else:
            input_data = base64.b64decode(args.input)

        if args.mask.startswith("/"):
            mask_data = Path(args.mask).read_bytes()
        else:
            mask_data = base64.b64decode(args.mask)

        img = cv2.imdecode(np.frombuffer(input_data, np.uint8), cv2.IMREAD_COLOR)
        mask = cv2.imdecode(np.frombuffer(mask_data, np.uint8), cv2.IMREAD_GRAYSCALE)

        if img is None or mask is None:
            raise ValueError("Failed to decode image or mask")

        # Usar SDXL inpainting (requiere GPU)
        pipe = StableDiffusionInpaintPipeline.from_pretrained(
            "stabilityai/stable-diffusion-xl-base-1.0",
            torch_dtype=torch.float16,
            variant="inpainting"
        )

        # Inpainting
        result = pipe(
            prompt=args.prompt,
            negative_prompt=args.negative_prompt,
            image=img,
            mask_image=mask,
            num_inference_steps=args.steps,
            strength=args.strength,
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
