# Fix: PyNaCl _cffi_backend Error

## Problem

When running the compiled Windows agent executable, the following error occurred:

```
ModuleNotFoundError: No module named '_cffi_backend'
NameError: name 'logger' is not defined
```

## Root Cause

1. PyNaCl depends on `cffi` and its native backend `_cffi_backend`
2. PyInstaller was not including `cffi` in the hidden imports
3. The logger was being used before it was initialized in main.py

## Solution

### 1. Added cffi to requirements.txt

```txt
cffi>=1.15.0
```

### 2. Updated ByeButAgent.spec

Added critical hidden imports:

```python
hiddenimports=[
    # CRITICAL: cffi backend for PyNaCl (fixes _cffi_backend error)
    'cffi',
    'nacl.signing',
    'nacl.encoding',
],
```

Removed excessive hidden imports that were causing MemoryError during analysis.

### 3. Fixed logger initialization in main.py

Moved logging configuration BEFORE any imports that might fail:

```python
# Configure logging FIRST (before any imports that might fail)
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Now import modules that might fail
from storage_manager import StorageManager
from state_gap_detector import StateGapDetector, StateSnapshot
```

## Verification

Build completed successfully:

```bash
pyinstaller --clean ByeButAgent.spec
```

Tested executable:

```bash
ByeButAgent.exe --help
# Works correctly - no _cffi_backend error
```

## Files Modified

- `device-agent/requirements.txt` - Added cffi>=1.15.0
- `device-agent/installer/build_windows/requirements.txt` - Added cffi>=1.15.0
- `device-agent/ByeButAgent.spec` - Simplified hidden imports, added cffi
- `device-agent/main.py` - Moved logger initialization before imports

## Build Command

```bash
cd device-agent
pip install -r requirements.txt
pyinstaller --clean ByeButAgent.spec
```

Output: `dist/ByeButAgent.exe` (production build, no console)
