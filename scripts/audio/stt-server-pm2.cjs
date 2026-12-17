// pm2 wrapper: corre scripts/audio/stt_server.py con el python del sistema.
const { spawn } = require('node:child_process');
const path = require('node:path');

const python = process.env.PYTHON_BIN || 'python';
const script = path.join(__dirname, 'stt_server.py');
const port = process.env.STT_PORT || '8095';
const model = process.env.STT_MODEL || 'tiny';

const child = spawn(python, [script, '--port', port, '--model', model], {
  stdio: 'inherit',
  // Sin consola visible: si el usuario cierra la ventana, forrtl/ctranslate2
  // aborta (window-CLOSE) y pm2 entra en loop de restarts.
  windowsHide: true,
  cwd: path.join(__dirname, '..', '..'),
});
child.on('exit', (code) => process.exit(code ?? 1));
