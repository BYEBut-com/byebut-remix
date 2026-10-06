# PyInstaller Build Guide for ByeBut Device Agent

## Overview

This guide explains the new build process that creates a standalone Windows executable using PyInstaller, eliminating the need for users to have Python installed.

## Problem Solved

**Previous Issue:** The installer required users to:

- Install Python 3.8+ manually
- Run `pip install -r requirements.txt`
- Install each dependency individually

**Solution:** PyInstaller bundles everything into a single `.exe` file that includes:

- Python runtime
- All dependencies (requests, psutil, pywin32, etc.)
- Application code
- No external dependencies required

## Build Process

### Prerequisites

1. **Python 3.8+** (for building only)
2. **PyInstaller**: `pip install pyinstaller`
3. **WiX Toolset**: Download from https://wixtoolset.org/
4. **Administrative privileges** (for building the installer)

### Step-by-Step Build

#### 1. Build Standalone Executable

```bash
cd device-agent
pip install -r requirements.txt
pyinstaller --clean ByeButAgent.spec
```

This creates:

- `dist/ByeButAgent.exe` - Standalone executable (~50-100MB)
- `build/` - Temporary build files (can be deleted)

#### 2. Build Windows Installer (MSI)

```bash
cd installer
build_installer.bat
```

The script automatically:

- Installs PyInstaller if needed
- Installs Python dependencies
- Runs PyInstaller to create the `.exe`
- Compiles WiX installer
- Creates signed MSI (if certificate is available)

### Output

- `installer/output/ByeButAgent.msi` - Final installer ready for distribution

## User Installation

Users can now install with a simple double-click:

1. Download `ByeButAgent.msi`
2. Double-click to run installer
3. Follow installation wizard
4. No Python installation required!

## Configuration Files

### ByeButAgent.spec

PyInstaller configuration file that specifies:

- Entry point (`main.py`)
- Hidden imports (Windows-specific modules)
- Exclusions (unnecessary packages to reduce size)
- Console mode (set to `False` for production)

### installer.wxs

WiX installer configuration updated to:

- Use `ByeButAgent.exe` instead of Python scripts
- Remove Python runtime directory
- Simplified directory structure
- Updated shortcuts and service configuration

## Build Script Changes

### build_installer.bat

Updated to include:

1. **Python check**: Verifies Python is installed
2. **PyInstaller check**: Installs PyInstaller if missing
3. **Dependency installation**: Runs `pip install -r requirements.txt`
4. **PyInstaller build**: Creates standalone executable
5. **WiX compilation**: Builds MSI with the executable

## Advantages

### For Users

- ✅ No Python installation required
- ✅ No manual dependency installation
- ✅ Single MSI download and install
- ✅ Smaller download (no separate Python runtime)
- ✅ Faster installation process

### For Developers

- ✅ Consistent runtime environment
- ✅ No version conflicts with user's Python
- ✅ Easier debugging (known dependencies)
- ✅ Better security (controlled dependencies)

## Troubleshooting

### PyInstaller Build Fails

**Issue:** Missing dependencies or import errors

**Solution:**

```bash
# Check for missing imports
pyinstaller --debug=all ByeButAgent.spec

# Add missing imports to hiddenimports in .spec file
```

### Executable Too Large

**Issue:** File size is > 100MB

**Solution:**

- Add more exclusions to `.spec` file
- Use UPX compression (already enabled)
- Consider one-file mode instead of one-dir

### Windows Service Won't Start

**Issue:** Service fails to start after installation

**Solution:**

- Verify executable has proper permissions
- Check Event Viewer for error details
- Test running executable manually first

## Maintenance

### Updating Dependencies

1. Update `requirements.txt`
2. Rebuild with PyInstaller
3. Test the new executable
4. Rebuild MSI installer

### Version Updates

1. Update version in `installer.wxs`
2. Update version in application code
3. Rebuild with PyInstaller
4. Rebuild MSI installer

## Advanced Options

### One-File Mode

For a single executable (no supporting files):

```python
# In ByeButAgent.spec, change exe configuration:
exe = EXE(
    pyz,
    a.scripts,
    [],
    name='ByeButAgent',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=False,  # No console window
    onefile=True,   # Single file mode
)
```

### Code Signing

The build script automatically signs the MSI if:

- `BYEBUT_CERT_PATH` environment variable is set
- `BYEBUT_CERT_PASSWORD` environment variable is set
- `signtool.exe` is in PATH

```bash
set BYEBUT_CERT_PATH=C:\path\to\certificate.pfx
set BYEBUT_CERT_PASSWORD=your_password
build_installer.bat
```

## Performance Considerations

- **First run**: Slightly slower (extracting bundled files)
- **Subsequent runs**: Normal performance
- **Memory usage**: Similar to regular Python
- **Startup time**: ~2-3 seconds additional overhead

## Security

- All dependencies are bundled and verified during build
- No user-controlled Python environment
- Code signing recommended for distribution
- SmartScreen warnings reduced with signed installer

## Future Improvements

- [ ] Add application icon
- [ ] Implement auto-update from bundled executable
- [ ] Optimize dependencies for smaller size
- [ ] Add Windows Defender exclusion
- [ ] Create portable version (no installer required)
