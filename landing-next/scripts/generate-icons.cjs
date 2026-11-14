const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const sourceImage = path.join(__dirname, '../public/images/brand/byebut-sovereign-icon.jpg');
const outputDir = path.join(__dirname, '../public/icons');

// Crear directorio si no existe
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// Tamaños necesarios
const sizes = [
  { size: 16, name: 'icon-16x16.png' },
  { size: 32, name: 'icon-32x32.png' },
  { size: 72, name: 'icon-72x72.png' },
  { size: 96, name: 'icon-96x96.png' },
  { size: 128, name: 'icon-128x128.png' },
  { size: 144, name: 'icon-144x144.png' },
  { size: 152, name: 'icon-152x152.png' },
  { size: 192, name: 'icon-192x192.png' },
  { size: 384, name: 'icon-384x384.png' },
  { size: 512, name: 'icon-512x512.png' },
];

async function generateIcons() {
  try {
    for (const { size, name } of sizes) {
      const outputPath = path.join(outputDir, name);
      await sharp(sourceImage)
        .resize(size, size, {
          fit: 'cover',
          position: 'center',
        })
        .png()
        .toFile(outputPath);
      console.log(`✓ Generated ${name} (${size}x${size})`);
    }

    // Generar favicon.ico usando ico format
    const faviconPath = path.join(__dirname, '../public/favicon.ico');
    // Para favicon.ico de alta calidad, generar varias resoluciones
    await sharp(sourceImage)
      .resize(32, 32, { fit: 'cover', position: 'center' })
      .toFile(faviconPath);
    console.log('✓ Generated favicon.ico (32x32)');

    // Generar apple-touch-icon.png
    const appleIconPath = path.join(__dirname, '../public/apple-touch-icon.png');
    await sharp(sourceImage)
      .resize(180, 180, { fit: 'cover', position: 'center' })
      .png()
      .toFile(appleIconPath);
    console.log('✓ Generated apple-touch-icon.png');

    // Generar OG image para compartir en redes sociales
    const ogImagePath = path.join(__dirname, '../public/og-image.jpg');
    await sharp(sourceImage)
      .resize(1200, 630, { fit: 'cover', position: 'center' })
      .jpeg({ quality: 90 })
      .toFile(ogImagePath);
    console.log('✓ Generated og-image.jpg (1200x630)');

    // Generar Twitter image
    const twitterImagePath = path.join(__dirname, '../public/twitter-image.jpg');
    await sharp(sourceImage)
      .resize(1200, 630, { fit: 'cover', position: 'center' })
      .jpeg({ quality: 90 })
      .toFile(twitterImagePath);
    console.log('✓ Generated twitter-image.jpg (1200x630)');

    console.log('\n✨ All icons generated successfully!');
  } catch (error) {
    console.error('Error generating icons:', error);
    process.exit(1);
  }
}

generateIcons();
