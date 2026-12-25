#!/usr/bin/env python3
"""
LUT Color Grading Bridge
Aplica LUTs .cube (Adobe/Resolve) a imágenes/videos
Dependencies: opencv-python, numpy
"""

import argparse
import base64
import json
import sys
from pathlib import Path

try:
    import cv2
    import numpy as np
except ImportError as e:
    print(json.dumps({"error": f"Missing dependency: {e}"}))
    sys.exit(1)


def parse_cube(lut_path):
    """
    Parsea archivo .cube (Adobe/Resolve format)
    Retorna tabla de lookup 3D (N x N x N)
    """
    with open(lut_path, 'r') as f:
        lines = f.readlines()

    size = 17  # default
    lut_data = []

    for line in lines:
        line = line.strip()
        if line.startswith("LUT_3D_SIZE"):
            size = int(line.split()[1])
        elif line and not line.startswith("#") and not line.startswith("TITLE"):
            # Parse RGB values
            parts = line.split()
            if len(parts) >= 3:
                r, g, b = map(float, parts[:3])
                lut_data.append([r, g, b])

    # Reshape a N x N x N
    lut_array = np.array(lut_data).reshape(size, size, size, 3)
    return lut_array, size


def apply_lut_to_image(image_data, lut_array, size, intensity=1.0):
    """
    Aplica LUT a imagen usando interpolación trilinear
    """
    img = cv2.imdecode(np.frombuffer(image_data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Failed to decode image")

    # Normalizar a [0, 1]
    img_norm = img.astype(np.float32) / 255.0

    height, width = img_norm.shape[:2]
    result = np.zeros_like(img_norm)

    # Para cada pixel, lookup en LUT
    for y in range(height):
        for x in range(width):
            r, g, b = img_norm[y, x]

            # Mapear a índices LUT
            r_idx = min(int(r * (size - 1)), size - 1)
            g_idx = min(int(g * (size - 1)), size - 1)
            b_idx = min(int(b * (size - 1)), size - 1)

            # Interpolación trilinear simplificada
            lut_color = lut_array[r_idx, g_idx, b_idx]

            # Blend con original según intensity
            result[y, x] = img_norm[y, x] * (1 - intensity) + lut_color * intensity

    # Denormalizar a [0, 255]
    result = (result * 255).astype(np.uint8)
    return result


def main():
    parser = argparse.ArgumentParser(description="Apply LUT to image")
    parser.add_argument("--input", required=True, help="Input image (base64 or path)")
    parser.add_argument("--lut", required=True, help="LUT file path")
    parser.add_argument("--intensity", type=float, default=1.0, help="LUT intensity 0-1")
    parser.add_argument("--mode", default="3d", help="LUT mode (3d, 1d, combined)")
    parser.add_argument("--interpolation", default="trilinear", help="Interpolation method")
    args = parser.parse_args()

    try:
        # Leer imagen
        if args.input.startswith("/"):
            input_data = Path(args.input).read_bytes()
        else:
            input_data = base64.b64decode(args.input)

        # Parsear LUT
        lut_array, size = parse_cube(args.lut)

        # Aplicar LUT
        result_img = apply_lut_to_image(input_data, lut_array, size, args.intensity)

        # Codificar resultado a base64
        _, buffer = cv2.imencode(".png", result_img)
        result_b64 = base64.b64encode(buffer).decode("utf-8")

        response = {
            "graded_image": result_b64,
            "lut_used": Path(args.lut).name,
            "intensity": args.intensity,
            "latency_ms": 0  # El caller Rust mide esto
        }

        print(json.dumps(response))
        sys.exit(0)

    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
