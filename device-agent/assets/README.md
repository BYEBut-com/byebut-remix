# Assets Directory

This directory contains static assets for the ByeBut Device Agent Windows installer.

## Required Files

### byebut-icon.ico

**Status:** 🔴 NOT YET ADDED

The Windows executable icon file. This should be a multi-resolution .ico file containing:

- 256x256 pixels (primary)
- 128x128 pixels
- 64x64 pixels
- 48x48 pixels
- 32x32 pixels
- 16x16 pixels

**How to create:**

1. Start with a PNG logo (256x256 or higher)
2. Use an online converter or ImageMagick:
   ```bash
   # Using ImageMagick
   convert logo.png -define icon:auto-resize=256,128,64,48,32,16 byebut-icon.ico

   # Or use online tool: https://www.icoconverter.com/
   ```
3. Place the resulting `byebut-icon.ico` file in this directory

**Impact if missing:**

- The executable will use the default Python icon
- Windows will show generic application icon in taskbar/tray
- No functional impact, only branding/UX

## Optional Files

### Other assets (future)

- Splash screen images
- UI resources
- Sound files
- Branding assets

## Notes

- Do NOT commit large binary files without LFS
- Keep icon file size under 100KB
- Test icon visibility at all resolutions
