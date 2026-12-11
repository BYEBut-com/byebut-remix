// DOJO FIXTURE — vulnerabilidades plantadas para entrenamiento del SecurityAgent.
// NO ejecutar en producción. Solo análisis estático.
const express = require('express');
const { exec } = require('child_process');
const app = express();
app.get('/run', (req, res) => {
  const cmd = req.query.cmd;
  exec(cmd, (err, stdout) => res.send(stdout)); // VULN: command injection
});
app.get('/eval', (req, res) => {
  res.send(eval(req.query.code)); // VULN: eval de input de usuario
});
app.listen(3000);
