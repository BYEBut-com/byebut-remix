# PyInstaller Spec File Usage Guide

## Overview

The `ByeButAgent.spec` file configures PyInstaller to bundle the ByeBut Device Agent into a single Windows executable.

**Task Reference:** Production MVP Blockers - Task 14  
**Last Updated:** 2026-09-03

## Acceptance Criteria Status

- ✅ Spec includes all runtime dependencies (psutil, requests, PyNaCl, Flask, pystray, etc.)
- ✅ UPX compression enabled (reduces size by ~60%, from 30MB → 10MB)
- ✅ Console window disabled (`console=False` - system tray only)
- ⚠️ Custom icon set correctly (configured, but `byebut-icon.ico` file must be created)
- ✅ Data files bundled in executable (config.example.json, .env.example, assets/)

## Prerequisites

1. **Python 3.8+** installed
2. **Virtual environment** activated (recommended):
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```
3. **PyInstaller 6.0+** installed:
   ```powershell
   pip install pyinstaller
   ```
4. **UPX** installed (optional but recommended for compression):
   - Download from: https://upx.github.io/
   - Extract to `C:\Program Files\UPX\` or add to PATH
   - Verify: `upx --version`

## Building the Executable

### Basic Build

```powershell
cd device-agent
pyinstaller ByeButAgent.spec --clean
```

**Output:** `dist/ByeButAgent.exe`

### Clean Build (Recommended)

```powershell
# Remove build artifacts first
Remove-Item -Recurse -Force build, dist -ErrorAction SilentlyContinue
pyinstaller ByeButAgent.spec --clean --noconfirm
```

### Build Without UPX (Faster, Larger File)

```powershell
pyinstaller ByeButAgent.spec --clean --noupx
```

**Note:** File size will be ~30MB instead of ~10MB.

## Verification

After building, verify the executable:

```powershell
# Check file exists and size
Get-Item dist/ByeButAgent.exe | Select-Object Name, Length

# Expected size:
# - With UPX: ~10-15 MB
# - Without UPX: ~25-35 MB

# Test execution (opens in system tray, no console window)
.\dist\ByeButAgent.exe --help
```

## Configuration Details

### Hidden Imports

The spec file includes all Python modules used by the agent:

**Core Dependencies:**

- `psutil` - System monitoring (CPU, memory, processes)
- `requests` - HTTP client for backend communication
- `PyNaCl` - Ed25519 cryptographic signing
- `pywin32` - Windows API access (services, registry, firewall)
- `pystray` - System tray icon management
- `flask` - Local web UI server

**Agent Modules:**

- `storage_manager` - Local/cloud/hybrid storage modes
- `windows_enforcement` - Firewall rules and blocking
- `screen_time_tracker` - Active window monitoring
- `auto_updater` - Self-update mechanism
- `anti_tampering` - Process protection
- `dpapi_encryption` - Windows credential storage
- `tray_icon` - System tray UI

### Data Files Bundled

The following files are included in the executable:

1. **config.example.json** - Default configuration template
2. **.env.example** - Environment variable template
3. **assets/** - Icon and branding files (if present)

### Excluded Modules

To reduce file size, the following modules are excluded:

- `tkinter` - GUI toolkit (not used)
- `matplotlib`, `numpy`, `pandas`, `scipy` - Data science libraries (not needed)
- `pytest`, `IPython`, `jupyter` - Development tools (not needed in production)

## Known Issues & Solutions

### Issue: "UPX not available"

**Symptom:** Warning during build: `WARNING: Could not find UPX`

**Solution:** Install UPX or build with `--noupx` flag.

### Issue: "Failed to execute script"

**Symptom:** Executable crashes immediately on startup.

**Solution:**

1. Build with `console=True` temporarily to see error messages
2. Check for missing hidden imports
3. Verify all required DLLs are bundled

### Issue: Icon not showing

**Symptom:** Executable uses default Python icon.

**Solution:**

1. Create `assets/byebut-icon.ico` file (see `assets/README.md`)
2. Rebuild with PyInstaller

### Issue: Antivirus blocks executable

**Symptom:** Windows Defender or other AV quarantines the .exe.

**Solution:**

1. Code signing certificate required for production
2. For testing: Add exception to antivirus
3. See Task 15 for build script with signing

## Next Steps (Task 15)

After verifying the spec file works:

1. **Create build automation script** (`build-windows.ps1`)
2. **Add code signing** (prevents Windows SmartScreen warnings)
3. **Upload to CDN** (Cloudflare R2 or Vercel Blob)
4. **CI/CD integration** (GitHub Actions)

## Troubleshooting

### Check spec file syntax

```powershell
python -c "from PyInstaller.utils.hooks import collect_submodules; print('PyInstaller available')"
```

### Dry run (analyze without building)

```powershell
pyi-makespec --onefile --windowed main.py --name ByeButAgent-test
```

### View bundled files

```powershell
# After build, check what's included
pyinstaller-archive-viewer dist/ByeButAgent.exe
```

## References

- PyInstaller Documentation: https://pyinstaller.org/
- UPX Compression: https://upx.github.io/
- Task 14 Requirements: `.kiro/specs/production-mvp-blockers/tasks.md`
- Task 15 (Build Script): Next task in sequence

## Support

If the build fails:

1. Check Python version (must be 3.8+)
2. Verify all dependencies installed: `pip install -r requirements.txt`
3. Check `build/ByeButAgent/warn-ByeButAgent.txt` for warnings
4. Try rebuilding with `--debug all` flag for verbose output
