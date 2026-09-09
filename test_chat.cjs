const http = require('http');

const data = JSON.stringify({
  message: "Explicame que es el protocolo HTTP",
  user_tier: "free",
  session_id: "test-session",
  mode: "chat",
  gate: null
});

const options = {
  hostname: 'localhost',
  port: 8080,
  path: '/api/agent/chat',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = http.request(options, (res) => {
  console.log(`Status: ${res.statusCode}`);
  let body = '';
  res.on('data', (chunk) => {
    body += chunk;
  });
  res.on('end', () => {
    console.log('Response:', body);
  });
});

req.on('error', (error) => {
  console.error('Error:', error.message);
});

req.write(data);
req.end();
