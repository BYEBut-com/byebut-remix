import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const publicDir = path.join(process.cwd(), 'public');
const logoPath = path.join(publicDir, 'images/brand/byebut-sovereign-icon.jpg');
const iconsDir = path.join(publicDir, 'icons');

async function generateFavicon(size, filename) {
  console.log(`Generando favicon ${size}x${size}...`);

  const outputPath = path.join(iconsDir, filename);

  await sharp(logoPath)
    .resize(size, size, { fit: 'cover', position: 'center' })
    .png()
    .toFile(outputPath);

  console.log(`✅ ${filename} generada`);
}

async function generateAppleTouchIcon() {
  console.log('Generando apple-touch-icon.png (180x180)...');

  const outputPath = path.join(publicDir, 'apple-touch-icon.png');

  await sharp(logoPath)
    .resize(180, 180, { fit: 'cover', position: 'center' })
    .png()
    .toFile(outputPath);

  console.log('✅ apple-touch-icon.png generada');
}

async function main() {
  try {
    // Ensure icons directory exists
    if (!fs.existsSync(iconsDir)) {
      fs.mkdirSync(iconsDir, { recursive: true });
    }

    // Generate icon-192x192.png
    await generateFavicon(192, 'icon-192x192.png');

    // Generate icon-512x512.png
    await generateFavicon(512, 'icon-512x512.png');

    // Generate apple-touch-icon.png
    await generateAppleTouchIcon();

    console.log('✅ Favicons generados exitosamente');
  } catch (error) {
    console.error('Error generando favicons:', error);
    process.exit(1);
  }
}

main();
