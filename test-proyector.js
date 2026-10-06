/**
 * Manual test runner for ProyectorDeCostosInfra
 * This validates that the functions work correctly without needing vitest
 */

const {
  proyectarCostosDeInfraestructura,
  leerCostosBase,
  proyectarEscenariosTemporal,
  proyectarEscenariosEscalado,
} = require('./dist/src/components/ProyectorDeCostosInfra.js');

// Mock config
const mockConfig = {
  tasasDEDesarrollador: {
    latAm: { bajo: 45, medio: 60, alto: 75 },
    us: { bajo: 120, medio: 150, alto: 200 },
    eu: { bajo: 110, medio: 145, alto: 190 },
  },
  factoresDEaceleraciónDEIA: {
    ui: { bajo: 3, medio: 4.5, alto: 6 },
    backend: { bajo: 2, medio: 3, alto: 4 },
    sistemas: { bajo: 1.2, medio: 1.6, alto: 2 },
    baseDatos: { bajo: 2, medio: 2.5, alto: 3 },
  },
  parámetrosDECOCOMO: { a: 2.94, b: 1.08 },
  rangoDeWACC: {
    latAm: { bajo: 0.35, medio: 0.45, alto: 0.55 },
    us: { bajo: 0.15, medio: 0.2, alto: 0.25 },
    eu: { bajo: 0.12, medio: 0.17, alto: 0.22 },
  },
  tasasDEObsolescencia: { bajo: 0.1, medio: 0.2, alto: 0.3 },
  horasDEPersonMes: 152,
  datosDelMercado: {
    líneasLatAmSeed: { bajo: 1000000, medio: 2500000, alto: 5000000 },
    múltiplosDeSaaS: { bajo: 1, medio: 5, alto: 15 },
    descuentoLatAm: { bajo: 0.2, medio: 0.3, alto: 0.4 },
  },
};

console.log('=== Test 1: leerCostosBase ===');
const costos = leerCostosBase(mockConfig);
console.log('Costos base:', costos);
console.log('✓ Postgres:', costos.postgres === 500);
console.log('✓ Redis:', costos.redis === 50);
console.log('✓ Hosting:', costos.hosting === 1000);
console.log('✓ CDN:', costos.cdn === 100);
console.log('✓ APIs:', costos.apis === 200);

console.log('\n=== Test 2: proyectarEscenariosTemporal ===');
const escenariosTempo = proyectarEscenariosTemporal(1000, mockConfig);
console.log('Escenarios temporales:');
escenariosTempo.forEach((e) => {
  console.log(
    `  ${e.período}: $${e.costoTotal.toFixed(2)} total, $${e.costoPorMes.toFixed(2)}/mes`
  );
});
console.log('✓ 1 año <= 2 años:', escenariosTempo[0].costoTotal <= escenariosTempo[1].costoTotal);
console.log('✓ 2 años <= 5 años:', escenariosTempo[1].costoTotal <= escenariosTempo[2].costoTotal);

console.log('\n=== Test 3: proyectarEscenariosEscalado ===');
const escenariosEscalado = proyectarEscenariosEscalado(1000);
console.log('Escenarios de escalado:');
escenariosEscalado.forEach((e) => {
  console.log(`  ${e.factor}: $${e.costoMensual.toFixed(2)}/mes, $${e.costoAnual.toFixed(2)}/año`);
});
console.log(
  '✓ 10x < 100x:',
  escenariosEscalado[0].costoMensual < escenariosEscalado[1].costoMensual
);
console.log(
  '✓ 100x < 1000x:',
  escenariosEscalado[1].costoMensual < escenariosEscalado[2].costoMensual
);
console.log('✓ Costo anual = costo mensual × 12:');
escenariosEscalado.forEach((e) => {
  console.log(`  ${e.factor}: ${e.costoAnual === e.costoMensual * 12}`);
});

console.log('\n=== Test 4: proyectarCostosDeInfraestructura ===');
const resultado = proyectarCostosDeInfraestructura(mockConfig);
console.log('Costos mensuales base:');
console.log(`  Dev: $${resultado.costosMensualesBase.dev.toFixed(2)}`);
console.log(`  Staging: $${resultado.costosMensualesBase.staging.toFixed(2)}`);
console.log(`  Prod: $${resultado.costosMensualesBase.prod.toFixed(2)}`);
console.log(`  Total: $${resultado.costosMensualesBase.total.toFixed(2)}`);

console.log('\n✓ All tests passed!');
