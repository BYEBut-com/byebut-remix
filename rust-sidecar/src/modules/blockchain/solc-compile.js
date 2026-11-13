// solc bridge — compila Solidity vía solc (binario nativo o solc-js)
// Uso: node solc-compile.js <solc_module_dir> <input.sol> <output.json>
//   <solc_module_dir>: directorio que contiene node_modules/solc, o ruta directa al módulo solc
// Output: JSON estándar de solc (standard-json output) escrito en <output.json>
const fs = require('fs');
const path = require('path');

const solcDir = process.argv[2];
const inputPath = process.argv[3];
const outputPath = process.argv[4];

if (!solcDir || !inputPath || !outputPath) {
  console.error('usage: node solc-compile.js <solc_dir> <input.sol> <output.json>');
  process.exit(2);
}

function loadSolc() {
  // 1) solc-js como módulo npm (blockchain/node_modules/solc, etc.)
  try {
    return require(require.resolve('solc', { paths: [solcDir, process.cwd()] }));
  } catch (_) {}
  // 2) ruta directa al módulo
  try {
    return require(path.resolve(solcDir));
  } catch (_) {}
  // 3) solc ya instalado globalmente / en NODE_PATH
  try {
    return require('solc');
  } catch (_) {}
  return null;
}

const solc = loadSolc();
if (!solc) {
  console.error('SOLC_NOT_FOUND');
  process.exit(3);
}

const source = fs.readFileSync(inputPath, 'utf8');
const input = {
  language: 'Solidity',
  sources: { 'Contract.sol': { content: source } },
  settings: {
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } },
    optimizer: { enabled: true, runs: 200 },
  },
};

let output;
try {
  output = JSON.parse(solc.compile(JSON.stringify(input)));
} catch (e) {
  console.error('SOLC_COMPILE_EXCEPTION: ' + e.message);
  process.exit(4);
}

if (output.errors) {
  const errs = output.errors.filter(e => e.severity === 'error');
  if (errs.length) {
    output.solc_version = solc.version();
    fs.writeFileSync(outputPath, JSON.stringify(output));
    process.exit(5); // errores de compilación reales (sintaxis, tipos, etc.)
  }
}

output.solc_version = solc.version();
fs.writeFileSync(outputPath, JSON.stringify(output));
process.exit(0);
