# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

import os
import qrcode

TARGET_STICKERS_DIR = r"c:\Users\byebu\Desktop\ByeBut Remix\landing-next\public\assets\stickers"
TARGET_LOGOS_DIR = r"c:\Users\byebu\Desktop\ByeBut Remix\landing-next\public\assets\logos"
DOCS_DIR = r"c:\Users\byebu\Desktop\ByeBut Remix\docs"
os.makedirs(TARGET_STICKERS_DIR, exist_ok=True)
os.makedirs(TARGET_LOGOS_DIR, exist_ok=True)
os.makedirs(DOCS_DIR, exist_ok=True)

def generate_qr_path_and_modules(url, border=2):
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=border
    )
    qr.add_data(url)
    qr.make(fit=True)
    matrix = qr.get_matrix()
    n = len(matrix)
    return matrix, n

def matrix_to_svg_path(matrix, size, x_offset=0, y_offset=0):
    n = len(matrix)
    scale = size / n
    paths = []
    for r in range(n):
        for c in range(n):
            if matrix[r][c]:
                x = x_offset + c * scale
                y = y_offset + r * scale
                paths.append(f"M {x:.2f} {y:.2f} h {scale:.2f} v {scale:.2f} h -{scale:.2f} Z")
    return " ".join(paths)

# ==============================================================================
# 1. STICKER 1: GAMER ESCOLAR ("MODO PRO")
# ==============================================================================
def get_sticker_1_elements():
    url = "https://byebut.com/qr/gamer"
    matrix, n = generate_qr_path_and_modules(url, border=2)
    qr_size = 56
    qr_x = 168
    qr_y = 158
    # Notice: x_offset=4, y_offset=4 inside the white container box of size 64x64
    qr_path = matrix_to_svg_path(matrix, qr_size, 4, 4)

    defs = """
    <radialGradient id="bgGamer" cx="50%" cy="35%" r="75%">
      <stop offset="0%" stop-color="#0e2a47" />
      <stop offset="60%" stop-color="#08182b" />
      <stop offset="100%" stop-color="#040c17" />
    </radialGradient>
    <radialGradient id="emojiFace" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#FFE066" />
      <stop offset="65%" stop-color="#FFB703" />
      <stop offset="100%" stop-color="#FB8500" />
    </radialGradient>
    <linearGradient id="headsetGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1b859d" />
      <stop offset="100%" stop-color="#0c4f5f" />
    </linearGradient>
    <filter id="neonGlow1" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
    <filter id="softShadow1" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="0.4" />
    </filter>
    """

    artwork = f"""
    <rect x="0" y="0" width="250" height="250" rx="52" fill="url(#bgGamer)" />
    <path d="M 0 50 H 250 M 0 100 H 250 M 0 150 H 250 M 0 200 H 250" stroke="#1b859d" stroke-opacity="0.08" stroke-width="1" />
    <path d="M 50 0 V 250 M 100 0 V 250 M 150 0 V 250 M 200 0 V 250" stroke="#1b859d" stroke-opacity="0.08" stroke-width="1" />

    <rect x="15" y="15" width="220" height="220" rx="42" stroke="#1b859d" stroke-width="2" stroke-opacity="0.4" fill="none" />

    <!-- TOP BADGE PILL -->
    <g transform="translate(125, 29)">
      <rect x="-70" y="-12" width="140" height="24" rx="12" fill="#0c2338" stroke="#00e599" stroke-width="1.5" filter="url(#softShadow1)" />
      <text x="0" y="4" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="10" font-weight="800" fill="#00e599" letter-spacing="1">★ MODO PRO ACTIVADO ★</text>
    </g>

    <!-- CHARACTER: EMOJI GAMER CANCHERO -->
    <g transform="translate(78, 96)" filter="url(#softShadow1)">
      <path d="M -34 -4 C -34 -38, 34 -38, 34 -4" stroke="url(#headsetGrad)" stroke-width="8" stroke-linecap="round" fill="none" />
      <path d="M -30 -6 C -30 -34, 30 -34, 30 -6" stroke="#ff8a00" stroke-width="2" stroke-dasharray="3 3" fill="none" />

      <circle cx="0" cy="0" r="32" fill="url(#emojiFace)" />
      <circle cx="-19" cy="11" r="5" fill="#ff5e00" opacity="0.35" />
      <circle cx="19" cy="11" r="5" fill="#ff5e00" opacity="0.35" />

      <path d="M -26 -8 Q -14 -12 0 -7 Q 14 -12 26 -8 Q 28 8 16 11 Q 0 8 -16 11 Q -28 8 -26 -8 Z" fill="#0a1118" stroke="#1b859d" stroke-width="1.8" />
      <path d="M -22 -4 L -12 -9 L -14 6 L -20 8 Z" fill="#00e599" opacity="0.75" />
      <path d="M -6 -4 L 4 -7 L 2 5 L -4 7 Z" fill="#ff8a00" opacity="0.8" />
      <path d="M 12 -4 L 20 -7 L 18 5 L 12 7 Z" fill="#00e599" opacity="0.75" />

      <path d="M -10 16 Q 0 24 13 18" stroke="#522400" stroke-width="3" stroke-linecap="round" fill="none" />
      <circle cx="14" cy="17" r="1.5" fill="#522400" />

      <g transform="translate(-35, 0)">
        <rect x="-8" y="-18" width="12" height="36" rx="6" fill="#0a2540" stroke="#1b859d" stroke-width="1.5" />
        <circle cx="-2" cy="0" r="5" fill="#ff8a00" filter="url(#neonGlow1)" />
        <path d="M -2 12 Q -8 26 12 28" stroke="#1b859d" stroke-width="3" stroke-linecap="round" fill="none" />
        <circle cx="14" cy="28" r="3.5" fill="#00e599" />
      </g>
      <g transform="translate(35, 0)">
        <rect x="-4" y="-18" width="12" height="36" rx="6" fill="#0a2540" stroke="#1b859d" stroke-width="1.5" />
        <circle cx="2" cy="0" r="5" fill="#ff8a00" filter="url(#neonGlow1)" />
      </g>
    </g>

    <!-- CATCHY COPY BESIDE EMOJI -->
    <g transform="translate(130, 75)">
      <text x="0" y="0" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="13" font-weight="900" fill="#ffffff" letter-spacing="-0.3">JUGÁ MÁS,</text>
      <text x="0" y="15" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="13" font-weight="900" fill="#ff8a00" letter-spacing="-0.3">SCROLLEÁ</text>
      <text x="0" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="13" font-weight="900" fill="#00e599" letter-spacing="-0.3">MENOS 🚀</text>
      <text x="0" y="44" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="600" fill="#94a3b8">Tu tiempo vale oro.</text>
    </g>

    <!-- CALLOUT ARROW & TEXT TO QR -->
    <g transform="translate(24, 166)">
      <rect x="0" y="0" width="134" height="48" rx="10" fill="#0b2238" stroke="#1b859d" stroke-width="1" />
      <text x="10" y="18" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8.5" font-weight="800" fill="#ffffff">¿Cuál es tu Rango?</text>
      <text x="10" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="600" fill="#38bdf8">Escaneá con tu celu 👉</text>
      <text x="10" y="41" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.5" font-weight="700" fill="#ff8a00">¡Reto gamer interactivo!</text>
    </g>

    <!-- QR CODE CONTAINER (Perfect 4px inner padding) -->
    <g transform="translate({qr_x - 4}, {qr_y - 4})" filter="url(#softShadow1)">
      <rect x="0" y="0" width="{qr_size + 8}" height="{qr_size + 8}" rx="8" fill="#ffffff" stroke="#ff8a00" stroke-width="1.5" />
      <path d="{qr_path}" fill="#0a192f" />
    </g>

    <!-- FOOTER BRAND & URL -->
    <g transform="translate(125, 228)">
      <text x="0" y="0" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#64748b" letter-spacing="0.2">
        <tspan fill="#1b859d" font-weight="800">ByeBut</tspan> • byebut.com/qr/gamer
      </text>
    </g>
    """

    die_cut = """
    <rect x="12.5" y="12.5" width="225" height="225" rx="44" stroke="#FF00FF" stroke-width="0.75" fill="none" />
    """
    return defs, artwork, die_cut

# ==============================================================================
# 2. STICKER 2: DISPOSITIVO / PACTO FAMILIAR
# ==============================================================================
def get_sticker_2_elements():
    url = "https://byebut.com/qr/pacto"
    matrix, n = generate_qr_path_and_modules(url, border=2)
    qr_size = 56
    qr_x = 168
    qr_y = 158
    qr_path = matrix_to_svg_path(matrix, qr_size, 4, 4)

    defs = """
    <radialGradient id="bgPacto" cx="50%" cy="30%" r="80%">
      <stop offset="0%" stop-color="#144e5d" />
      <stop offset="70%" stop-color="#0a2530" />
      <stop offset="100%" stop-color="#041219" />
    </radialGradient>
    <linearGradient id="shieldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1b859d" />
      <stop offset="100%" stop-color="#115565" />
    </linearGradient>
    <linearGradient id="orangeArrowPacto" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ff8a00" />
      <stop offset="100%" stop-color="#e65100" />
    </linearGradient>
    <filter id="shadowPacto2" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity="0.35" />
    </filter>
    """

    artwork = f"""
    <rect x="0" y="0" width="250" height="250" rx="52" fill="url(#bgPacto)" />
    <circle cx="125" cy="125" r="95" stroke="#1b859d" stroke-opacity="0.1" stroke-width="1.5" fill="none" />
    <circle cx="125" cy="125" r="75" stroke="#00e599" stroke-opacity="0.08" stroke-width="1" stroke-dasharray="4 4" fill="none" />

    <rect x="15" y="15" width="220" height="220" rx="42" stroke="#1b859d" stroke-width="1.5" stroke-opacity="0.35" fill="none" />

    <g transform="translate(125, 29)">
      <rect x="-78" y="-12" width="156" height="24" rx="12" fill="#042028" stroke="#00e599" stroke-width="1.2" filter="url(#shadowPacto2)" />
      <text x="0" y="4" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="800" fill="#00e599" letter-spacing="0.8">🛡️ DISPOSITIVO PROTEGIDO</text>
    </g>

    <!-- SHIELD ICON -->
    <g transform="translate(68, 96)" filter="url(#shadowPacto2)">
      <path d="M 0 -34 L 28 -22 C 28 8, 16 32, 0 40 C -16 32, -28 8, -28 -22 Z" fill="url(#shieldGrad)" stroke="#38bdf8" stroke-width="2" />
      <circle cx="0" cy="-2" r="15" fill="#0a2530" stroke="#ff8a00" stroke-width="1.5" />
      <path d="M -5 -8 H 2 C 5 -8 7 -6.5 7 -4 C 7 -2 5 -1 3 -0.5 C 5.5 0 7.5 1.5 7.5 4 C 7.5 7 5 8.5 2 8.5 H -5 Z M -2 -5.5 V -2 H 1.5 C 3 -2 4 -2.8 4 -3.8 C 4 -4.8 3 -5.5 1.5 -5.5 Z M -2 0.5 V 6 H 2 C 3.5 6 4.5 5 4.5 3.5 C 4.5 2 3.5 0.5 2 0.5 Z" fill="#ffffff" />
      <path d="M -8 5 C -6 1 -1 -3 6 -6 L 4 -3 L 8 -7 L 7 -2 L 5 -4 C 0 -1 -4 2 -6 6 Z" fill="url(#orangeArrowPacto)" />
    </g>

    <g transform="translate(112, 72)">
      <text x="0" y="0" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="12" font-weight="900" fill="#ffffff">PACTO DIGITAL</text>
      <text x="0" y="15" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="12" font-weight="900" fill="#38bdf8">FAMILIAR 🤝</text>
      <text x="0" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#00e599">🔒 100% LocalFirst</text>
      <text x="0" y="42" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7" font-weight="500" fill="#94a3b8">Tus datos en tus manos.</text>
      <text x="0" y="52" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7" font-weight="500" fill="#94a3b8">Sin rastreo en la nube.</text>
    </g>

    <g transform="translate(24, 166)">
      <rect x="0" y="0" width="134" height="48" rx="10" fill="#042028" stroke="#1b859d" stroke-width="1" />
      <text x="10" y="18" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8.5" font-weight="800" fill="#ffffff">Acuerdos del Equipo</text>
      <text x="10" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="600" fill="#38bdf8">Escaneá para consultar 👉</text>
      <text x="10" y="41" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.5" font-weight="700" fill="#00e599">Horarios y bienestar acordados</text>
    </g>

    <g transform="translate({qr_x - 4}, {qr_y - 4})" filter="url(#shadowPacto2)">
      <rect x="0" y="0" width="{qr_size + 8}" height="{qr_size + 8}" rx="8" fill="#ffffff" stroke="#1b859d" stroke-width="1.5" />
      <path d="{qr_path}" fill="#061a24" />
    </g>

    <g transform="translate(125, 228)">
      <text x="0" y="0" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#64748b" letter-spacing="0.2">
        <tspan fill="#1b859d" font-weight="800">ByeBut</tspan> • byebut.com/qr/pacto
      </text>
    </g>
    """

    die_cut = """
    <rect x="12.5" y="12.5" width="225" height="225" rx="44" stroke="#FF00FF" stroke-width="0.75" fill="none" />
    """
    return defs, artwork, die_cut

# ==============================================================================
# 3. STICKER 3: ONBOARDING / KIT DE BIENVENIDA
# ==============================================================================
def get_sticker_3_elements():
    url = "https://byebut.com/qr/bienvenida"
    matrix, n = generate_qr_path_and_modules(url, border=2)
    qr_size = 56
    qr_x = 168
    qr_y = 158
    qr_path = matrix_to_svg_path(matrix, qr_size, 4, 4)

    defs = """
    <radialGradient id="bgBienvenida" cx="50%" cy="25%" r="85%">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="60%" stop-color="#f1f5f9" />
      <stop offset="100%" stop-color="#e2e8f0" />
    </radialGradient>
    <linearGradient id="logoTealKit" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1b859d" />
      <stop offset="100%" stop-color="#13697d" />
    </linearGradient>
    <filter id="shadowKit3" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#0f172a" flood-opacity="0.12" />
    </filter>
    """

    artwork = f"""
    <rect x="0" y="0" width="250" height="250" rx="52" fill="url(#bgBienvenida)" />
    <rect x="15" y="15" width="220" height="220" rx="42" stroke="#cbd5e1" stroke-width="1.5" fill="none" />

    <g transform="translate(125, 29)">
      <rect x="-72" y="-12" width="144" height="24" rx="12" fill="#1b859d" filter="url(#shadowKit3)" />
      <text x="0" y="4" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="800" fill="#ffffff" letter-spacing="0.5">✨ KIT DE BIENVENIDA</text>
    </g>

    <g transform="translate(25, 52)">
      <rect x="0" y="0" width="24" height="24" rx="6" fill="url(#logoTealKit)" />
      <path d="M 6 5 H 12 C 14 5 16 6 16 7.5 C 16 8.5 15.5 9.2 14.5 9.6 C 15.8 10 16.5 11 16.5 12.2 C 16.5 14 15 15 12 15 H 6 Z M 8.5 7 V 9 H 11.5 C 12.2 9 12.8 8.5 12.8 8 C 12.8 7.4 12.2 7 11.5 7 Z M 8.5 11 V 13 H 12 C 12.8 13 13.5 12.5 13.5 11.8 C 13.5 11.2 12.8 11 12 11 Z" fill="#ffffff" />
      <text x="32" y="12" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="12" font-weight="900" fill="#0a2540">¡HOLA FAMILIA!</text>
      <text x="32" y="22" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="600" fill="#64748b">Tu bienestar digital empieza hoy</text>
    </g>

    <g transform="translate(25, 88)">
      <g transform="translate(0, 0)">
        <circle cx="10" cy="10" r="10" fill="#ff8a00" />
        <text x="10" y="14" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="900" fill="#ffffff">1</text>
        <text x="26" y="9" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8" font-weight="800" fill="#0f172a">Escaneá el QR</text>
        <text x="26" y="19" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.5" font-weight="500" fill="#64748b">Desde el celu del padre o madre</text>
      </g>
      <g transform="translate(0, 24)">
        <circle cx="10" cy="10" r="10" fill="#1b859d" />
        <text x="10" y="14" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="900" fill="#ffffff">2</text>
        <text x="26" y="9" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8" font-weight="800" fill="#0f172a">Vinculá en 30 segundos</text>
        <text x="26" y="19" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.5" font-weight="500" fill="#64748b">Sin passwords difíciles ni nubes</text>
      </g>
      <g transform="translate(0, 48)">
        <circle cx="10" cy="10" r="10" fill="#10b981" />
        <text x="10" y="14" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="900" fill="#ffffff">3</text>
        <text x="26" y="9" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8" font-weight="800" fill="#0f172a">¡Listo! Familia cuidada</text>
        <text x="26" y="19" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.5" font-weight="500" fill="#64748b">Equilibrio sano y datos protegidos</text>
      </g>
    </g>

    <g transform="translate(24, 166)">
      <rect x="0" y="0" width="134" height="48" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
      <text x="10" y="18" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8.5" font-weight="800" fill="#0f172a">Guía de Inicio Rápido</text>
      <text x="10" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#ff8a00">Escaneá para activar 👉</text>
      <text x="10" y="41" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.5" font-weight="500" fill="#64748b">byebut.com/qr/bienvenida</text>
    </g>

    <g transform="translate({qr_x - 4}, {qr_y - 4})" filter="url(#shadowKit3)">
      <rect x="0" y="0" width="{qr_size + 8}" height="{qr_size + 8}" rx="8" fill="#ffffff" stroke="#1b859d" stroke-width="1.8" />
      <path d="{qr_path}" fill="#0f172a" />
    </g>

    <g transform="translate(125, 228)">
      <text x="0" y="0" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#64748b" letter-spacing="0.2">
        <tspan fill="#1b859d" font-weight="800">ByeBut</tspan> • Activación Express
      </text>
    </g>
    """

    die_cut = """
    <rect x="12.5" y="12.5" width="225" height="225" rx="44" stroke="#FF00FF" stroke-width="0.75" fill="none" />
    """
    return defs, artwork, die_cut

# ==============================================================================
# 4. STICKER 4: ESPACIO COMPARTIDO (Living / TV) - FIXED OFFSET
# ==============================================================================
def get_sticker_4_elements():
    url = "https://byebut.com/qr/espacio-comun"
    matrix, n = generate_qr_path_and_modules(url, border=2)
    qr_size = 56
    qr_x = 168
    qr_y = 158
    # FIXED: x_offset=4, y_offset=4 inside white box of size 64x64
    qr_path = matrix_to_svg_path(matrix, qr_size, 4, 4)

    defs = """
    <radialGradient id="bgEspacio" cx="50%" cy="30%" r="85%">
      <stop offset="0%" stop-color="#281347" />
      <stop offset="65%" stop-color="#160a2c" />
      <stop offset="100%" stop-color="#0a0317" />
    </radialGradient>
    <linearGradient id="warmGlowGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ff8a00" />
      <stop offset="100%" stop-color="#f43f5e" />
    </linearGradient>
    <filter id="shadowEspacio4" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="0.4" />
    </filter>
    """

    artwork = f"""
    <rect x="0" y="0" width="250" height="250" rx="52" fill="url(#bgEspacio)" />
    <circle cx="45" cy="55" r="1.5" fill="#f59e0b" opacity="0.6" />
    <circle cx="215" cy="65" r="1.5" fill="#f59e0b" opacity="0.5" />
    <circle cx="35" cy="140" r="1" fill="#f59e0b" opacity="0.4" />
    <circle cx="225" cy="130" r="1.2" fill="#f59e0b" opacity="0.6" />

    <rect x="15" y="15" width="220" height="220" rx="42" stroke="#a855f7" stroke-width="1.5" stroke-opacity="0.3" fill="none" />

    <!-- TOP BADGE PILL -->
    <g transform="translate(125, 29)">
      <rect x="-80" y="-12" width="160" height="24" rx="12" fill="#1e0c38" stroke="#f59e0b" stroke-width="1.2" filter="url(#shadowEspacio4)" />
      <text x="0" y="4" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="800" fill="#f59e0b" letter-spacing="0.6">🏠 ZONA DE CONVIVENCIA</text>
    </g>

    <!-- LIVING / SCREEN ICON -->
    <g transform="translate(70, 96)" filter="url(#shadowEspacio4)">
      <rect x="-26" y="-20" width="52" height="34" rx="6" fill="#130826" stroke="#ff8a00" stroke-width="1.8" />
      <path d="M -6 14 L -10 24 H 10 L 6 14 Z" fill="#ff8a00" />
      <path d="M 0 -7 C -3 -12, -10 -10, -10 -5 C -10 1, 0 8, 0 8 C 0 8, 10 1, 10 -5 C 10 -10, 3 -12, 0 -7 Z" fill="url(#warmGlowGrad)" />
      <text x="14" y="-12" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="900" fill="#38bdf8">z</text>
      <text x="21" y="-18" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="11" font-weight="900" fill="#38bdf8">Z</text>
    </g>

    <!-- COPY -->
    <g transform="translate(116, 72)">
      <text x="0" y="0" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="12" font-weight="900" fill="#ffffff">MENOS PANTALLA,</text>
      <text x="0" y="15" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="12" font-weight="900" fill="#f59e0b">MÁS SOBREMESA</text>
      <text x="0" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#38bdf8">✨ Momento de desconexión</text>
      <text x="0" y="42" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7" font-weight="500" fill="#cbd5e1">Acá charlamos, jugamos</text>
      <text x="0" y="52" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7" font-weight="500" fill="#cbd5e1">y nos miramos a los ojos.</text>
    </g>

    <!-- CALLOUT -->
    <g transform="translate(24, 166)">
      <rect x="0" y="0" width="134" height="48" rx="10" fill="#180a30" stroke="#f59e0b" stroke-width="1" />
      <text x="10" y="18" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8.5" font-weight="800" fill="#ffffff">Desafío Familiar ⏱️</text>
      <text x="10" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="600" fill="#f59e0b">Escaneá para activar 👉</text>
      <text x="10" y="41" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.5" font-weight="700" fill="#38bdf8">Cena o juegos sin pantallas</text>
    </g>

    <!-- QR CODE CONTAINER (Cleanly Centered Inside Container Box) -->
    <g transform="translate({qr_x - 4}, {qr_y - 4})" filter="url(#shadowEspacio4)">
      <rect x="0" y="0" width="{qr_size + 8}" height="{qr_size + 8}" rx="8" fill="#ffffff" stroke="#f59e0b" stroke-width="1.5" />
      <path d="{qr_path}" fill="#160829" />
    </g>

    <!-- FOOTER -->
    <g transform="translate(125, 228)">
      <text x="0" y="0" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#64748b" letter-spacing="0.2">
        <tspan fill="#ff8a00" font-weight="800">ByeBut</tspan> • byebut.com/qr/espacio-comun
      </text>
    </g>
    """

    die_cut = """
    <rect x="12.5" y="12.5" width="225" height="225" rx="44" stroke="#FF00FF" stroke-width="0.75" fill="none" />
    """
    return defs, artwork, die_cut

# ==============================================================================
# 5. STICKER 5: HUELLA DE CARBONO & ECO-GAMER ("MENOS WATTS, MÁS PLANETA")
# ==============================================================================
def get_sticker_5_elements():
    url = "https://byebut.com/qr/co2"
    matrix, n = generate_qr_path_and_modules(url, border=2)
    qr_size = 56
    qr_x = 168
    qr_y = 158
    qr_path = matrix_to_svg_path(matrix, qr_size, 4, 4)

    defs = """
    <radialGradient id="bgCarbon" cx="50%" cy="30%" r="85%">
      <stop offset="0%" stop-color="#0a3828" />
      <stop offset="65%" stop-color="#052016" />
      <stop offset="100%" stop-color="#02100a" />
    </radialGradient>
    <linearGradient id="leafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00e599" />
      <stop offset="100%" stop-color="#059669" />
    </linearGradient>
    <filter id="shadowCarbon5" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="0.4" />
    </filter>
    """

    artwork = f"""
    <rect x="0" y="0" width="250" height="250" rx="52" fill="url(#bgCarbon)" />
    <!-- Eco Rings -->
    <circle cx="125" cy="125" r="95" stroke="#00e599" stroke-opacity="0.1" stroke-width="1.5" fill="none" />
    <circle cx="125" cy="125" r="75" stroke="#10b981" stroke-opacity="0.08" stroke-width="1" stroke-dasharray="4 4" fill="none" />

    <rect x="15" y="15" width="220" height="220" rx="42" stroke="#059669" stroke-width="1.5" stroke-opacity="0.35" fill="none" />

    <!-- TOP BADGE PILL -->
    <g transform="translate(125, 29)">
      <rect x="-82" y="-12" width="164" height="24" rx="12" fill="#042016" stroke="#00e599" stroke-width="1.2" filter="url(#shadowCarbon5)" />
      <text x="0" y="4" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="800" fill="#00e599" letter-spacing="0.6">🌱 HUELLA DE CARBONO • ECO</text>
    </g>

    <!-- ECO LEAF & EARTH HERO ICON -->
    <g transform="translate(68, 96)" filter="url(#shadowCarbon5)">
      <!-- Earth Outline Circle -->
      <circle cx="0" cy="0" r="28" fill="#062b1e" stroke="#00e599" stroke-width="2" />
      <!-- Stylized Bio-Leaf -->
      <path d="M 0 -22 C 16 -16, 22 4, 12 18 C 2 30, -18 24, -20 10 C -22 -4, -14 -18, 0 -22 Z" fill="url(#leafGrad)" />
      <!-- Leaf Center Stem -->
      <path d="M 0 -18 Q 2 2 -4 16" stroke="#042016" stroke-width="2" fill="none" />
      <!-- Sparkle / Clean Watt Badge -->
      <circle cx="14" cy="-14" r="7" fill="#ff8a00" />
      <path d="M 14 -18 L 12 -13 H 16 L 14 -10" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" fill="none" />
    </g>

    <!-- COPY -->
    <g transform="translate(112, 70)">
      <text x="0" y="0" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="11.5" font-weight="900" fill="#ffffff">MENOS WATTS,</text>
      <text x="0" y="14" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="11.5" font-weight="900" fill="#00e599">MÁS PLANETA 🌍</text>
      <text x="0" y="28" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#ff8a00">⚡ Ahorro Scope 2 y 3</text>
      <text x="0" y="39" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.8" font-weight="500" fill="#cbd5e1">Cada hora de pantalla libre</text>
      <text x="0" y="49" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.8" font-weight="500" fill="#cbd5e1">evita 45g de CO₂ en la red.</text>
    </g>

    <!-- CALLOUT CARD -->
    <g transform="translate(24, 166)">
      <rect x="0" y="0" width="134" height="48" rx="10" fill="#042016" stroke="#00e599" stroke-width="1" />
      <text x="10" y="18" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8.5" font-weight="800" fill="#ffffff">¿Cuánto CO₂ Ahorraste?</text>
      <text x="10" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="600" fill="#00e599">Escaneá con tu celu 👉</text>
      <text x="10" y="41" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.5" font-weight="700" fill="#38bdf8">Calculá tus créditos verdes</text>
    </g>

    <!-- QR CODE CONTAINER -->
    <g transform="translate({qr_x - 4}, {qr_y - 4})" filter="url(#shadowCarbon5)">
      <rect x="0" y="0" width="{qr_size + 8}" height="{qr_size + 8}" rx="8" fill="#ffffff" stroke="#00e599" stroke-width="1.5" />
      <path d="{qr_path}" fill="#02140d" />
    </g>

    <!-- FOOTER -->
    <g transform="translate(125, 228)">
      <text x="0" y="0" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#64748b" letter-spacing="0.2">
        <tspan fill="#00e599" font-weight="800">ByeBut Eco</tspan> • byebut.com/qr/co2
      </text>
    </g>
    """

    die_cut = """
    <rect x="12.5" y="12.5" width="225" height="225" rx="44" stroke="#FF00FF" stroke-width="0.75" fill="none" />
    """
    return defs, artwork, die_cut

def assemble_single_svg(defs, artwork, die_cut):
    return f"""<svg width="66mm" height="66mm" viewBox="0 0 250 250" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    {defs}
  </defs>
  <g id="layer-artwork">
    {artwork}
  </g>
  <g id="layer-safe-margin" opacity="0">
    <rect x="25" y="25" width="200" height="200" rx="36" stroke="#00ffff" stroke-dasharray="3 3" stroke-width="0.5" fill="none" />
  </g>
  <g id="layer-die-cut">
    {die_cut}
  </g>
</svg>"""

# ==============================================================================
# 6. LOGOS: 4 CONCEPTOS MODERNOS PARA BYEBUT (World-Class Branding)
# ==============================================================================
def create_logo_concept_1():
    # Concepto 1: The Modern Sovereign Loop (Equilibrio Digital Infinito)
    return """<svg width="320" height="90" viewBox="0 0 320 90" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="loopGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0ea5e9" />
      <stop offset="50%" stop-color="#14b8a6" />
      <stop offset="100%" stop-color="#ff8a00" />
    </linearGradient>
    <filter id="logoGlow1" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#0ea5e9" flood-opacity="0.3" />
    </filter>
  </defs>
  <!-- ICON: Infinity Balance 'B' -->
  <g transform="translate(10, 10)" filter="url(#logoGlow1)">
    <rect x="0" y="0" width="70" height="70" rx="20" fill="#0a192f" stroke="#1e293b" stroke-width="1.5" />
    <!-- Dynamic Sovereign Infinity Loop forming 'B' -->
    <path d="M 24 20 C 34 20, 48 24, 48 35 C 48 42, 40 45, 36 45 C 44 45, 52 50, 52 58 C 52 66, 36 68, 24 68 Z" stroke="url(#loopGrad)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none" />
    <circle cx="36" cy="35" r="4" fill="#0ea5e9" />
    <circle cx="38" cy="56" r="4" fill="#ff8a00" />
  </g>
  <!-- WORDMARK -->
  <text x="96" y="52" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="34" font-weight="900" fill="#ffffff" letter-spacing="-1">Bye<tspan fill="#ff8a00">But</tspan></text>
  <text x="98" y="68" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="10" font-weight="700" fill="#94a3b8" letter-spacing="1.5">HUMANE DIGITAL WELLNESS</text>
</svg>"""

def create_logo_concept_2():
    # Concepto 2: The Mindful Switch (Apagar la pantalla / Encender la vida)
    return """<svg width="320" height="90" viewBox="0 0 320 90" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="switchGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1b859d" />
      <stop offset="100%" stop-color="#38bdf8" />
    </linearGradient>
  </defs>
  <!-- ICON: Geometric Minimalist 'b' with switch node -->
  <g transform="translate(10, 10)">
    <rect x="0" y="0" width="70" height="70" rx="22" fill="#0b1329" stroke="#1b859d" stroke-width="1.5" />
    <!-- Straight vertical trunk -->
    <rect x="22" y="16" width="6.5" height="38" rx="3.25" fill="url(#switchGrad)" />
    <!-- Round bowl of 'b' -->
    <circle cx="38" cy="39" r="15" stroke="url(#switchGrad)" stroke-width="6" fill="none" />
    <!-- Golden Switch Spark in Center -->
    <circle cx="38" cy="39" r="5" fill="#ff8a00" />
  </g>
  <!-- WORDMARK -->
  <text x="96" y="52" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="34" font-weight="900" fill="#ffffff" letter-spacing="-1">bye<tspan fill="#38bdf8">but</tspan></text>
  <text x="98" y="68" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="10" font-weight="700" fill="#64748b" letter-spacing="1.5">LOCALFIRST • BALANCE</text>
</svg>"""

def create_logo_concept_3():
    # Concepto 3: The Connected Haven (El Abrazo Familiar / Escudo Orgánico Suave)
    return """<svg width="320" height="90" viewBox="0 0 320 90" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="tealPetal" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00e599" />
      <stop offset="100%" stop-color="#1b859d" />
    </linearGradient>
    <linearGradient id="orangePetal" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffaa00" />
      <stop offset="100%" stop-color="#ff6b00" />
    </linearGradient>
  </defs>
  <!-- ICON: Two organic curved waves that embrace forming a B -->
  <g transform="translate(10, 10)">
    <rect x="0" y="0" width="70" height="70" rx="20" fill="#071220" />
    <!-- Left Spine -->
    <path d="M 22 18 C 22 18, 22 52, 22 52" stroke="#ffffff" stroke-width="5" stroke-linecap="round" />
    <!-- Top Arc (Teal) -->
    <path d="M 22 20 C 38 16, 50 24, 44 36 C 40 44, 26 42, 22 36" fill="url(#tealPetal)" opacity="0.9" />
    <!-- Bottom Arc (Orange) -->
    <path d="M 22 36 C 42 34, 52 44, 46 54 C 40 64, 24 60, 22 52" fill="url(#orangePetal)" opacity="0.9" />
  </g>
  <!-- WORDMARK -->
  <text x="96" y="52" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="34" font-weight="900" fill="#ffffff" letter-spacing="-1">Bye<tspan fill="#00e599">But</tspan></text>
  <text x="98" y="68" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="10" font-weight="700" fill="#94a3b8" letter-spacing="1.5">FAMILY FIRST TECH</text>
</svg>"""

def create_logo_concept_4():
    # Concepto 4: The Dynamic Pulse (Neomark Geométrico de Alto Rendimiento)
    return """<svg width="320" height="90" viewBox="0 0 320 90" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="neonPulse" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38bdf8" />
      <stop offset="100%" stop-color="#ff8a00" />
    </linearGradient>
  </defs>
  <!-- ICON: Fast Geometric B with 45-degree angle slashes -->
  <g transform="translate(10, 10)">
    <rect x="0" y="0" width="70" height="70" rx="16" fill="#090f1d" stroke="#1e293b" stroke-width="1.5" />
    <path d="M 20 18 H 36 C 44 18, 50 23, 50 29 C 50 34, 45 38, 40 39 C 47 40, 52 45, 52 52 C 52 58, 44 62, 36 62 H 20 Z" stroke="url(#neonPulse)" stroke-width="4.5" stroke-linejoin="round" fill="none" />
    <path d="M 28 32 H 36 M 28 48 H 38" stroke="#ffffff" stroke-width="3" stroke-linecap="round" />
  </g>
  <!-- WORDMARK -->
  <text x="96" y="52" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="34" font-weight="900" fill="#ffffff" letter-spacing="-0.5">BYEBUT</text>
  <text x="98" y="68" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9.5" font-weight="800" fill="#ff8a00" letter-spacing="2">ZERO-KNOWLEDGE DIGITAL CARE</text>
</svg>"""

def main():
    print("Generating Updated Stickers & Logos Suite...")
    d1, a1, cut1 = get_sticker_1_elements()
    d2, a2, cut2 = get_sticker_2_elements()
    d3, a3, cut3 = get_sticker_3_elements()
    d4, a4, cut4 = get_sticker_4_elements()
    d5, a5, cut5 = get_sticker_5_elements()

    stickers = [
        ("sticker-1-gamer-escolar.svg", assemble_single_svg(d1, a1, cut1)),
        ("sticker-2-pacto-dispositivo.svg", assemble_single_svg(d2, a2, cut2)),
        ("sticker-3-onboarding-bienvenida.svg", assemble_single_svg(d3, a3, cut3)),
        ("sticker-4-espacio-comun.svg", assemble_single_svg(d4, a4, cut4)),
        ("sticker-5-huella-carbono.svg", assemble_single_svg(d5, a5, cut5)),
    ]

    for filename, content in stickers:
        filepath = os.path.join(TARGET_STICKERS_DIR, filename)
        with open(filepath, "w", encoding="utf-8") as f:
            f.write(content)
        print(f"Generated Sticker: {filename}")

    logos = [
        ("logo-concept-1-sovereign-loop.svg", create_logo_concept_1()),
        ("logo-concept-2-mindful-switch.svg", create_logo_concept_2()),
        ("logo-concept-3-connected-haven.svg", create_logo_concept_3()),
        ("logo-concept-4-dynamic-pulse.svg", create_logo_concept_4())
    ]

    for filename, content in logos:
        filepath = os.path.join(TARGET_LOGOS_DIR, filename)
        with open(filepath, "w", encoding="utf-8") as f:
            f.write(content)
        print(f"Generated Logo Concept: {filename}")

    print("Stickers and Logos generation complete.")

if __name__ == "__main__":
    main()
