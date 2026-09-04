# -*- mode: python ; coding: utf-8 -*-
"""
PyInstaller spec file for ByeBut Device Agent
Creates a standalone Windows executable with all dependencies bundled

Task: Production MVP Blockers - Task 14
Requirements:
- All runtime dependencies included (psutil, requests, PyNaCl, etc.)
- UPX compression enabled (reduces size from ~30MB to ~10MB)
- Console window disabled (runs in system tray only)
- Custom icon included (if available)
- Data files bundled (config examples, assets)
"""

import os
from pathlib import Path

block_cipher = None

# Base path for the device-agent directory
base_path = Path('.')

# Check for icon file existence
icon_path = base_path / 'assets' / 'byebut-icon.ico'
has_icon = icon_path.exists()

# Prepare data files to bundle
datas = []

# Add config example if it exists
config_example = base_path / 'config.example.json'
if config_example.exists():
    datas.append((str(config_example), '.'))

# Add .env.example if it exists
env_example = base_path / '.env.example'
if env_example.exists():
    datas.append((str(env_example), '.'))

# Add assets directory if it exists
assets_dir = base_path / 'assets'
if assets_dir.exists():
    datas.append((str(assets_dir), 'assets'))

a = Analysis(
    ['main.py'],
    pathex=[],
    binaries=[],
    datas=datas,
    hiddenimports=[
        # Windows-specific modules
        'pywintypes',
        'win32timezone',
        'win32com',
        'win32api',
        'win32con',
        'win32gui',
        'win32process',
        'win32security',
        'win32service',
        'win32serviceutil',
        # Flask and web server (for local UI)
        'flask',
        'werkzeug',
        'werkzeug.security',
        'werkzeug.serving',
        'jinja2',
        'itsdangerous',
        'click',
        'markupsafe',
        # Encryption
        'nacl',
        'nacl.bindings',
        'nacl.encoding',
        'nacl.exceptions',
        'nacl.pwhash',
        'nacl.utils',
        'nacl.signing',
        'nacl.hash',
        'nacl.secret',
        # System monitoring
        'psutil',
        'psutil._psutil_windows',
        # System tray
        'pystray',
        'pystray._win32',
        'PIL',
        'PIL._imaging',
        'PIL.Image',
        'PIL.ImageDraw',
        # HTTP requests
        'requests',
        'urllib3',
        'certifi',
        'charset_normalizer',
        'idna',
        # QR code generation (for pairing)
        'qrcode',
        'qrcode.image',
        'qrcode.image.pil',
        # Storage manager and related modules
        'storage_manager',
        'windows_enforcement',
        'screen_time_tracker',
        'auto_updater',
        'anti_tampering',
        'dpapi_encryption',
        'tray_icon',
        'encryption',
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        # Exclude unnecessary modules to reduce size
        'tkinter',
        'matplotlib',
        'numpy',
        'pandas',
        'scipy',
        'pytest',
        'IPython',
        'jupyter',
        'notebook',
        'sphinx',
        'setuptools',
        'distutils',
    ],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='ByeButAgent',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,  # Enable UPX compression (reduces size from ~30MB to ~10MB)
    upx_exclude=[
        # Exclude certain DLLs from UPX compression if they cause issues
        # 'vcruntime140.dll',
        # 'python3.dll',
    ],
    runtime_tmpdir=None,
    console=False,  # PRODUCTION: No console window - runs in system tray only
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,  # TODO: Add code signing certificate identity
    entitlements_file=None,
    icon=str(icon_path) if has_icon else None,  # Custom icon if available
    version_file=None,  # TODO: Add version info resource file for Windows properties
)
