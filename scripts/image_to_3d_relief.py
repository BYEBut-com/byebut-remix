#!/usr/bin/env python3
"""
Conversor local CPU: imagen PNG/JPG -> malla 3D sólida (relieve / heightmap watertight).
Exporta a STL binario o OBJ sin GPU ni API keys externas.

Uso:
    python scripts/image_to_3d_relief.py input.png output.stl --width 80 --max-height 8 --base 2 --res 96
"""

import argparse
import os
import struct
import sys
import numpy as np
from PIL import Image


def load_heightmap(image_path: str, resolution: int, invert: bool = False) -> np.ndarray:
    """Carga una imagen y devuelve una matriz 2D normalizada [0, 1] de altura."""
    img = Image.open(image_path).convert("RGBA")
    # Componer sobre blanco para manejar PNGs transparentes (ej. logos)
    bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
    comp = Image.alpha_composite(bg, img).convert("L")

    w, h = comp.size
    if w >= h:
        new_w = resolution
        new_h = max(8, int(round(h * (resolution / float(w)))))
    else:
        new_h = resolution
        new_w = max(8, int(round(w * (resolution / float(h)))))

    comp = comp.resize((new_w, new_h), Image.Resampling.LANCZOS)
    arr = np.asarray(comp, dtype=np.float32) / 255.0
    if not invert:
        # Por defecto: zonas oscuras más altas (útil para logos/dibujos sobre fondo claro)
        arr = 1.0 - arr
    return arr


def build_solid_relief_mesh(
    heightmap: np.ndarray,
    width_mm: float = 80.0,
    max_height_mm: float = 8.0,
    base_mm: float = 2.0,
):
    """Construye vértices y triángulos de un bloque sólido con relieve en la cara superior."""
    rows, cols = heightmap.shape
    scale = width_mm / float(cols - 1)
    depth_mm = scale * float(rows - 1)

    xs = np.linspace(-width_mm / 2.0, width_mm / 2.0, cols, dtype=np.float32)
    ys = np.linspace(depth_mm / 2.0, -depth_mm / 2.0, rows, dtype=np.float32)
    gx, gy = np.meshgrid(xs, ys)
    gz_top = base_mm + heightmap * max_height_mm
    gz_bot = np.zeros_like(gz_top)

    n_grid = rows * cols
    top_verts = np.stack([gx.ravel(), gy.ravel(), gz_top.ravel()], axis=1)
    bot_verts = np.stack([gx.ravel(), gy.ravel(), gz_bot.ravel()], axis=1)
    verts = np.vstack([top_verts, bot_verts])

    def idx_top(r: int, c: int) -> int:
        return r * cols + c

    def idx_bot(r: int, c: int) -> int:
        return n_grid + r * cols + c

    faces = []

    # Superficie superior y base inferior
    for r in range(rows - 1):
        for c in range(cols - 1):
            t00 = idx_top(r, c)
            t01 = idx_top(r, c + 1)
            t10 = idx_top(r + 1, c)
            t11 = idx_top(r + 1, c + 1)
            faces.append((t00, t10, t11))
            faces.append((t00, t11, t01))

            b00 = idx_bot(r, c)
            b01 = idx_bot(r, c + 1)
            b10 = idx_bot(r + 1, c)
            b11 = idx_bot(r + 1, c + 1)
            faces.append((b00, b11, b10))
            faces.append((b00, b01, b11))

    # Paredes laterales (watertight)
    for c in range(cols - 1):
        # Norte (r=0)
        faces.append((idx_top(0, c), idx_top(0, c + 1), idx_bot(0, c + 1)))
        faces.append((idx_top(0, c), idx_bot(0, c + 1), idx_bot(0, c)))
        # Sur (r=rows-1)
        r = rows - 1
        faces.append((idx_top(r, c), idx_bot(r, c + 1), idx_top(r, c + 1)))
        faces.append((idx_top(r, c), idx_bot(r, c), idx_bot(r, c + 1)))

    for r in range(rows - 1):
        # Oeste (c=0)
        faces.append((idx_top(r, 0), idx_bot(r + 1, 0), idx_top(r + 1, 0)))
        faces.append((idx_top(r, 0), idx_bot(r, 0), idx_bot(r + 1, 0)))
        # Este (c=cols-1)
        c = cols - 1
        faces.append((idx_top(r, c), idx_top(r + 1, c), idx_bot(r + 1, c)))
        faces.append((idx_top(r, c), idx_bot(r + 1, c), idx_bot(r, c)))

    return verts, np.asarray(faces, dtype=np.int32)


def write_obj(path: str, verts: np.ndarray, faces: np.ndarray) -> None:
    with open(path, "w", encoding="utf-8") as f:
        f.write("# ByeBut local image-to-3d relief mesh\n")
        for v in verts:
            f.write(f"v {v[0]:.4f} {v[1]:.4f} {v[2]:.4f}\n")
        for a, b, c in faces:
            f.write(f"f {a + 1} {b + 1} {c + 1}\n")


def write_stl_binary(path: str, verts: np.ndarray, faces: np.ndarray) -> None:
    tris = verts[faces]  # (F, 3, 3)
    v0 = tris[:, 0, :]
    v1 = tris[:, 1, :]
    v2 = tris[:, 2, :]
    normals = np.cross(v1 - v0, v2 - v0)
    lens = np.linalg.norm(normals, axis=1, keepdims=True)
    lens[lens == 0] = 1.0
    normals = normals / lens

    header = b"ByeBut Image-to-3D Relief STL".ljust(80, b"\x00")
    with open(path, "wb") as f:
        f.write(header)
        f.write(struct.pack("<I", len(faces)))
        for i in range(len(faces)):
            n = normals[i]
            p0, p1, p2 = v0[i], v1[i], v2[i]
            f.write(
                struct.pack(
                    "<12fH",
                    float(n[0]), float(n[1]), float(n[2]),
                    float(p0[0]), float(p0[1]), float(p0[2]),
                    float(p1[0]), float(p1[1]), float(p1[2]),
                    float(p2[0]), float(p2[1]), float(p2[2]),
                    0,
                )
            )


def main() -> int:
    parser = argparse.ArgumentParser(description="Convert PNG/JPG to solid 3D relief mesh (STL/OBJ)")
    parser.add_argument("input", help="Path to input image (PNG/JPG)")
    parser.add_argument("output", help="Path to output mesh (.stl or .obj)")
    parser.add_argument("--width", type=float, default=80.0, help="Target width in mm")
    parser.add_argument("--max-height", type=float, default=8.0, help="Relief height in mm")
    parser.add_argument("--base", type=float, default=2.0, help="Solid base thickness in mm")
    parser.add_argument("--res", type=int, default=96, help="Grid resolution along longest side")
    parser.add_argument("--invert", action="store_true", help="Make bright pixels higher instead of dark")
    parser.add_argument("--preview", default="", help="Optional PNG preview output path")
    args = parser.parse_args()

    if not os.path.isfile(args.input):
        print(f"ERROR: input not found: {args.input}", file=sys.stderr)
        return 1

    hm = load_heightmap(args.input, resolution=max(16, min(256, args.res)), invert=args.invert)
    verts, faces = build_solid_relief_mesh(
        hm,
        width_mm=args.width,
        max_height_mm=args.max_height,
        base_mm=args.base,
    )

    out_ext = os.path.splitext(args.output)[1].lower()
    if out_ext == ".obj":
        write_obj(args.output, verts, faces)
    else:
        write_stl_binary(args.output, verts, faces)

    if args.preview:
        prev = (hm * 255.0).clip(0, 255).astype(np.uint8)
        Image.fromarray(prev, mode="L").resize((512, max(128, int(512 * hm.shape[0] / hm.shape[1]))), Image.Resampling.NEAREST).save(args.preview)

    print(f"OK verts={len(verts)} faces={len(faces)} out={args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
