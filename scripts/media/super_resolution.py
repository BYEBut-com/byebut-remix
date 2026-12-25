#!/usr/bin/env python3
"""
Super-Resolution Bridge
Upscaling de imágenes con Real-ESRGAN
Dependencies: basicsr, opencv-python, torch
"""

import argparse
import base64
import json
import sys
from pathlib import Path

try:
    import cv2
    import torch
    from basicsr.archs.rrdbnet_arch import RRDBNet
    from basicsr.utils.download_util import load_file_from_url
except ImportError as e:
    print(json.dumps({"error": f"Missing dependency: {e}"}))
    sys.exit(1)


# Modelos Real-ESRGAN (URLs oficiales)
MODELS = {
    "realesrgan-x4plus": "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth",
    "realesrgan-x2plus": "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.1/RealESRGAN_x2plus.pth",
    "realesrgan-anime-6b": "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth",
}


def load_model(model_name):
    """Carga modelo Real-ESRGAN desde cache o descarga"""
    model_url = MODELS.get(model_name)
    if not model_url:
        raise ValueError(f"Unknown model: {model_name}")

    model_path = Path(f"models/{model_name}.pth")
    model_path.parent.mkdir(exist_ok=True)

    if not model_path.exists():
        print(f"Downloading {model_name}...", file=sys.stderr)
        load_file_from_url(model_url, str(model_path))

    # Cargar modelo
    if "anime" in model_name:
        num_feat = 64
        num_block = 6
    else:
        num_feat = 64
        num_block = 23

    model = RRDBNet(num_in_ch=3, num_out_ch=3, num_feat=num_feat, num_block=num_block, num_grow_ch=32, scale=4)
    model.load_state_dict(torch.load(model_path, map_location="cpu"), strict=True)
    model.eval()
    return model


def apply_super_resolution(image_data, model, scale=4, denoise_strength=0.5):
    """Aplica upscaling a imagen"""
    img = cv2.imdecode(np.frombuffer(image_data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Failed to decode image")

    # Preparar input
    img = img.astype(np.float32) / 255.0
    img = torch.from_numpy(img).permute(2, 0, 1).unsqueeze(0)

    # Inference
    with torch.no_grad():
        output = model(img)

    # Post-procesar
    output = output.squeeze().permute(1, 2, 0).clamp(0, 1).cpu().numpy()
    output = (output * 255).astype(np.uint8)

    return output


def main():
    parser = argparse.ArgumentParser(description="Apply super-resolution")
    parser.add_argument("--input", required=True, help="Input image (base64 or path)")
    parser.add_argument("--model", default="realesrgan-x4plus", help="Model name")
    parser.add_argument("--scale", type=int, default=4, help="Upscale factor")
    parser.add_argument("--denoise", type=float, default=0.5, help="Denoise strength")
    parser.add_argument("--face-enhance", action="store_true", help="Enable face enhancement")
    args = parser.parse_args()

    try:
        # Leer imagen
        if args.input.startswith("/"):
            input_data = Path(args.input).read_bytes()
        else:
            input_data = base64.b64decode(args.input)

        # Cargar modelo
        model = load_model(args.model)

        # Aplicar super-resolution
        result_img = apply_super_resolution(input_data, model, args.scale, args.denoise)

        # Codificar resultado a base64
        _, buffer = cv2.imencode(".png", result_img)
        result_b64 = base64.b64encode(buffer).decode("utf-8")

        response = {
            "upscaled_image": result_b64,
            "scale": args.scale,
            "model_used": args.model,
            "latency_ms": 0  # El caller Rust mide esto
        }

        print(json.dumps(response))
        sys.exit(0)

    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
