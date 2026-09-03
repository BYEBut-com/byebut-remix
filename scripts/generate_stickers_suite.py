import os
import qrcode
import re

TARGET_DIR = r"c:\Users\byebu\Desktop\ByeBut Remix\landing-next\public\assets\stickers"
DOCS_DIR = r"c:\Users\byebu\Desktop\ByeBut Remix\docs"
os.makedirs(TARGET_DIR, exist_ok=True)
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
# 1. STICKER 1: GAMER ESCOLAR / "MODO PRO"
# ==============================================================================
def get_sticker_1_elements():
    url = "https://byebut.com/qr/gamer"
    matrix, n = generate_qr_path_and_modules(url, border=2)
    
    qr_size = 56
    qr_x = 168
    qr_y = 158
    qr_path = matrix_to_svg_path(matrix, qr_size, qr_x, qr_y)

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
    <!-- Full bleed area 66x66mm -->
    <rect x="0" y="0" width="250" height="250" rx="52" fill="url(#bgGamer)" />
    <!-- Tech grid lines -->
    <path d="M 0 50 H 250 M 0 100 H 250 M 0 150 H 250 M 0 200 H 250" stroke="#1b859d" stroke-opacity="0.08" stroke-width="1" />
    <path d="M 50 0 V 250 M 100 0 V 250 M 150 0 V 250 M 200 0 V 250" stroke="#1b859d" stroke-opacity="0.08" stroke-width="1" />

    <!-- Inner subtle border -->
    <rect x="15" y="15" width="220" height="220" rx="42" stroke="#1b859d" stroke-width="2" stroke-opacity="0.4" fill="none" />

    <!-- TOP BADGE PILL -->
    <g transform="translate(125, 29)">
      <rect x="-70" y="-12" width="140" height="24" rx="12" fill="#0c2338" stroke="#00e599" stroke-width="1.5" filter="url(#softShadow1)" />
      <text x="0" y="4" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="10" font-weight="800" fill="#00e599" letter-spacing="1">★ MODO PRO ACTIVADO ★</text>
    </g>

    <!-- CHARACTER: EMOJI GAMER CANCHERO (Centered at x=78, y=96) -->
    <g transform="translate(78, 96)" filter="url(#softShadow1)">
      <!-- Headband behind -->
      <path d="M -34 -4 C -34 -38, 34 -38, 34 -4" stroke="url(#headsetGrad)" stroke-width="8" stroke-linecap="round" fill="none" />
      <path d="M -30 -6 C -30 -34, 30 -34, 30 -6" stroke="#ff8a00" stroke-width="2" stroke-dasharray="3 3" fill="none" />

      <!-- Face Circle -->
      <circle cx="0" cy="0" r="32" fill="url(#emojiFace)" />
      <!-- Cheeks Blush -->
      <circle cx="-19" cy="11" r="5" fill="#ff5e00" opacity="0.35" />
      <circle cx="19" cy="11" r="5" fill="#ff5e00" opacity="0.35" />

      <!-- Cool Mirrored Sunglasses -->
      <path d="M -26 -8 Q -14 -12 0 -7 Q 14 -12 26 -8 Q 28 8 16 11 Q 0 8 -16 11 Q -28 8 -26 -8 Z" fill="#0a1118" stroke="#1b859d" stroke-width="1.8" />
      <!-- Glasses Lens Reflection Streaks -->
      <path d="M -22 -4 L -12 -9 L -14 6 L -20 8 Z" fill="#00e599" opacity="0.75" />
      <path d="M -6 -4 L 4 -7 L 2 5 L -4 7 Z" fill="#ff8a00" opacity="0.8" />
      <path d="M 12 -4 L 20 -7 L 18 5 L 12 7 Z" fill="#00e599" opacity="0.75" />

      <!-- Smirk -->
      <path d="M -10 16 Q 0 24 13 18" stroke="#522400" stroke-width="3" stroke-linecap="round" fill="none" />
      <circle cx="14" cy="17" r="1.5" fill="#522400" />

      <!-- Earcups -->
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

    <!-- QR CODE CONTAINER (Clean High-Contrast Optical Readability) -->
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
    <!-- Exact trim line: 60x60mm (centered: x=12.5, y=12.5, w=225, h=225, rx=44) -->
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
    qr_path = matrix_to_svg_path(matrix, qr_size, qr_x, qr_y)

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

    <!-- TOP BADGE -->
    <g transform="translate(125, 29)">
      <rect x="-78" y="-12" width="156" height="24" rx="12" fill="#042028" stroke="#00e599" stroke-width="1.2" filter="url(#shadowPacto2)" />
      <text x="0" y="4" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="800" fill="#00e599" letter-spacing="0.8">🛡️ DISPOSITIVO PROTEGIDO</text>
    </g>

    <!-- SHIELD & LOGO -->
    <g transform="translate(68, 96)" filter="url(#shadowPacto2)">
      <path d="M 0 -34 L 28 -22 C 28 8, 16 32, 0 40 C -16 32, -28 8, -28 -22 Z" fill="url(#shieldGrad)" stroke="#38bdf8" stroke-width="2" />
      <circle cx="0" cy="-2" r="15" fill="#0a2530" stroke="#ff8a00" stroke-width="1.5" />
      <path d="M -5 -8 H 2 C 5 -8 7 -6.5 7 -4 C 7 -2 5 -1 3 -0.5 C 5.5 0 7.5 1.5 7.5 4 C 7.5 7 5 8.5 2 8.5 H -5 Z M -2 -5.5 V -2 H 1.5 C 3 -2 4 -2.8 4 -3.8 C 4 -4.8 3 -5.5 1.5 -5.5 Z M -2 0.5 V 6 H 2 C 3.5 6 4.5 5 4.5 3.5 C 4.5 2 3.5 0.5 2 0.5 Z" fill="#ffffff" />
      <path d="M -8 5 C -6 1 -1 -3 6 -6 L 4 -3 L 8 -7 L 7 -2 L 5 -4 C 0 -1 -4 2 -6 6 Z" fill="url(#orangeArrowPacto)" />
    </g>

    <!-- COPY -->
    <g transform="translate(112, 72)">
      <text x="0" y="0" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="12" font-weight="900" fill="#ffffff">PACTO DIGITAL</text>
      <text x="0" y="15" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="12" font-weight="900" fill="#38bdf8">FAMILIAR 🤝</text>
      <text x="0" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#00e599">🔒 100% LocalFirst</text>
      <text x="0" y="42" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7" font-weight="500" fill="#94a3b8">Tus datos en tus manos.</text>
      <text x="0" y="52" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7" font-weight="500" fill="#94a3b8">Sin rastreo en la nube.</text>
    </g>

    <!-- CALLOUT -->
    <g transform="translate(24, 166)">
      <rect x="0" y="0" width="134" height="48" rx="10" fill="#042028" stroke="#1b859d" stroke-width="1" />
      <text x="10" y="18" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8.5" font-weight="800" fill="#ffffff">Acuerdos del Equipo</text>
      <text x="10" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="600" fill="#38bdf8">Escaneá para consultar 👉</text>
      <text x="10" y="41" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.5" font-weight="700" fill="#00e599">Horarios y bienestar acordados</text>
    </g>

    <!-- QR CODE CONTAINER -->
    <g transform="translate({qr_x - 4}, {qr_y - 4})" filter="url(#shadowPacto2)">
      <rect x="0" y="0" width="{qr_size + 8}" height="{qr_size + 8}" rx="8" fill="#ffffff" stroke="#1b859d" stroke-width="1.5" />
      <path d="{qr_path}" fill="#061a24" />
    </g>

    <!-- FOOTER -->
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
    qr_path = matrix_to_svg_path(matrix, qr_size, qr_x, qr_y)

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

    <!-- TOP BADGE PILL -->
    <g transform="translate(125, 29)">
      <rect x="-72" y="-12" width="144" height="24" rx="12" fill="#1b859d" filter="url(#shadowKit3)" />
      <text x="0" y="4" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="800" fill="#ffffff" letter-spacing="0.5">✨ KIT DE BIENVENIDA</text>
    </g>

    <!-- HEADER LOGO & GREETING -->
    <g transform="translate(25, 52)">
      <rect x="0" y="0" width="24" height="24" rx="6" fill="url(#logoTealKit)" />
      <path d="M 6 5 H 12 C 14 5 16 6 16 7.5 C 16 8.5 15.5 9.2 14.5 9.6 C 15.8 10 16.5 11 16.5 12.2 C 16.5 14 15 15 12 15 H 6 Z M 8.5 7 V 9 H 11.5 C 12.2 9 12.8 8.5 12.8 8 C 12.8 7.4 12.2 7 11.5 7 Z M 8.5 11 V 13 H 12 C 12.8 13 13.5 12.5 13.5 11.8 C 13.5 11.2 12.8 11 12 11 Z" fill="#ffffff" />
      <text x="32" y="12" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="12" font-weight="900" fill="#0a2540">¡HOLA FAMILIA!</text>
      <text x="32" y="22" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="600" fill="#64748b">Tu bienestar digital empieza hoy</text>
    </g>

    <!-- 3-STEP EASY SETUP -->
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

    <!-- CALLOUT CARD -->
    <g transform="translate(24, 166)">
      <rect x="0" y="0" width="134" height="48" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
      <text x="10" y="18" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8.5" font-weight="800" fill="#0f172a">Guía de Inicio Rápido</text>
      <text x="10" y="30" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" fill="#ff8a00">Escaneá para activar 👉</text>
      <text x="10" y="41" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="6.5" font-weight="500" fill="#64748b">byebut.com/qr/bienvenida</text>
    </g>

    <!-- QR CODE CONTAINER -->
    <g transform="translate({qr_x - 4}, {qr_y - 4})" filter="url(#shadowKit3)">
      <rect x="0" y="0" width="{qr_size + 8}" height="{qr_size + 8}" rx="8" fill="#ffffff" stroke="#1b859d" stroke-width="1.8" />
      <path d="{qr_path}" fill="#0f172a" />
    </g>

    <!-- FOOTER -->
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
# 4. STICKER 4: ESPACIO COMPARTIDO
# ==============================================================================
def get_sticker_4_elements():
    url = "https://byebut.com/qr/espacio-comun"
    matrix, n = generate_qr_path_and_modules(url, border=2)
    
    qr_size = 56
    qr_x = 168
    qr_y = 158
    qr_path = matrix_to_svg_path(matrix, qr_size, qr_x, qr_y)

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

    <!-- QR CODE CONTAINER -->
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
# 5. PLANCHA A5 AUTÓNOMA E INTEGRADA (Totalmente inline, sin enlaces externos)
# ==============================================================================
def create_standalone_plancha_a5(d1, a1, cut1, d2, a2, cut2, d3, a3, cut3, d4, a4, cut4):
    return f"""<svg width="154mm" height="216mm" viewBox="0 0 582 816" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    {d1}
    {d2}
    {d3}
    {d4}
    <linearGradient id="sheetBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a" />
      <stop offset="50%" stop-color="#0a2540" />
      <stop offset="100%" stop-color="#06121e" />
    </linearGradient>
    <filter id="sheetDropA5" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#000" flood-opacity="0.5" />
    </filter>

    <g id="symbol-sticker-1">{a1}{cut1}</g>
    <g id="symbol-sticker-2">{a2}{cut2}</g>
    <g id="symbol-sticker-3">{a3}{cut3}</g>
    <g id="symbol-sticker-4">{a4}{cut4}</g>
  </defs>

  <rect x="0" y="0" width="582" height="816" fill="url(#sheetBg)" />

  <!-- HEADER -->
  <g transform="translate(40, 36)">
    <rect x="0" y="0" width="46" height="46" rx="11" fill="#1b859d" />
    <path d="M 13 10 H 25 C 29 10 32 12 32 15 C 32 17 30 18.5 28 19.5 C 31 20.5 33 22.5 33 25 C 33 29 29 31 25 31 H 13 Z M 18 14 V 18 H 24 C 25.5 18 26.5 17 26.5 16 C 26.5 15 25.5 14 24 14 Z M 18 22 V 27 H 25 C 26.5 27 27.5 26 27.5 24.5 C 27.5 23 26.5 22 25 22 Z" fill="#ffffff" />
    <path d="M 9 28 C 11 20 18 14 30 8 L 26 12 L 34 7 L 31 15 L 28 11 C 18 16 12 22 9 28 Z" fill="#ff8a00" />

    <text x="60" y="24" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="20" font-weight="900" fill="#ffffff" letter-spacing="-0.5">ByeBut <tspan fill="#ff8a00">Stickers Inteligentes</tspan></text>
    <text x="60" y="40" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="11" font-weight="600" fill="#38bdf8">Colección de Bienestar Digital &amp; Pacto Familiar LocalFirst</text>
    
    <g transform="translate(0, 68)">
      <rect x="0" y="0" width="502" height="34" rx="8" fill="#1e293b" stroke="#334155" stroke-width="1" />
      <text x="251" y="21" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="10" font-weight="700" fill="#e2e8f0">
        ✂️ <tspan fill="#ff8a00">Despegá cada sticker</tspan> y pegalo en su lugar correspondiente • QR listo para escanear
      </text>
    </g>
  </g>

  <!-- STICKER 1 (Top-Left) -->
  <g transform="translate(32, 175) scale(0.98)" filter="url(#sheetDropA5)">
    <rect x="-4" y="-4" width="258" height="258" rx="46" fill="#00e599" opacity="0.15" />
    <use href="#symbol-sticker-1" />
    <text x="125" y="264" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="700" fill="#00e599">#1 • MODO PRO (Para termo, cuaderno o compu)</text>
  </g>

  <!-- STICKER 2 (Top-Right) -->
  <g transform="translate(304, 175) scale(0.98)" filter="url(#sheetDropA5)">
    <rect x="-4" y="-4" width="258" height="258" rx="46" fill="#38bdf8" opacity="0.15" />
    <use href="#symbol-sticker-2" />
    <text x="125" y="264" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="700" fill="#38bdf8">#2 • PACTO (Para la laptop o tablet del menor)</text>
  </g>

  <!-- STICKER 3 (Bottom-Left) -->
  <g transform="translate(32, 475) scale(0.98)" filter="url(#sheetDropA5)">
    <rect x="-4" y="-4" width="258" height="258" rx="46" fill="#1b859d" opacity="0.15" />
    <use href="#symbol-sticker-3" />
    <text x="125" y="264" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="700" fill="#cbd5e1">#3 • BIENVENIDA (Para la caja o manual de inicio)</text>
  </g>

  <!-- STICKER 4 (Bottom-Right) -->
  <g transform="translate(304, 475) scale(0.98)" filter="url(#sheetDropA5)">
    <rect x="-4" y="-4" width="258" height="258" rx="46" fill="#f59e0b" opacity="0.15" />
    <use href="#symbol-sticker-4" />
    <text x="125" y="264" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="700" fill="#f59e0b">#4 • CONVIVENCIA (Para TV, consola o living)</text>
  </g>

  <!-- FOOTER -->
  <g transform="translate(291, 785)">
    <text x="0" y="0" text-anchor="middle" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="600" fill="#64748b">
      Plancha A5 Coleccionable (148 x 210 mm) • Vinilo Mate Waterproof • Diseñado por ByeBut Uruguay
    </text>
  </g>

  <!-- CROP MARKS -->
  <g stroke="#FF00FF" stroke-width="0.75" opacity="0.6">
    <path d="M 10 20 H 22 M 20 10 V 22" />
    <path d="M 572 20 H 560 M 562 10 V 22" />
    <path d="M 10 796 H 22 M 20 806 V 794" />
    <path d="M 572 796 H 560 M 562 806 V 794" />
  </g>
</svg>"""

# ==============================================================================
# 6. PLANCHA A4 AUTÓNOMA E INTEGRADA (Totalmente inline)
# ==============================================================================
def create_standalone_plancha_a4(d1, a1, cut1, d2, a2, cut2, d3, a3, cut3, d4, a4, cut4):
    return f"""<svg width="216mm" height="303mm" viewBox="0 0 816 1145" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    {d1}
    {d2}
    {d3}
    {d4}
    <pattern id="regGrid" width="20" height="20" patternUnits="userSpaceOnUse">
      <rect width="20" height="20" fill="#ffffff" />
      <path d="M 0 0 H 20 V 20" stroke="#f1f5f9" stroke-width="0.5" />
    </pattern>

    <g id="unit-sticker-1">{a1}{cut1}</g>
    <g id="unit-sticker-2">{a2}{cut2}</g>
    <g id="unit-sticker-3">{a3}{cut3}</g>
    <g id="unit-sticker-4">{a4}{cut4}</g>
  </defs>

  <rect x="0" y="0" width="816" height="1145" fill="url(#regGrid)" />

  <!-- HEADER -->
  <g transform="translate(38, 32)">
    <text x="0" y="0" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="14" font-weight="900" fill="#0f172a">PLIEGO DE PRODUCCIÓN MASIVA A4 • STICKERS QR BYEBUT</text>
    <text x="0" y="16" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="9" font-weight="600" fill="#475569">
      12 Unidades (3x cada modelo) • Troquel por contorno magenta 100% (Spot Cut) • Vinilo Mate Autoadhesivo • 300 DPI
    </text>
  </g>

  <!-- CMYK BARS -->
  <g transform="translate(560, 20)">
    <rect x="0" y="0" width="45" height="14" fill="#00FFFF" stroke="#000" stroke-width="0.5" />
    <rect x="45" y="0" width="45" height="14" fill="#FF00FF" stroke="#000" stroke-width="0.5" />
    <rect x="90" y="0" width="45" height="14" fill="#FFFF00" stroke="#000" stroke-width="0.5" />
    <rect x="135" y="0" width="45" height="14" fill="#000000" stroke="#000" stroke-width="0.5" />
    <rect x="180" y="0" width="45" height="14" fill="#1b859d" stroke="#000" stroke-width="0.5" />
    <text x="110" y="24" text-anchor="middle" font-family="monospace" font-size="7" fill="#64748b">CMYK + SPOT TEAL</text>
  </g>

  <!-- ROW 1: 3x STICKER 1 (Gamer Escolar) -->
  <g transform="translate(38, 70) scale(0.96)"><use href="#unit-sticker-1" /></g>
  <g transform="translate(286, 70) scale(0.96)"><use href="#unit-sticker-1" /></g>
  <g transform="translate(534, 70) scale(0.96)"><use href="#unit-sticker-1" /></g>

  <!-- ROW 2: 3x STICKER 2 (Pacto Familiar) -->
  <g transform="translate(38, 330) scale(0.96)"><use href="#unit-sticker-2" /></g>
  <g transform="translate(286, 330) scale(0.96)"><use href="#unit-sticker-2" /></g>
  <g transform="translate(534, 330) scale(0.96)"><use href="#unit-sticker-2" /></g>

  <!-- ROW 3: 3x STICKER 3 (Kit Bienvenida) -->
  <g transform="translate(38, 590) scale(0.96)"><use href="#unit-sticker-3" /></g>
  <g transform="translate(286, 590) scale(0.96)"><use href="#unit-sticker-3" /></g>
  <g transform="translate(534, 590) scale(0.96)"><use href="#unit-sticker-3" /></g>

  <!-- ROW 4: 3x STICKER 4 (Espacio Compartido) -->
  <g transform="translate(38, 850) scale(0.96)"><use href="#unit-sticker-4" /></g>
  <g transform="translate(286, 850) scale(0.96)"><use href="#unit-sticker-4" /></g>
  <g transform="translate(534, 850) scale(0.96)"><use href="#unit-sticker-4" /></g>

  <!-- TARGETS -->
  <g transform="translate(18, 18)" stroke="#000000" stroke-width="0.75">
    <circle cx="0" cy="0" r="8" fill="none" />
    <circle cx="0" cy="0" r="3" fill="#000000" />
    <path d="M -14 0 H 14 M 0 -14 V 14" />
  </g>
  <g transform="translate(798, 18)" stroke="#000000" stroke-width="0.75">
    <circle cx="0" cy="0" r="8" fill="none" />
    <circle cx="0" cy="0" r="3" fill="#000000" />
    <path d="M -14 0 H 14 M 0 -14 V 14" />
  </g>
  <g transform="translate(18, 1127)" stroke="#000000" stroke-width="0.75">
    <circle cx="0" cy="0" r="8" fill="none" />
    <circle cx="0" cy="0" r="3" fill="#000000" />
    <path d="M -14 0 H 14 M 0 -14 V 14" />
  </g>
  <g transform="translate(798, 1127)" stroke="#000000" stroke-width="0.75">
    <circle cx="0" cy="0" r="8" fill="none" />
    <circle cx="0" cy="0" r="3" fill="#000000" />
    <path d="M -14 0 H 14 M 0 -14 V 14" />
  </g>

  <!-- FOOTER -->
  <g transform="translate(408, 1115)">
    <text x="0" y="0" text-anchor="middle" font-family="monospace" font-size="8.5" fill="#64748b">
      BYEBUT PRODUCTION SHEET A4 • CORTAR POR LÍNEAS MAGENTA (SPOT CUT #FF00FF) • BYEBUT.COM
    </text>
  </g>
</svg>"""

def main():
    print("Generating Standalone Print-Ready SVG Suite...")
    d1, a1, cut1 = get_sticker_1_elements()
    d2, a2, cut2 = get_sticker_2_elements()
    d3, a3, cut3 = get_sticker_3_elements()
    d4, a4, cut4 = get_sticker_4_elements()

    files = [
        ("sticker-1-gamer-escolar.svg", assemble_single_svg(d1, a1, cut1)),
        ("sticker-2-pacto-dispositivo.svg", assemble_single_svg(d2, a2, cut2)),
        ("sticker-3-onboarding-bienvenida.svg", assemble_single_svg(d3, a3, cut3)),
        ("sticker-4-espacio-comun.svg", assemble_single_svg(d4, a4, cut4)),
        ("plancha-stickers-a5.svg", create_standalone_plancha_a5(d1, a1, cut1, d2, a2, cut2, d3, a3, cut3, d4, a4, cut4)),
        ("plancha-produccion-a4.svg", create_standalone_plancha_a4(d1, a1, cut1, d2, a2, cut2, d3, a3, cut3, d4, a4, cut4))
    ]

    for filename, content in files:
        filepath = os.path.join(TARGET_DIR, filename)
        with open(filepath, "w", encoding="utf-8") as f:
            f.write(content)
        print(f"Generated standalone: {filepath} ({len(content)} bytes)")

if __name__ == "__main__":
    main()
