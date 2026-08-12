# -*- mode: python ; coding: utf-8 -*-
"""
PyInstaller spec file for ByeBut Device Agent
Creates a standalone Windows executable with all dependencies bundled
"""

block_cipher = None

a = Analysis(
    ['main.py'],
    pathex=[],
    binaries=[],
    datas=[
        # Include data files if any
        # ('requirements.txt', '.'),
    ],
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
        # Flask and web server
        'flask',
        'werkzeug',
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
        # System monitoring
        'psutil',
        # System tray
        'pystray',
        'PIL',
        'PIL._imaging',
        # HTTP requests
        'requests',
        'urllib3',
        'certifi',
        'charset_normalizer',
        'idna',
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
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,  # Show console for debugging, set to False for production
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=None,  # Add icon file path if available: 'icon.ico'
)
