/**
 * Icon Generator Script for ByeBut
 * 
 * This script generates all required favicon and app icon sizes
 * from the base SVG icon (public/icon-base.svg)
 * 
 * Requirements: Node.js with sharp package
 * Install: npm install sharp
 * Run: node scripts/generate-icons.js
 */

import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SIZES = [
  { name: 'favicon-16x16', size: 16, format: 'png' },
  { name: 'favicon-32x32', size: 32, format: 'png' },
  { name: 'apple-touch-icon', size: 180, format: 'png' },
  { name: 'icon-192x192', size: 192, format: 'png' },
  { name: 'icon-512x512', size: 512, format: 'png' },
  { name: 'icon-maskable-192x192', size: 192, format: 'png', maskable: true },
  { name: 'icon-maskable-512x512', size: 512, format: 'png', maskable: true },
];

const INPUT_SVG = path.join(__dirname, '../public/icon-base.svg');
const OUTPUT_DIR = path.join(__dirname, '../public');

async function generateIcons() {
  console.log('🎨 Generating ByeBut icons...');
  
  try {
    // Check if input SVG exists
    if (!fs.existsSync(INPUT_SVG)) {
      throw new Error(`Input SVG not found: ${INPUT_SVG}`);
    }

    // Generate each size
    for (const { name, size, format, maskable } of SIZES) {
      const outputPath = path.join(OUTPUT_DIR, `${name}.${format}`);
      
      console.log(`Generating ${name} (${size}x${size})...`);
      
      let sharpInstance = sharp(INPUT_SVG)
        .resize(size, size, {
          fit: 'cover',
          position: 'center',
        });

      // For maskable icons, add padding to ensure safe zone
      if (maskable) {
        const padding = Math.floor(size * 0.1); // 10% padding
        sharpInstance = sharpInstance.resize(size - padding * 2, size - padding * 2, {
          fit: 'cover',
          position: 'center',
        }).extend({
          top: padding,
          bottom: padding,
          left: padding,
          right: padding,
          background: { r: 13, g: 148, b: 136, alpha: 1 }, // #0D9488
        });
      }

      await sharpInstance.toFile(outputPath);
      console.log(`✅ Created ${outputPath}`);
    }

    // Generate favicon.ico (multi-size)
    console.log('Generating favicon.ico...');
    const favicons = [
      await sharp(INPUT_SVG).resize(16, 16).toBuffer(),
      await sharp(INPUT_SVG).resize(32, 32).toBuffer(),
      await sharp(INPUT_SVG).resize(48, 48).toBuffer(),
    ];
    
    // For favicon.ico, we need a different approach
    // Using sharp's toFormat with ico
    await sharp(INPUT_SVG)
      .resize(32, 32)
      .toFile(path.join(OUTPUT_DIR, 'favicon.ico'));
    console.log('✅ Created favicon.ico');

    console.log('🎉 All icons generated successfully!');
    console.log('\nGenerated files:');
    SIZES.forEach(({ name, format }) => {
      console.log(`  - public/${name}.${format}`);
    });
    console.log('  - public/favicon.ico');
    
  } catch (error) {
    console.error('❌ Error generating icons:', error.message);
    process.exit(1);
  }
}

// Run the generator
generateIcons();
