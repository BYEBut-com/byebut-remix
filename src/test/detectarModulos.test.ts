import { describe, it, expect, beforeEach } from 'vitest';
import {
  detectarMódulos,
  obtenerNombreDeModulo,
  calcularEstadísticasDelMódulo,
  obtenerRaízDelMódulo,
} from '../components/DetectorDeModulos';
import { InventarioDeArchivos, InfoDelArchivo, Lenguaje, Módulo } from '../types/scanner';

describe('DetectorDeModulos', () => {
  let inventarioVacio: InventarioDeArchivos;
  let inventarioConMódulos: InventarioDeArchivos;

  beforeEach(() => {
    inventarioVacio = {
      archivos: [],
      resumen: {
        totalArchivos: 0,
        totalTamaño: 0,
        archivoPorLenguaje: {
          [Lenguaje.TypeScript]: 0,
          [Lenguaje.JavaScript]: 0,
          [Lenguaje.Rust]: 0,
          [Lenguaje.Python]: 0,
          [Lenguaje.SQL]: 0,
          [Lenguaje.Configuración]: 0,
        },
        exclusionesAplicadas: [],
      },
    };

    // Crear archivos de prueba para cada módulo
    const archivosLanding: InfoDelArchivo[] = [
      {
        ruta: 'landing-next/src/app/page.tsx',
        rutaCompleta: '/workspace/landing-next/src/app/page.tsx',
        lenguaje: Lenguaje.TypeScript,
        tamaño: 2048,
        creado: new Date(),
        modificado: new Date(),
      },
      {
        ruta: 'landing-next/src/components/Button.tsx',
        rutaCompleta: '/workspace/landing-next/src/components/Button.tsx',
        lenguaje: Lenguaje.TypeScript,
        tamaño: 1024,
        creado: new Date(),
        modificado: new Date(),
      },
    ];

    const archivosServer: InfoDelArchivo[] = [
      {
        ruta: 'server/src/index.ts',
        rutaCompleta: '/workspace/server/src/index.ts',
        lenguaje: Lenguaje.TypeScript,
        tamaño: 3072,
        creado: new Date(),
        modificado: new Date(),
      },
      {
        ruta: 'server/src/routes/devices.ts',
        rutaCompleta: '/workspace/server/src/routes/devices.ts',
        lenguaje: Lenguaje.TypeScript,
        tamaño: 4096,
        creado: new Date(),
        modificado: new Date(),
      },
    ];

    const archivosRustSidecar: InfoDelArchivo[] = [
      {
        ruta: 'rust-sidecar/src/main.rs',
        rutaCompleta: '/workspace/rust-sidecar/src/main.rs',
        lenguaje: Lenguaje.Rust,
        tamaño: 5120,
        creado: new Date(),
        modificado: new Date(),
      },
    ];

    const archivosDeviceAgent: InfoDelArchivo[] = [
      {
        ruta: 'device-agent/main.py',
        rutaCompleta: '/workspace/device-agent/main.py',
        lenguaje: Lenguaje.Python,
        tamaño: 2560,
        creado: new Date(),
        modificado: new Date(),
      },
    ];

    const archivosSupabase: InfoDelArchivo[] = [
      {
        ruta: 'supabase/migrations/20260827_create_devices_table.sql',
        rutaCompleta: '/workspace/supabase/migrations/20260827_create_devices_table.sql',
        lenguaje: Lenguaje.SQL,
        tamaño: 1536,
        creado: new Date(),
        modificado: new Date(),
      },
    ];

    const archivosKiro: InfoDelArchivo[] = [
      {
        ruta: '.kiro/specs/config.json',
        rutaCompleta: '/workspace/.kiro/specs/config.json',
        lenguaje: Lenguaje.Configuración,
        tamaño: 512,
        creado: new Date(),
        modificado: new Date(),
      },
    ];

    const archivosOtros: InfoDelArchivo[] = [
      {
        ruta: 'README.md',
        rutaCompleta: '/workspace/README.md',
        lenguaje: Lenguaje.Configuración,
        tamaño: 3840,
        creado: new Date(),
        modificado: new Date(),
      },
      {
        ruta: 'package.json',
        rutaCompleta: '/workspace/package.json',
        lenguaje: Lenguaje.Configuración,
        tamaño: 1024,
        creado: new Date(),
        modificado: new Date(),
      },
    ];

    const todosLosArchivos = [
      ...archivosLanding,
      ...archivosServer,
      ...archivosRustSidecar,
      ...archivosDeviceAgent,
      ...archivosSupabase,
      ...archivosKiro,
      ...archivosOtros,
    ];

    inventarioConMódulos = {
      archivos: todosLosArchivos,
      resumen: {
        totalArchivos: todosLosArchivos.length,
        totalTamaño: todosLosArchivos.reduce((sum, f) => sum + f.tamaño, 0),
        archivoPorLenguaje: {
          [Lenguaje.TypeScript]: 4,
          [Lenguaje.JavaScript]: 0,
          [Lenguaje.Rust]: 1,
          [Lenguaje.Python]: 1,
          [Lenguaje.SQL]: 1,
          [Lenguaje.Configuración]: 3,
        },
        exclusionesAplicadas: [],
      },
    };
  });

  describe('obtenerNombreDeModulo', () => {
    it('debe detectar módulo landing-next', () => {
      const nombre = obtenerNombreDeModulo('landing-next/src/app/page.tsx');
      expect(nombre).toBe('landing-next');
    });

    it('debe detectar módulo server', () => {
      const nombre = obtenerNombreDeModulo('server/src/index.ts');
      expect(nombre).toBe('server');
    });

    it('debe detectar módulo rust-sidecar', () => {
      const nombre = obtenerNombreDeModulo('rust-sidecar/src/main.rs');
      expect(nombre).toBe('rust-sidecar');
    });

    it('debe detectar módulo device-agent', () => {
      const nombre = obtenerNombreDeModulo('device-agent/main.py');
      expect(nombre).toBe('device-agent');
    });

    it('debe detectar módulo supabase', () => {
      const nombre = obtenerNombreDeModulo('supabase/migrations/schema.sql');
      expect(nombre).toBe('supabase');
    });

    it('debe detectar módulo .kiro', () => {
      const nombre = obtenerNombreDeModulo('.kiro/specs/config.json');
      expect(nombre).toBe('.kiro');
    });

    it('debe clasificar rutas desconocidas como otros', () => {
      const nombre = obtenerNombreDeModulo('README.md');
      expect(nombre).toBe('otros');
    });

    it('debe clasificar archivos de raíz como otros', () => {
      const nombre = obtenerNombreDeModulo('package.json');
      expect(nombre).toBe('otros');
    });

    it('debe normalizar separadores de ruta con backslashes', () => {
      // Simular rutas con backslashes (Windows)
      const nombre = obtenerNombreDeModulo('landing-next\\src\\app\\page.tsx');
      expect(nombre).toBe('landing-next');
    });
  });

  describe('obtenerRaízDelMódulo', () => {
    it('debe retornar raíz correcta para landing-next', () => {
      const raíz = obtenerRaízDelMódulo('landing-next');
      expect(raíz).toBe('landing-next');
    });

    it('debe retornar raíz correcta para server', () => {
      const raíz = obtenerRaízDelMódulo('server');
      expect(raíz).toBe('server');
    });

    it('debe retornar otros para módulo desconocido', () => {
      const raíz = obtenerRaízDelMódulo('otros');
      expect(raíz).toBe('otros');
    });
  });

  describe('calcularEstadísticasDelMódulo', () => {
    it('debe calcular estadísticas correctas para módulo con múltiples archivos', () => {
      const archivos = [
        {
          ruta: 'landing-next/src/app/page.tsx',
          rutaCompleta: '/workspace/landing-next/src/app/page.tsx',
          lenguaje: Lenguaje.TypeScript,
          tamaño: 2048,
          creado: new Date(),
          modificado: new Date(),
        },
        {
          ruta: 'landing-next/src/components/Button.tsx',
          rutaCompleta: '/workspace/landing-next/src/components/Button.tsx',
          lenguaje: Lenguaje.TypeScript,
          tamaño: 1024,
          creado: new Date(),
          modificado: new Date(),
        },
      ];

      const estadísticas = calcularEstadísticasDelMódulo(archivos);
      
      expect(estadísticas.total).toBe(2);
      expect(estadísticas.tamaño).toBe(3072);
      expect(estadísticas.porLenguaje['typescript']).toBe(2);
    });

    it('debe calcular estadísticas para módulo con archivo único', () => {
      const archivos = [
        {
          ruta: 'rust-sidecar/src/main.rs',
          rutaCompleta: '/workspace/rust-sidecar/src/main.rs',
          lenguaje: Lenguaje.Rust,
          tamaño: 5120,
          creado: new Date(),
          modificado: new Date(),
        },
      ];

      const estadísticas = calcularEstadísticasDelMódulo(archivos);
      
      expect(estadísticas.total).toBe(1);
      expect(estadísticas.tamaño).toBe(5120);
      expect(estadísticas.porLenguaje['rust']).toBe(1);
    });

    it('debe retornar estadísticas vacías para módulo sin archivos', () => {
      const archivos: InfoDelArchivo[] = [];

      const estadísticas = calcularEstadísticasDelMódulo(archivos);
      
      expect(estadísticas.total).toBe(0);
      expect(estadísticas.tamaño).toBe(0);
      expect(Object.keys(estadísticas.porLenguaje).length).toBe(0);
    });
  });

  describe('detectarMódulos', () => {
    it('debe retornar array vacío para inventario vacío', () => {
      const módulos = detectarMódulos(inventarioVacio);
      expect(módulos).toHaveLength(0);
    });

    it('debe detectar correctamente todos los módulos', () => {
      const módulos = detectarMódulos(inventarioConMódulos);
      
      // Debe haber 7 módulos (6 conocidos + 1 "otros")
      expect(módulos.length).toBeGreaterThan(0);
      
      const nombres = módulos.map(m => m.nombre);
      expect(nombres).toContain('landing-next');
      expect(nombres).toContain('server');
      expect(nombres).toContain('rust-sidecar');
      expect(nombres).toContain('device-agent');
      expect(nombres).toContain('supabase');
      expect(nombres).toContain('.kiro');
      expect(nombres).toContain('otros');
    });

    it('debe agrupar correctamente archivos de landing-next', () => {
      const módulos = detectarMódulos(inventarioConMódulos);
      const landing = módulos.find(m => m.nombre === 'landing-next');
      
      expect(landing).toBeDefined();
      expect(landing!.archivos).toHaveLength(2);
      expect(landing!.archivos.every(a => a.ruta.startsWith('landing-next/'))).toBe(true);
    });

    it('debe agrupar correctamente archivos de server', () => {
      const módulos = detectarMódulos(inventarioConMódulos);
      const server = módulos.find(m => m.nombre === 'server');
      
      expect(server).toBeDefined();
      expect(server!.archivos).toHaveLength(2);
      expect(server!.archivos.every(a => a.ruta.startsWith('server/'))).toBe(true);
    });

    it('debe agrupar correctamente archivos de rust-sidecar', () => {
      const módulos = detectarMódulos(inventarioConMódulos);
      const rust = módulos.find(m => m.nombre === 'rust-sidecar');
      
      expect(rust).toBeDefined();
      expect(rust!.archivos).toHaveLength(1);
      expect(rust!.archivos[0].ruta).toBe('rust-sidecar/src/main.rs');
    });

    it('debe agrupar correctamente archivos de .kiro', () => {
      const módulos = detectarMódulos(inventarioConMódulos);
      const kiro = módulos.find(m => m.nombre === '.kiro');
      
      expect(kiro).toBeDefined();
      expect(kiro!.archivos).toHaveLength(1);
      expect(kiro!.archivos[0].ruta).toBe('.kiro/specs/config.json');
    });

    it('debe agrupar correctamente archivos de otros', () => {
      const módulos = detectarMódulos(inventarioConMódulos);
      const otros = módulos.find(m => m.nombre === 'otros');
      
      expect(otros).toBeDefined();
      expect(otros!.archivos).toHaveLength(2);
      expect(otros!.archivos.map(a => a.ruta)).toContain('README.md');
      expect(otros!.archivos.map(a => a.ruta)).toContain('package.json');
    });

    it('debe validar que todos los archivos estén asignados exactamente a un módulo', () => {
      const módulos = detectarMódulos(inventarioConMódulos);
      
      // Contar archivos totales en todos los módulos
      const totalArchivosAgrupados = módulos.reduce((sum, m) => sum + m.archivos.length, 0);
      
      // Debe ser igual a archivos del inventario
      expect(totalArchivosAgrupados).toBe(inventarioConMódulos.archivos.length);
      
      // No debe haber duplicados
      const archivosVistos = new Set<string>();
      for (const módulo of módulos) {
        for (const archivo of módulo.archivos) {
          expect(archivosVistos.has(archivo.ruta)).toBe(false);
          archivosVistos.add(archivo.ruta);
        }
      }
    });

    it('debe calcular estadísticas correctas para cada módulo', () => {
      const módulos = detectarMódulos(inventarioConMódulos);
      const landing = módulos.find(m => m.nombre === 'landing-next')!;
      
      expect(landing.estadísticas.total).toBe(2);
      expect(landing.estadísticas.tamaño).toBe(3072);
      expect(landing.estadísticas.porLenguaje['typescript']).toBe(2);
    });

    it('debe tener raíz correcta para cada módulo', () => {
      const módulos = detectarMódulos(inventarioConMódulos);
      
      const verificaciones: Record<string, string> = {
        'landing-next': 'landing-next',
        'server': 'server',
        'rust-sidecar': 'rust-sidecar',
        'device-agent': 'device-agent',
        'supabase': 'supabase',
        '.kiro': '.kiro',
        'otros': 'otros',
      };
      
      for (const módulo of módulos) {
        expect(módulo.raíz).toBe(verificaciones[módulo.nombre]);
      }
    });

    it('solo debe incluir módulos con archivos', () => {
      const módulos = detectarMódulos(inventarioConMódulos);
      
      // Ningún módulo debe tener 0 archivos
      for (const módulo of módulos) {
        expect(módulo.archivos.length).toBeGreaterThan(0);
      }
    });
  });

  describe('Integración: Property 2 - Los módulos se clasifican correctamente por ruta', () => {
    it('Validar: requirements.1.2 - todos los prefijos conocidos mapean a módulos correctos', () => {
      const archivosConPrefijos: InfoDelArchivo[] = [
        {
          ruta: 'landing-next/deep/path/file.tsx',
          rutaCompleta: '/w/landing-next/deep/path/file.tsx',
          lenguaje: Lenguaje.TypeScript,
          tamaño: 100,
          creado: new Date(),
          modificado: new Date(),
        },
        {
          ruta: 'server/api/route.ts',
          rutaCompleta: '/w/server/api/route.ts',
          lenguaje: Lenguaje.TypeScript,
          tamaño: 100,
          creado: new Date(),
          modificado: new Date(),
        },
        {
          ruta: 'rust-sidecar/crates/core/lib.rs',
          rutaCompleta: '/w/rust-sidecar/crates/core/lib.rs',
          lenguaje: Lenguaje.Rust,
          tamaño: 100,
          creado: new Date(),
          modificado: new Date(),
        },
        {
          ruta: 'device-agent/src/agent.py',
          rutaCompleta: '/w/device-agent/src/agent.py',
          lenguaje: Lenguaje.Python,
          tamaño: 100,
          creado: new Date(),
          modificado: new Date(),
        },
        {
          ruta: 'supabase/migrations/001.sql',
          rutaCompleta: '/w/supabase/migrations/001.sql',
          lenguaje: Lenguaje.SQL,
          tamaño: 100,
          creado: new Date(),
          modificado: new Date(),
        },
        {
          ruta: '.kiro/specs/plan.md',
          rutaCompleta: '/w/.kiro/specs/plan.md',
          lenguaje: Lenguaje.Configuración,
          tamaño: 100,
          creado: new Date(),
          modificado: new Date(),
        },
      ];

      const inventario: InventarioDeArchivos = {
        archivos: archivosConPrefijos,
        resumen: {
          totalArchivos: archivosConPrefijos.length,
          totalTamaño: archivosConPrefijos.reduce((s, f) => s + f.tamaño, 0),
          archivoPorLenguaje: {
            [Lenguaje.TypeScript]: 2,
            [Lenguaje.JavaScript]: 0,
            [Lenguaje.Rust]: 1,
            [Lenguaje.Python]: 1,
            [Lenguaje.SQL]: 1,
            [Lenguaje.Configuración]: 1,
          },
          exclusionesAplicadas: [],
        },
      };

      const módulos = detectarMódulos(inventario);
      const mapa: Record<string, string> = {};
      
      for (const módulo of módulos) {
        for (const archivo of módulo.archivos) {
          mapa[archivo.ruta] = módulo.nombre;
        }
      }

      // Verificar que cada archivo se clasificó en su módulo correcto
      expect(mapa['landing-next/deep/path/file.tsx']).toBe('landing-next');
      expect(mapa['server/api/route.ts']).toBe('server');
      expect(mapa['rust-sidecar/crates/core/lib.rs']).toBe('rust-sidecar');
      expect(mapa['device-agent/src/agent.py']).toBe('device-agent');
      expect(mapa['supabase/migrations/001.sql']).toBe('supabase');
      expect(mapa['.kiro/specs/plan.md']).toBe('.kiro');
    });
  });
});
