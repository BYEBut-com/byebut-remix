import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const publicDir = path.join(process.cwd(), 'public');
const logoPath = path.join(publicDir, 'images/brand/byebut-sovereign-icon.jpg');
const ogOutputPath = path.join(publicDir, 'og-image.jpg');
const twitterOutputPath = path.join(publicDir, 'twitter-image.jpg');

async function generateOGImage() {
  console.log('Generando OG image (1200x630)...');

  // Load logo
  const logo = sharp(logoPath);
  const logoMetadata = await logo.metadata();

  // Create canvas with dark background
  const canvas = sharp({
    create: {
      width: 1200,
      height: 630,
      channels: 4,
      background: { r: 9, g: 9, b: 11, alpha: 1 }, // #09090b
    },
  });

  // Resize logo to appropriate size (centered)
  const logoSize = 200;
  const logoResized = await logo
    .resize(logoSize, logoSize, { fit: 'cover', position: 'center' })
    .toBuffer();

  // Compose logo onto canvas (centered)
  const logoX = Math.floor((1200 - logoSize) / 2);
  const logoY = Math.floor((630 - logoSize) / 2);

  const result = await canvas
    .composite([
      {
        input: logoResized,
        left: logoX,
        top: logoY,
      },
    ])
    .jpeg({ quality: 90 })
    .toFile(ogOutputPath);

  console.log('OG image generada:', ogOutputPath);
}

async function generateTwitterImage() {
  console.log('Generando Twitter image (1200x630)...');

  // Load logo
  const logo = sharp(logoPath);
  const logoMetadata = await logo.metadata();

  // Create canvas with dark background
  const canvas = sharp({
    create: {
      width: 1200,
      height: 630,
      channels: 4,
      background: { r: 9, g: 9, b: 11, alpha: 1 }, // #09090b
    },
  });

  // Resize logo to appropriate size (centered)
  const logoSize = 200;
  const logoResized = await logo
    .resize(logoSize, logoSize, { fit: 'cover', position: 'center' })
    .toBuffer();

  // Compose logo onto canvas (centered)
  const logoX = Math.floor((1200 - logoSize) / 2);
  const logoY = Math.floor((630 - logoSize) / 2);

  const result = await canvas
    .composite([
      {
        input: logoResized,
        left: logoX,
        top: logoY,
      },
    ])
    .jpeg({ quality: 90 })
    .toFile(twitterOutputPath);

  console.log('Twitter image generada:', twitterOutputPath);
}

async function main() {
  try {
    await generateOGImage();
    await generateTwitterImage();
    console.log('✅ Imágenes OG y Twitter generadas exitosamente');
  } catch (error) {
    console.error('Error generando imágenes:', error);
    process.exit(1);
  }
}

main();
