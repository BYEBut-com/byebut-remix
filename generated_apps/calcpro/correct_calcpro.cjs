const fs = require('fs');
const http = require('http');

// Leer el contenido del archivo HTML
const htmlContent = fs.readFileSync('frontend/index.html', 'utf8');

// Preparar el request
const requestData = JSON.stringify({
  file_path: 'frontend/index.html',
  current_content: htmlContent,
  requirements: [
    'Asegurar que el drawer de navegación funcione correctamente con botón hamburguesa en la esquina superior izquierda',
    'Alinear los botones del grid correctamente en 4 columnas para modo estándar y 5 columnas para modo científico',
    'Corregir todas las funciones matemáticas que no funcionan (sin, cos, tan, log, ln, factorial, etc.)',
    'Asegurar que el layout de botones sea un grid CSS correcto sin desalineaciones',
    'Implementar la función appendHex para hexadecimal en modo programador'
  ],
  file_type: 'html'
});

// Hacer el request al Rust sidecar
const options = {
  hostname: '127.0.0.1',
  port: 8081,
  path: '/api/code/correct-ui',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(requestData)
  }
};

const req = http.request(options, (res) => {
  let data = '';

  res.on('data', (chunk) => {
    data += chunk;
  });

  res.on('end', () => {
    console.log('Response:', data);
    try {
      const result = JSON.parse(data);
      if (result.corrected_content) {
        fs.writeFileSync('frontend/index.html', result.corrected_content);
        console.log('✅ Archivo corregido exitosamente');
        console.log('Cambios realizados:', result.changes_made);
        console.log('Explicación:', result.explanation);
      }
    } catch (e) {
      console.error('Error parsing response:', e);
    }
  });
});

req.on('error', (error) => {
  console.error('Error:', error);
});

req.write(requestData);
req.end();
