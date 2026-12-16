// pm2 wrapper: corre scripts/audio/stt_server.py con el python del sistema.
const { spawn } = require('node:child_process');
const path = require('node:path');

const python = process.env.PYTHON_BIN || 'python';
const script = path.join(__dirname, 'stt_server.py');
const port = process.env.STT_PORT || '8095';
const model = process.env.STT_MODEL || 'tiny';

const child = spawn(python, [script, '--port', port, '--model', model], {
  stdio: 'inherit',
  cwd: path.join(__dirname, '..', '..'),
});
child.on('exit', (code) => process.exit(code ?? 1));
