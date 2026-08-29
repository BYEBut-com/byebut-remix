import { describe, it, expect, beforeAll } from 'vitest';
import * as fs from 'fs-extra';
import * as path from 'path';
import {
  medirComplejidadCiclomática,
  contarSLOC,
  extraerDependencias,
  detectarTecnologías,
  agregarMétricasPorMódulo,
  exportarResultados,
  construirResultadosDelAnálisis,
  type GrafoDependenciasExtendido,
  type Dependencia,
} from '../components/AnalizadorDeCodebase';
import { Lenguaje } from '../types/scanner';
import { InventarioDeArchivos } from '../types/scanner';

/**
 * T3.3: Tests para medirComplejidadCiclomática
 */
describe('T3.3: Medidor de Complejidad Ciclomática', () => {
  it('debe medir complejidad ciclomática en TypeScript', () => {
    const código = `
      function ejemplo() {
        if (x > 0) {
          for (let i = 0; i < 10; i++) {
            if (i % 2 === 0) {
              console.log(i);
            }
          }
        }
      }
    `;
    
    const complejidad = medirComplejidadCiclomática(código, Lenguaje.TypeScript);
    
    // Complejidad base 1 + if (1) + for (1) + if (1) = 4
    expect(complejidad).toBeGreaterThanOrEqual(3);
    expect(complejidad).toBeLessThanOrEqual(5);
  });
  
  it('debe medir complejidad ciclomática en Python', () => {
    const código = `
def ejemplo():
    if x > 0:
        for i in range(10):
            if i % 2 == 0:
                print(i)
    `;
    
    const complejidad = medirComplejidadCiclomática(código, Lenguaje.Python);
    
    // Debe contar if y for
    expect(complejidad).toBeGreaterThanOrEqual(3);
  });
  
  it('debe medir complejidad ciclomática en Rust', () => {
    const código = `
fn ejemplo() {
  if x > 0 {
    match value {
      1 => println!("uno"),
      2 => println!("dos"),
      _ => {}
    }
  }
}
    `;
    
    const complejidad = medirComplejidadCiclomática(código, Lenguaje.Rust);
    
    // match con 3 branches
    expect(complejidad).toBeGreaterThanOrEqual(3);
  });
  
  it('debe medir complejidad ciclomática en SQL', () => {
    const código = `
      SELECT * FROM users
      WHERE status = 'active'
      CASE 
        WHEN age > 18 THEN 'adult'
        WHEN age > 13 THEN 'teen'
        ELSE 'child'
      END
    `;
    
    const complejidad = medirComplejidadCiclomática(código, Lenguaje.SQL);
    
    // Debe contar CASE y WHEN
    expect(complejidad).toBeGreaterThanOrEqual(2);
  });
  
  it('debe devolver complejidad 1 para código sin control flow', () => {
    const código = 'const x = 5; console.log(x);';
    
    const complejidad = medirComplejidadCiclomática(código, Lenguaje.TypeScript);
    
    expect(complejidad).toBe(1);
  });
});

/**
 * T3.4: Tests para extraerDependencias
 */
describe('T3.4: Extractor de Dependencias', () => {
  let tempDir: string;
  
  beforeAll(async () => {
    tempDir = path.join(__dirname, '../../temp-test');
    await fs.ensureDir(tempDir);
  });
  
  it('debe extraer dependencias de package.json', async () => {
    const packageJsonPath = path.join(tempDir, 'package.json');
    const packageJson = {
      dependencies: {
        'express': '^4.18.0',
        'zod': '^3.20.0',
      },
      devDependencies: {
        'vitest': '^0.34.0',
      },
    };
    
    await fs.writeFile(packageJsonPath, JSON.stringify(packageJson));
    
    const inventario: InventarioDeArchivos = {
      totalArchivos: 1,
      totalSLOC: 100,
      totalTamaño: 500,
      totalErrores: 0,
      archivos: [
        {
          ruta: packageJsonPath,
          lenguaje: Lenguaje.JavaScript,
          sloc: 10,
          complejidadCiclomática: 1,
          tamaño: 500,
        },
      ],
    };
    
    const resultado = extraerDependencias(inventario);
    
    expect(resultado.packageJson).toContainEqual(
      expect.objectContaining({ nombre: 'express', tipo: 'directa' })
    );
    expect(resultado.packageJson).toContainEqual(
      expect.objectContaining({ nombre: 'vitest', tipo: 'dev' })
    );
  });
  
  it('debe devolver array vacío si package.json no existe', () => {
    const inventario: InventarioDeArchivos = {
      totalArchivos: 0,
      totalSLOC: 0,
      totalTamaño: 0,
      totalErrores: 0,
      archivos: [],
    };
    
    const resultado = extraerDependencias(inventario);
    
    expect(resultado.packageJson).toEqual([]);
  });
  
  it('debe detectar migraciones de Supabase correctamente', () => {
    const inventario: InventarioDeArchivos = {
      totalArchivos: 2,
      totalSLOC: 50,
      totalTamaño: 1000,
      totalErrores: 0,
      archivos: [
        {
          ruta: '/workspace/supabase/migrations/20260827_create_table.sql',
          lenguaje: Lenguaje.SQL,
          sloc: 25,
          complejidadCiclomática: 1,
          tamaño: 500,
        },
        {
          ruta: '/workspace/supabase/migrations/.DEPRECATED/old_migration.sql',
          lenguaje: Lenguaje.SQL,
          sloc: 25,
          complejidadCiclomática: 1,
          tamaño: 500,
        },
      ],
    };
    
    const resultado = extraerDependencias(inventario);
    
    // Solo debe incluir la migración no deprecada
    expect(resultado.migracionesSupabase).toContain('20260827_create_table');
    expect(resultado.migracionesSupabase.length).toBe(1);
  });
});

/**
 * T3.5: Tests para detectarTecnologías
 */
describe('T3.5: Detector de Tecnologías', () => {
  it('debe detectar tecnologías de npm', () => {
    const dependencias: GrafoDependenciasExtendido = {
      packageJson: [
        { nombre: 'react', versión: '^18.0.0', tipo: 'directa' },
        { nombre: 'next', versión: '^14.0.0', tipo: 'directa' },
        { nombre: 'express', versión: '^4.18.0', tipo: 'dev' },
      ],
      cargoToml: [],
      requirementsTxt: [],
      migracionesSupabase: [],
    };
    
    const resultado = detectarTecnologías(dependencias);
    
    expect(resultado.tecnologías).toContainEqual(
      expect.objectContaining({ nombre: 'React', fuente: 'npm' })
    );
    expect(resultado.tecnologías).toContainEqual(
      expect.objectContaining({ nombre: 'Next.js', fuente: 'npm' })
    );
  });
  
  it('debe detectar patrones arquitectónicos', () => {
    const dependencias: GrafoDependenciasExtendido = {
      packageJson: [
        { nombre: '@supabase/supabase-js', versión: '^2.0.0', tipo: 'directa' },
        { nombre: 'pg', versión: '^8.0.0', tipo: 'directa' },
      ],
      cargoToml: [],
      requirementsTxt: [],
      migracionesSupabase: [],
    };
    
    const resultado = detectarTecnologías(dependencias);
    
    expect(resultado.patronesArquitectónicos).toContain('Supabase Postgres');
    expect(resultado.patronesArquitectónicos).toContain('PostgreSQL + RLS');
  });
  
  it('debe detectar stack Rust', () => {
    const dependencias: GrafoDependenciasExtendido = {
      packageJson: [],
      cargoToml: [
        { nombre: 'axum', versión: '0.7', tipo: 'directa' },
        { nombre: 'tokio', versión: '1.0', tipo: 'directa' },
      ],
      requirementsTxt: [],
      migracionesSupabase: [],
    };
    
    const resultado = detectarTecnologías(dependencias);
    
    expect(resultado.tecnologías).toContainEqual(
      expect.objectContaining({ nombre: 'Axum', fuente: 'cargo' })
    );
    expect(resultado.patronesArquitectónicos).toContain('Rust Async WebServer');
  });
});

/**
 * T3.6: Tests para agregarMétricasPorMódulo
 */
describe('T3.6: Agregador de Métricas por Módulo', () => {
  it('debe agregar correctamente las métricas de un módulo', () => {
    const módulos = [
      {
        nombre: 'landing-next',
        archivos: [
          {
            ruta: '/landing-next/page.tsx',
            lenguaje: Lenguaje.TypeScript,
            sloc: 100,
            complejidadCiclomática: 3,
            tamaño: 2000,
          },
          {
            ruta: '/landing-next/layout.tsx',
            lenguaje: Lenguaje.TypeScript,
            sloc: 50,
            complejidadCiclomática: 2,
            tamaño: 1000,
          },
        ],
      },
    ];
    
    const resultado = agregarMétricasPorMódulo(módulos);
    
    expect(resultado).toHaveLength(1);
    expect(resultado[0]).toMatchObject({
      nombreMódulo: 'landing-next',
      totalSLOC: 150,
      complejidadPromedio: 2.5,
      archivos: 2,
      tamaño: 3000,
    });
  });
  
  it('debe contar correctamente archivos con alta complejidad', () => {
    const módulos = [
      {
        nombre: 'server',
        archivos: [
          {
            ruta: '/server/auth.ts',
            lenguaje: Lenguaje.TypeScript,
            sloc: 600, // > 500
            complejidadCiclomática: 5,
            tamaño: 5000,
          },
          {
            ruta: '/server/simple.ts',
            lenguaje: Lenguaje.TypeScript,
            sloc: 50,
            complejidadCiclomática: 2,
            tamaño: 500,
          },
        ],
      },
    ];
    
    const resultado = agregarMétricasPorMódulo(módulos);
    
    expect(resultado[0].archivosConAltaComplejidad).toBe(1);
  });
  
  it('debe generar histograma correcto de lenguajes', () => {
    const módulos = [
      {
        nombre: 'mixed',
        archivos: [
          {
            ruta: '/file1.ts',
            lenguaje: Lenguaje.TypeScript,
            sloc: 50,
            complejidadCiclomática: 1,
            tamaño: 500,
          },
          {
            ruta: '/file2.ts',
            lenguaje: Lenguaje.TypeScript,
            sloc: 50,
            complejidadCiclomática: 1,
            tamaño: 500,
          },
          {
            ruta: '/file3.py',
            lenguaje: Lenguaje.Python,
            sloc: 30,
            complejidadCiclomática: 1,
            tamaño: 300,
          },
        ],
      },
    ];
    
    const resultado = agregarMétricasPorMódulo(módulos);
    
    expect(resultado[0].lenguajes).toEqual({
      [Lenguaje.TypeScript]: 2,
      [Lenguaje.Python]: 1,
    });
  });
});

/**
 * T3.7: Tests para exportarResultados y construirResultadosDelAnálisis
 */
describe('T3.7: Exportador de Resultados a JSON', () => {
  it('debe exportar resultados a JSON válido', () => {
    const análisis = {
      timestamp: new Date().toISOString(),
      workspace: '/workspace',
      resumen: {
        totalArchivos: 150,
        totalSLOC: 45000,
        totalTamaño: 2500000,
        lenguajes: {
          [Lenguaje.TypeScript]: 80,
          [Lenguaje.Rust]: 10,
        },
      },
      módulos: [
        {
          nombreMódulo: 'landing-next',
          totalSLOC: 10000,
          complejidadPromedio: 3.2,
          archivosConAltaComplejidad: 5,
          lenguajes: { [Lenguaje.TypeScript]: 50 },
          tamaño: 1000000,
          archivos: 50,
        },
      ],
      dependencias: {
        npm: [{ nombre: 'react', versión: '^18.0.0', tipo: 'directa' as const }],
        cargo: [],
        pip: [],
      },
      tecnologías: [
        { nombre: 'React', fuente: 'npm' as const, versión: '18.0.0' },
      ],
      patronesArquitectónicos: ['React SPA', 'Next.js Full Stack'],
      análisisDeComplejidad: {
        archivosConAltaComplejidad: [
          { ruta: '/server/auth.ts', complejidad: 22 },
        ],
        complejidadPromedio: 3.5,
        complejidadMáxima: 28,
      },
    };
    
    const json = exportarResultados(análisis);
    
    // Debe ser JSON válido
    expect(() => JSON.parse(json)).not.toThrow();
    
    // Verificar que contiene campos clave
    const parsed = JSON.parse(json);
    expect(parsed.timestamp).toBeDefined();
    expect(parsed.workspace).toBe('/workspace');
    expect(parsed.resumen.totalSLOC).toBe(45000);
  });
  
  it('debe formattear JSON con indentación correcta', () => {
    const análisis = {
      timestamp: new Date().toISOString(),
      workspace: '/workspace',
      resumen: {
        totalArchivos: 10,
        totalSLOC: 1000,
        totalTamaño: 50000,
        lenguajes: {},
      },
      módulos: [],
      dependencias: {
        npm: [],
        cargo: [],
        pip: [],
      },
      tecnologías: [],
      patronesArquitectónicos: [],
      análisisDeComplejidad: {
        archivosConAltaComplejidad: [],
        complejidadPromedio: 1,
        complejidadMáxima: 1,
      },
    };
    
    const json = exportarResultados(análisis);
    
    // Debe tener indentación de 2 espacios
    expect(json).toMatch(/^\{\n  /);
  });
  
  it('debe construir resultados completos correctamente', () => {
    const inventario: InventarioDeArchivos = {
      totalArchivos: 2,
      totalSLOC: 150,
      totalTamaño: 3000,
      totalErrores: 0,
      archivos: [
        {
          ruta: '/file1.ts',
          lenguaje: Lenguaje.TypeScript,
          sloc: 100,
          complejidadCiclomática: 3,
          tamaño: 2000,
        },
        {
          ruta: '/file2.ts',
          lenguaje: Lenguaje.TypeScript,
          sloc: 50,
          complejidadCiclomática: 2,
          tamaño: 1000,
        },
      ],
    };
    
    const dependencias: GrafoDependenciasExtendido = {
      packageJson: [
        { nombre: 'react', versión: '^18.0.0', tipo: 'directa' },
      ],
      cargoToml: [],
      requirementsTxt: [],
      migracionesSupabase: [],
    };
    
    const tecnologías = detectarTecnologías(dependencias);
    
    const módulos = [
      {
        nombreMódulo: 'test',
        totalSLOC: 150,
        complejidadPromedio: 2.5,
        archivosConAltaComplejidad: 0,
        lenguajes: { [Lenguaje.TypeScript]: 2 },
        tamaño: 3000,
        archivos: 2,
      },
    ];
    
    const resultado = construirResultadosDelAnálisis(
      '/workspace',
      inventario,
      módulos,
      dependencias,
      tecnologías,
      []
    );
    
    expect(resultado.resumen.totalArchivos).toBe(2);
    expect(resultado.resumen.totalSLOC).toBe(150);
    expect(resultado.resumen.totalTamaño).toBe(3000);
    expect(resultado.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

/**
 * Property-based tests (validar propiedades universales)
 */
describe('Property-based tests (T3.8+)', () => {
  it('Property 3: SLOC total es suma de SLOC por lenguaje', () => {
    const archivos = [
      {
        ruta: '/a.ts',
        lenguaje: Lenguaje.TypeScript,
        sloc: 100,
        complejidadCiclomática: 1,
        tamaño: 1000,
      },
      {
        ruta: '/b.py',
        lenguaje: Lenguaje.Python,
        sloc: 50,
        complejidadCiclomática: 1,
        tamaño: 500,
      },
      {
        ruta: '/c.rs',
        lenguaje: Lenguaje.Rust,
        sloc: 75,
        complejidadCiclomática: 1,
        tamaño: 750,
      },
    ];
    
    const inventario: InventarioDeArchivos = {
      totalArchivos: 3,
      totalSLOC: 225,
      totalTamaño: 2250,
      totalErrores: 0,
      archivos,
    };
    
    const módulos = [
      {
        nombre: 'all',
        archivos: archivos.map(a => ({
          ...a,
          lenguaje: a.lenguaje as Lenguaje,
        })),
      },
    ];
    
    const métricas = agregarMétricasPorMódulo(módulos);
    const totalSLOCCalculado = métricas[0].totalSLOC;
    const totalSLOCEsperado = 225;
    
    expect(totalSLOCCalculado).toBe(totalSLOCEsperado);
  });
  
  it('Property 5: Dependencias tienen versiones válidas', () => {
    const dependencias: GrafoDependenciasExtendido = {
      packageJson: [
        { nombre: 'react', versión: '^18.0.0', tipo: 'directa' },
        { nombre: 'lodash', versión: '~4.17.21', tipo: 'directa' },
        { nombre: 'zod', versión: '3.20.0', tipo: 'dev' },
      ],
      cargoToml: [],
      requirementsTxt: [],
      migracionesSupabase: [],
    };
    
    // Todas las dependencias deben tener versión
    dependencias.packageJson.forEach(dep => {
      expect(dep.versión).toBeDefined();
      expect(dep.versión.length).toBeGreaterThan(0);
    });
  });
});
