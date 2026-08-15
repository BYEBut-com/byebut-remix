const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// Paths configuration
const ROOT_DIR = path.resolve(__dirname, '..');
const LANDING_PUBLIC = path.join(ROOT_DIR, 'landing-next', 'public');
const ROOT_PUBLIC = path.join(ROOT_DIR, 'public');

const iconSvgPath = path.join(ROOT_PUBLIC, 'byebut-icon.svg');
const logoSvgPath = path.join(ROOT_PUBLIC, 'byebut-logo.svg');

async function generatePng(svgPath, outputPath, width, height) {
  console.log(`Generating: ${path.relative(ROOT_DIR, outputPath)} (${width}x${height})`);
  const buf = await sharp(svgPath)
    .resize(width, height)
    .png()
    .toBuffer();
  fs.writeFileSync(outputPath, buf);
  return buf;
}

// Simple ICO generator that writes a compliant ICO container containing 16x16 and 32x32 PNGs
function writeIco(png16, png32, outputPath) {
  console.log(`Generating ICO: ${path.relative(ROOT_DIR, outputPath)}`);
  
  // Header: 2 bytes reserved (0), 2 bytes type (1 = ICO), 2 bytes number of images (2)
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(2, 4);

  // Directory entries (16 bytes per image entry)
  const dir16 = Buffer.alloc(16);
  dir16.writeUInt8(16, 0); // width
  dir16.writeUInt8(16, 1); // height
  dir16.writeUInt8(0, 2);  // color palette (0 = no palette)
  dir16.writeUInt8(0, 3);  // reserved
  dir16.writeUInt16LE(1, 4); // color planes
  dir16.writeUInt16LE(32, 6); // bits per pixel (32-bit ARGB)
  dir16.writeUInt32LE(png16.length, 8); // size of image data
  dir16.writeUInt32LE(6 + 16 + 16, 12); // offset of image data (header + 2 dirs)

  const dir32 = Buffer.alloc(16);
  dir32.writeUInt8(32, 0); // width
  dir32.writeUInt8(32, 1); // height
  dir32.writeUInt8(0, 2);  // color palette
  dir32.writeUInt8(0, 3);  // reserved
  dir32.writeUInt16LE(1, 4); // color planes
  dir32.writeUInt16LE(32, 6); // bits per pixel
  dir32.writeUInt32LE(png32.length, 8); // size of image data
  dir32.writeUInt32LE(6 + 16 + 16 + png16.length, 12); // offset of image data

  const icoBuffer = Buffer.concat([header, dir16, dir32, png16, png32]);
  fs.writeFileSync(outputPath, icoBuffer);
}

async function run() {
  try {
    if (!fs.existsSync(iconSvgPath)) {
      throw new Error(`Master icon SVG not found at ${iconSvgPath}`);
    }
    if (!fs.existsSync(logoSvgPath)) {
      throw new Error(`Master logo SVG not found at ${logoSvgPath}`);
    }

    const targets = [ROOT_PUBLIC, LANDING_PUBLIC];

    for (const targetDir of targets) {
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      console.log(`\nProcessing target directory: ${path.relative(ROOT_DIR, targetDir)}`);

      // Generate App Icon resolutions
      const png16 = await generatePng(iconSvgPath, path.join(targetDir, 'favicon-16x16.png'), 16, 16);
      const png32 = await generatePng(iconSvgPath, path.join(targetDir, 'favicon-32x32.png'), 32, 32);
      
      // Favicon ICO
      writeIco(png16, png32, path.join(targetDir, 'favicon.ico'));

      // Apple Touch Icon
      await generatePng(iconSvgPath, path.join(targetDir, 'apple-touch-icon.png'), 180, 180);

      // PWA Standard icons
      await generatePng(iconSvgPath, path.join(targetDir, 'icon-192x192.png'), 192, 192);
      await generatePng(iconSvgPath, path.join(targetDir, 'icon-512x512.png'), 512, 512);

      // PWA Maskable icons (often identical but required in manifest sometimes)
      await generatePng(iconSvgPath, path.join(targetDir, 'icon-maskable-192x192.png'), 192, 192);
      await generatePng(iconSvgPath, path.join(targetDir, 'icon-maskable-512x512.png'), 512, 512);

      // Official brand assets loaded by the application
      await generatePng(iconSvgPath, path.join(targetDir, 'byebut-icon-official.png'), 512, 512);
      await generatePng(iconSvgPath, path.join(targetDir, 'byebut-icon-clean.png'), 512, 512);
      await generatePng(iconSvgPath, path.join(targetDir, 'byebut-icon-trimmed.png'), 512, 512);
      
      // Horizontal Logo asset
      await generatePng(logoSvgPath, path.join(targetDir, 'byebut-logo-official.png'), 440, 120);
      await generatePng(logoSvgPath, path.join(targetDir, 'byebut-logo-clean.png'), 440, 120);
      await generatePng(logoSvgPath, path.join(targetDir, 'byebut-logo-trimmed.png'), 440, 120);
    }

    console.log('\nAsset generation completed successfully.');
  } catch (err) {
    console.error('Error generating assets:', err);
    process.exit(1);
  }
}

run();
