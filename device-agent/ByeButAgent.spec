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

FIXED: Added cffi hidden import to resolve PyNaCl _cffi_backend error
"""

import os
from pathlib import Path
from PyInstaller.utils.hooks import collect_all

block_cipher = None

# cffi ships _cffi_backend as a compiled extension that PyNaCl loads
# dynamically. Hidden imports alone do NOT guarantee the .pyd is bundled —
# collect_all grabs binaries, datas and hiddenimports for the whole package.
cffi_datas, cffi_binaries, cffi_hiddenimports = collect_all('cffi')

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
    binaries=cffi_binaries,
    datas=datas + cffi_datas,
    hiddenimports=[
        # CRITICAL: cffi backend for PyNaCl (fixes _cffi_backend error)
        '_cffi_backend',
        'cffi',
        'cffi.backend_ctypes',
        'nacl',
        'nacl.signing',
        'nacl.encoding',
        'nacl.bindings',
        'nacl.bindings.crypto_aead',
        'nacl.bindings.crypto_box',
        'nacl.bindings.crypto_secretbox',
        'nacl.bindings.crypto_sign',
        'nacl.bindings.crypto_core',
        'nacl.bindings.crypto_hash',
        'nacl.bindings.crypto_kx',
        'nacl.bindings.crypto_scalarmult',
        'nacl.bindings.randombytes',
    ] + cffi_hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        # Exclude unnecessary modules to reduce size
        # NOTE: tkinter is NOT excluded — tray_icon.py needs it for the
        # system tray UI (messagebox/simpledialog) and the spec ships
        # console=False, so the tray is the only user-facing UI.
        'matplotlib',
        'numpy',
        'pandas',
        'scipy',
        'pytest',
        'IPython',
        'jupyter',
        'notebook',
        'sphinx',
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
