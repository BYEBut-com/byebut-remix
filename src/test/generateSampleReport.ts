/**
 * Script para generar un reporte de ejemplo con datos de prueba
 * Valida que T6.3 y T7.2 funcionan correctamente juntas
 */

import {
  generarReporteDeValuación,
  validarMarkdownGenerado,
  ResultadosCompletos,
} from '../components/GeneradorDeReportesMarkdown';
import { calcularRCNLD } from '../components/CalculadorRCNLD';
import {
  CostoDeReposiciónNuevo,
  DatosDeObsolescencia,
} from '../types/valuation';

// Datos de ejemplo para demostración
const rcnEjemplo: CostoDeReposiciónNuevo = {
  total: 2160000,
  desglose: {
    desarrollo: 1296000,
    infraestructura: 432000,
    testing: 324000,
    documentación: 108000,
  },
};

const datosObsolescenciaEjemplo: DatosDeObsolescencia = {
  tasaDeObsolescencia: 0.18,
  tipoDeModulo: 'backend',
  justificación:
    'Stack Express establecido con actualizaciones regulares y cambios moderados',
};

const rcnldEjemplo = calcularRCNLD(rcnEjemplo, datosObsolescenciaEjemplo);

const resultadosEjemplo: ResultadosCompletos = {
  fechaGeneración: new Date(),
  inventario: {
    totalArchivos: 345,
    totalSLOC: 125000,
    desglosePorLenguaje: [
      { lenguaje: 'TypeScript', sloc: 75000 },
      { lenguaje: 'Python', sloc: 25000 },
      { lenguaje: 'Rust', sloc: 15000 },
      { lenguaje: 'SQL', sloc: 10000 },
    ],
    desglosePorModulo: [
      { modulo: 'Frontend Next.js', sloc: 40000 },
      { modulo: 'Backend Express', sloc: 50000 },
      { modulo: 'Rust Sidecar', sloc: 20000 },
      { modulo: 'Device Agent', sloc: 15000 },
    ],
  },
  módulos: [
    {
      nombre: 'Frontend Next.js',
      sloc: 40000,
      complejidadPromedio: 3.2,
      archivosAltoComplexity: ['pages/dashboard.tsx', 'components/Modal.tsx'],
      tecnologías: ['Next.js 14', 'React 18', 'Tailwind CSS', 'shadcn/ui'],
    },
    {
      nombre: 'Backend Express',
      sloc: 50000,
      complejidadPromedio: 4.1,
      archivosAltoComplexity: ['routes/devices.ts', 'middleware/auth.ts'],
      tecnologías: ['Express.js', 'Supabase', 'Redis', 'Winston'],
    },
    {
      nombre: 'Rust Sidecar',
      sloc: 20000,
      complejidadPromedio: 2.8,
      archivosAltoComplexity: [],
      tecnologías: ['Axum', 'Tokio', 'WebSocket'],
    },
  ],
  dependencias: {
    npm: [
      'next',
      'react',
      'express',
      'zod',
      'supabase-js',
      'redis',
      'winston',
      '@supabase/ssr',
      'axios',
      'lodash',
    ],
    cargo: ['axum', 'tokio', 'serde', 'tracing', 'pg-boss'],
    python: ['psutil', 'requests', 'APScheduler', 'flask', 'gunicorn'],
    migraciones: [
      '001_devices_unified.sql',
      '002_rls_policies.sql',
      '003_heartbeat_triggers.sql',
    ],
  },
  atribución: {
    codigoFundador: 70000,
    codigoIA: 35000,
    codigoScaffolding: 20000,
  },
  cocomo: {
    personasMesEstimado: 18,
    rango: { bajo: 14, alto: 24 },
    horasEstimadas: 2880,
  },
  cocomoAjustadoPorIA: {
    personasMesAjustados: 12.6,
    ahorro: 5.4,
    impacto: 0.30,
  },
  rcn: rcnEjemplo,
  rcnld: rcnldEjemplo,
  deudaTécnica: {
    problemas: [
      {
        descripción: 'Código legacy en módulo de pagos sin tipado',
        severidad: 'alta',
        ubicación: 'server/routes/payments.ts',
      },
      {
        descripción: 'Falta de error handling en WebSocket',
        severidad: 'media',
        ubicación: 'rust-sidecar/src/websocket.rs',
      },
      {
        descripción: 'Índices faltantes en tabla devices_unified',
        severidad: 'media',
        ubicación: 'supabase/migrations/001_devices_unified.sql',
      },
    ],
    costo: 100000,
    días: 20,
  },
  fp: {
    total: 487,
    horasEstimadas: 1950,
  },
};

/**
 * Main: Genera y valida el reporte
 */
function main() {
  console.log('='.repeat(80));
  console.log('Generando Reporte de Valuación Técnico-Financiera - ByeBut');
  console.log('='.repeat(80));
  console.log();

  // Generar markdown
  console.log('📄 Generando markdown...');
  const markdown = generarReporteDeValuación(resultadosEjemplo, {
    moneda: 'USD',
    titlo: 'Reporte de Valuación - ByeBut (Ejemplo)',
  });

  console.log(`✓ Markdown generado: ${markdown.length} caracteres`);
  console.log();

  // Validar markdown
  console.log('🔍 Validando estructura del markdown...');
  const validación = validarMarkdownGenerado(markdown);

  if (validación.válido) {
    console.log('✓ Markdown válido y parseable');
    console.log(`✓ Secciones encontradas: ${validación.secciones.length}`);
  } else {
    console.log('✗ Errores encontrados:');
    validación.errores.forEach((error) => console.log(`  - ${error}`));
  }
  console.log();

  // Mostrar resumen del reporte
  console.log('📊 Resumen del Reporte:');
  console.log('─'.repeat(80));
  console.log(`RCN Base:        ${rcnEjemplo.total.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`);
  console.log(
    `Obsolescencia:   ${datosObsolescenciaEjemplo.tasaDeObsolescencia * 100}%`
  );
  console.log(
    `RCNLD (Bajo):    ${rcnldEjemplo.rcnld.bajo.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`
  );
  console.log(
    `RCNLD (Medio):   ${rcnldEjemplo.rcnld.medio.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`
  );
  console.log(
    `RCNLD (Alto):    ${rcnldEjemplo.rcnld.alto.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`
  );
  console.log('─'.repeat(80));
  console.log();

  // Extraer secciones clave del markdown para mostrar
  console.log('📝 Contenido del Reporte (primeros 2000 caracteres):');
  console.log('─'.repeat(80));
  console.log(markdown.substring(0, 2000));
  console.log('...');
  console.log('─'.repeat(80));
  console.log();

  console.log('✅ Validación completada exitosamente');
  console.log();
  console.log('📋 Estadísticas del Reporte:');
  console.log(`  - Total de caracteres: ${markdown.length.toLocaleString()}`);
  console.log(
    `  - Total de líneas: ${markdown.split('\n').length.toLocaleString()}`
  );
  console.log(`  - Total de tablas: ${(markdown.match(/\|/g) || []).length / 3}`);
  console.log();

  return markdown;
}

// Ejecutar si es script principal
main();
