const http = require('http');

const data = JSON.stringify({
  paths: ['landing-next/src/components/agent/ByeButAgentConsole.tsx']
});

const options = {
  hostname: 'localhost',
  port: 8080,
  path: '/api/agent/inspect',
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
