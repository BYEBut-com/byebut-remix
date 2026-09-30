const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const svgPath = path.join(__dirname, '../public/favicon.svg');
const outputDir = path.join(__dirname, '../public');

async function generateFavicons() {
  try {
    console.log('Generando favicons desde SVG...');
    
    // Leer el SVG
    const svgBuffer = fs.readFileSync(svgPath);
    
    // Generar favicon-16x16.png
    await sharp(svgBuffer)
      .resize(16, 16)
      .png()
      .toFile(path.join(outputDir, 'favicon-16x16.png'));
    console.log('✓ favicon-16x16.png generado');
    
    // Generar favicon-32x32.png
    await sharp(svgBuffer)
      .resize(32, 32)
      .png()
      .toFile(path.join(outputDir, 'favicon-32x32.png'));
    console.log('✓ favicon-32x32.png generado');
    
    // Generar icon-192x192.png
    await sharp(svgBuffer)
      .resize(192, 192)
      .png()
      .toFile(path.join(outputDir, 'icon-192x192.png'));
    console.log('✓ icon-192x192.png generado');
    
    // Generar icon-512x512.png
    await sharp(svgBuffer)
      .resize(512, 512)
      .png()
      .toFile(path.join(outputDir, 'icon-512x512.png'));
    console.log('✓ icon-512x512.png generado');
    
    // Generar apple-touch-icon.png
    await sharp(svgBuffer)
      .resize(180, 180)
      .png()
      .toFile(path.join(outputDir, 'apple-touch-icon.png'));
    console.log('✓ apple-touch-icon.png generado');
    
    console.log('✅ Todos los favicons generados exitosamente');
  } catch (error) {
    console.error('Error generando favicons:', error);
    process.exit(1);
  }
}

generateFavicons();