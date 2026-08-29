# Documento de Diseño: Sistema de Valoración Técnico-Financiera de ByeBut

## Introducción

Este documento de diseño especifica la arquitectura, algoritmos, estructuras de datos y enfoque de implementación de un sistema integral de valoración técnico-financiera para la plataforma ByeBut. El sistema analiza la base de código existente a través de cinco subsistemas principales (Next.js Landing, Express Backend, Rust Sidecar, Python Device Agent, Supabase Schema), aplica múltiples metodologías de valoración (COCOMO II, Function Points, RCN/RCNLD, DCF, Berkus, Scorecard), y produce reportes de valoración detallados en formatos markdown y planilla de cálculo.

## Arquitectura del Sistema

### Arquitectura de Alto Nivel

El sistema de valoración sigue una arquitectura de pipeline con seis fases principales:

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Scanner de  │────>│   Analizador │────>│ Clasificador │
│  Workspace   │     │ de Codebase  │     │ de Atribución│
└──────────────┘     └──────────────┘     └──────────────┘
                                                  │
                                                  v
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Generador   │<────│   Motor de   │<────│  Calculador  │
│   de Reportes│     │ Metodologías │     │   de Costos  │
└──────────────┘     └──────────────┘     └──────────────┘
```

### Descripciones de Componentes

**Scanner de Workspace**
- **Responsabilidad**: Recorrido del sistema de archivos, filtrado de exclusiones, detección de tipos de archivo
- **Entrada**: Ruta raíz del workspace, patrones de exclusión (node_modules, .git, dist, build, vendor)
- **Salida**: Inventario de archivos con rutas, extensiones, tamaños

**Analizador de Codebase**
- **Responsabilidad**: Conteo de SLOC, medición de complejidad, extracción de dependencias, detección de tecnologías
- **Entrada**: Inventario de archivos del Scanner
- **Salida**: Resultados de análisis (SLOC por lenguaje, puntuaciones de complejidad, grafo de dependencias, inventario de tecnologías)

**Clasificador de Atribución**
- **Responsabilidad**: Estimación del origen del código (escrito por fundador, asistido por IA, scaffolding)
- **Entrada**: Archivos + metadatos de git + sobrescrituras manuales
- **Salida**: Porcentajes de atribución por archivo/módulo

**Calculador de Costos**
- **Responsabilidad**: COCOMO II, Function Points, conversión de esfuerzo a costo, cuantificación de deuda técnica
- **Entrada**: Resultados de análisis + datos de atribución + configuración de costos
- **Salida**: Estimaciones de esfuerzo (person-meses, person-horas), estimaciones de costo (tasas LatAm/US/EU), costos de deuda técnica

**Motor de Metodologías**
- **Responsabilidad**: RCN/RCNLD, DCF, Berkus, Scorecard, múltiplos SaaS, primas estratégicas
- **Entrada**: Estimaciones de costo + supuestos de negocio + datos de mercado
- **Salida**: Valuaciones por metodología, análisis de sensibilidad, controles de validación

**Generador de Reportes**
- **Responsabilidad**: Reporte markdown, libro Excel, visualizaciones, registro de supuestos
- **Entrada**: Todos los resultados del pipeline
- **Salida**: valuation_report.md, valuation_workbook.xlsx, registro de validación

### Flujo de Datos

```typescript
// Fase 1: Escaneo del workspace
RaízDelWorkspace → Scanner → FileInventory[]

// Fase 2: Análisis de código
FileInventory[] → Analizador → {
  sloc: SLOCPorLenguaje,
  complejidad: MétricasDeComplejidad,
  dependencias: GrafoDeDependencias,
  tecnologías: InventarioDeTecnologías
}

// Fase 3: Atribución
ResultadosDelAnálisis + MetadatosDeGit + SobrescriturasDeLaConfiguración → Clasificador → DatosDeAtribución

// Fase 4: Cálculo de costos
ResultadosDelAnálisis + DatosDeAtribución + ConfigDeCostos → Calculador → {
  estimacionesCOCOMO: EstimacionesDeEsfuerzo,
  estimacionesFunctionPoint: EstimacionesDeEsfuerzo,
  costosDeDeudaTécnica: AnálisisDeDeudaTécnica,
  costosDeInfraestructura: CostosDeInfraestructura
}

// Fase 5: Metodologías de valoración
EstimacionesDeCosto + SupuestosDeNegocio + DatosDelMercado → Motor → {
  rcn: CostoDeReposiciónNuevo,
  rcnld: CostoDeReposiciónNuevoMenosDepreciación,
  dcf: FlujoDeCajaDescontado,
  berkus: ValoraciónDeBerkus,
  scorecard: ValoraciónDeScorecard,
  múltiplosDeS aas: ComparacionesDeMercado,
  premiasEstratégicas: EscenariosDEAdquirentes,
  validación: ReporteDeValidación
}

// Fase 6: Generación de reportes
TodosLosResultados → Generador → {
  reporteMarkdown: string,
  libroDeExcel: Buffer,
  registroDeValidación: RegistroDeValidación
}
```

## Modelos de Datos

### Estructuras de Datos Principales

```typescript
// Métricas de archivo y código
interface InfoDelArchivo {
  ruta: string;
  lenguaje: Lenguaje;
  sloc: number;
  complejidadCiclomática: number;
  atribución: {
    códigoDeFundador: number;    // porcentaje 0-100
    códigoAsistidoPorIA: number; // porcentaje 0-100
    códigoDeScaffolding: number; // porcentaje 0-100
  };
}

enum Lenguaje {
  TypeScript = "typescript",
  JavaScript = "javascript",
  Rust = "rust",
  Python = "python",
  SQL = "sql",
  Configuración = "config"
}

interface SLOCPorLenguaje {
  typeScript: number;
  javaScript: number;
  rust: number;
  python: number;
  sql: number;
  configuración: number;
  total: number;
}

interface MétricasDeComplejidad {
  complejidadPromedio: number;
  complejidadMáxima: number;
  archivosConAltaComplejidad: string[]; // archivos con >20 complejidad o >500 SLOC
}

interface GrafoDeDependencias {
  packageJson: Dependencia[];
  cargoToml: Dependencia[];
  requirementsTxt: Dependencia[];
  migracionesDSupabase: string[];
}

interface Dependencia {
  nombre: string;
  versión: string;
  tipo: "directa" | "dev" | "peer";
}

interface InventarioDeTecnologías {
  frameworks: string[];  // ej: "Next.js 14", "Express", "Axum", "Tokio"
  librerías: string[];   // ej: "React", "Zod", "ioredis"
  patrones: string[];    // ej: "API Routes", "WebSocket", "RLS"
}

// Estructura de módulos
interface Módulo {
  nombre: string;
  ruta: string;
  sloc: SLOCPorLenguaje;
  archivos: InfoDelArchivo[];
  esfuerzo: EstimacionesDeEsfuerzo;
  costo: EstimacionesDeCosto;
}

enum NombreDelMódulo {
  LandingNext = "Landing_Next",
  ExpressBackend = "Express_Backend",
  RustSidecar = "Rust_Sidecar",
  PythonDeviceAgent = "Python_Device_Agent",
  SupabaseSchema = "Supabase_Schema",
  ConfiguraciónDeInfraestructura = "Infrastructure_Config"
}

// Esfuerzo y costo
interface EstimacionesDeEsfuerzo {
  personMesesCOCOMO: EstimaciónDeRango;
  functionPoints: number;
  horasDeFunctionPoints: EstimaciónDeRango;
  personMesesAjustadosPorIA: EstimaciónDeRango;
}

interface EstimaciónDeRango {
  bajo: number;
  medio: number;
  alto: number;
}

interface EstimacionesDeCosto {
  costoLatAm: EstimaciónDeRango; // USD
  costoUS: EstimaciónDeRango;    // USD
  costoEU: EstimaciónDeRango;    // EUR
}

// Deuda técnica
interface AnálisisDeDeudaTécnica {
  problemasAlCríticos: Problema[];
  problemasAltos: Problema[];
  problemasMedios: Problema[];
  esfuerzoDeRemedición: {
    díasAlCríticos: number;
    díasAltos: number;
    díasMedios: number;
    díasTotales: number;
  };
  costoDeRemedición: EstimacionesDeCosto;
}

interface Problema {
  archivo: string;
  línea: number;
  severidad: "crítica" | "alta" | "media";
  categoría: "deprecated" | "seguridad" | "calidad" | "documentación";
  descripción: string;
}

// Infraestructura
interface CostosDeInfraestructura {
  desarrollo: CostoMensual;
  staging: CostoMensual;
  producción: CostoMensual;
  total: CostoMensual;
  proyecciones: {
    unAño: CostoMensual;
    dosAños: CostoMensual;
    cincoAños: CostoMensual;
  };
  escenariosDEEscalado: {
    escala10x: CostoMensual;
    escala100x: CostoMensual;
    escala1000x: CostoMensual;
  };
}

interface CostoMensual {
  postgres: number;
  redis: number;
  hosting: number;
  cdn: number;
  apis: number;
  total: number;
}

// Metodologías de valoración
interface CostoDeReposiciónNuevo {
  slocTotal: number;
  esfuerzoTotalMeses: EstimaciónDeRango;
  costoLatAm: EstimaciónDeRango;
  costoUS: EstimaciónDeRango;
  costoEU: EstimaciónDeRango;
  porMódulo: Map<NombreDelMódulo, EstimacionesDeCosto>;
}

interface CostoDeReposiciónNuevoMenosDepreciación {
  rcn: CostoDeReposiciónNuevo;
  costoDEDeudaTécnica: number;
  tasaDeObsolescencia: number; // 0.10 a 0.30 (10%-30%)
  montoDeObsolescencia: number;
  rcnld: EstimaciónDeRango;
}

interface FlujoDeCajaDescontado {
  supuestos: SupuestosDeFlujoDeCaja;
  proyecciones: ProyecciónAnual[];
  valorTerminal: number;
  vpn: number;
  análisisDeS ensibilidad: MatrizDESensibilidad;
}

interface SupuestosDeFlujoDeCaja {
  tasaDeAdquisiciónDeClientes: number[];  // por año
  arpu: number[];                         // por año
  tasaDEChurn: number[];                  // por año
  margenBruto: number[];                  // por año
  crecimientoDEOpex: number[];            // por año
  wacc: number;                           // ej: 0.45 (45%)
  tasaDECrecimientoTerminal: number;      // ej: 0.03 (3%)
  múltiploTerminal: number;               // ej: 5x ingresos
}

interface ProyecciónAnual {
  año: number;
  clientes: number;
  ingresos: number;
  cogs: number;
  gananciaBruta: number;
  opex: number;
  ebitda: number;
  capex: number;
  flujoDECajaLibre: number;
  factorDeDescuento: number;
  valorPresente: number;
}

interface MatrizDESensibilidad {
  rangoDeWACC: number[];      // ej: [0.35, 0.40, 0.45, 0.50, 0.55]
  rangoDECrecimiento: number[];    // ej: [0.7, 0.85, 1.0, 1.15, 1.3]
  rangoDeMultiplo: number[];  // ej: [3, 4, 5, 6, 7]
  gridDeVPN: number[][];      // vpn para cada combinación (wacc, crecimiento)
}

interface ValoraciónDEBerkus {
  ideaSólida: number;                     // 0 a 500000
  prototipo: number;                      // 0 a 500000
  gestionDECalidad: number;               // 0 a 500000
  relacionesEstratégicas: number;         // 0 a 500000
  lanzamientoDEProducto: number;          // 0 a 500000
  total: number;                          // máx 2500000
  justificaciones: Map<string, string>;
}

interface ValoraciónDeScorecard {
  línea: number;  // USD 2M a 5M para SaaS seed en LatAm
  factores: {
    equipoDeGestión: FactorDeScorecard;               // peso: 30%
    tamañoDelMercado: FactorDeScorecard;              // peso: 25%
    tecnologíaDelProducto: FactorDeScorecard;         // peso: 15%
    ambienteCompetitivo: FactorDeScorecard;           // peso: 10%
    marketingSalesVertas: FactorDeScorecard;          // peso: 10%
    necesidadDeInversión: FactorDeScorecard;          // peso: 5%
    otro: FactorDeScorecard;                          // peso: 5%
  };
  valoraciónAjustada: number;
  justificaciones: Map<string, string>;
}

interface FactorDeScorecard {
  peso: number;           // 0.0 a 1.0
  puntuación: number;     // 0.0 a 2.0 (0=pobre, 1=promedio, 2=excelente)
  multiplicadorDeAjuste: number; // puntuación relativa al promedio
}

interface ComparacionesDeMercado {
  pares: ParComparable[];
  métricasDeByeBut: {
    arrActual: number;
    arrProyectado: EstimaciónDeRango;
    tasaDECrecimiento: number;
  };
  rangoDeValoración: EstimaciónDeRango;
}

interface ParComparable {
  nombre: string;
  vertical: string;       // "control parental", "EdTech", "seguridad familiar"
  fase: string;          // "temprana", "crecimiento", "madura"
  arr: number;
  valoración: number;
  múltiplo: number;       // valoración / ARR
  ajusteLatAm: number;    // 0.6 a 0.8 (descuento del 20-40%)
}

interface EscenariosDEAdquirentes {
  escenarios: EscenarioDeAdquirente[];
}

interface EscenarioDeAdquirente {
  tipoDeAdquirente: string;  // "plataforma EdTech", "incumbente de control parental", etc.
  valoraciónBase: number;
  sinergias: {
    ventasCruzadasDeClientes: number;
    ahorrosDeintegraciónDETecnología: number;
    expansiónDelMercado: number;
    amenazaCompetitiva: number;
    total: number;
  };
  primaEstraégica: number;  // 0.2 a 1.0 (20% a 100%)
  valoraciónEstratégica: number;
  justificación: string;
}

// Validación
interface ReporteDeValidación {
  estado: "APROBADO" | "REVISIÓN" | "RECHAZADO";
  controles: ControlDeValidación[];
  banderas: BanderaDeValidación[];
}

interface ControlDeValidación {
  nombre: string;
  aprobado: boolean;
  actual: number;
  esperado: string;
  severidad: "crítica" | "advertencia" | "info";
}

interface BanderaDeValidación {
  metodología: string;
  problema: string;
  recomendación: string;
}

// Configuración
interface ConfigDEValoración {
  tasasDEDesarrollador: {
    latAm: { bajo: number; medio: number; alto: number }; // USD/hora
    us: { bajo: number; medio: number; alto: number };     // USD/hora
    eu: { bajo: number; medio: number; alto: number };     // EUR/hora
  };
  factoresDEaceleraciónDEIA: {
    ui: { bajo: number; medio: number; alto: number };      // 3-6x
    backend: { bajo: number; medio: number; alto: number }; // 2-4x
    sistemas: { bajo: number; medio: number; alto: number }; // 1.2-2x
    baseDEDatos: { bajo: number; medio: number; alto: number }; // 2-3x
  };
  parámetrosDECOCOMO: {
    a: number;  // 2.94 para modo orgánico
    b: number;  // 1.05 para modo orgánico
  };
  tasasDEFunctionPoint: {
    horasPorFP: { bajo: number; medio: number; alto: number }; // 6-12 horas/FP
  };
  tasasDEDeudaTécnica: {
    díasPorKLOC: { bajo: number; medio: number; alto: number }; // 1.6-2.1 días/KLOC
  };
  rangoDeWACC: {
    latAm: { bajo: number; medio: number; alto: number }; // 0.35-0.55
    us: { bajo: number; medio: number; alto: number };     // 0.15-0.25
    eu: { bajo: number; medio: number; alto: number };     // 0.12-0.22
  };
  tasasDEObsolescencia: {
    bajo: number;  // 0.10
    medio: number;  // 0.20
    alto: number; // 0.30
  };
  horasDEPersonMes: number; // 152 horas efectivas
  datosDelMercado: {
    líneasLatAmSeed: { bajo: number; medio: number; alto: number }; // USD
    múltiplos DeSaas: { bajo: number; medio: number; alto: number };     // multiplicador ARR
    descuentoLatAm: { bajo: number; medio: number; alto: number };     // 0.20-0.40
  };
}
```

## Algoritmos y Fórmulas

### 1. Algoritmo de Conteo de SLOC

```typescript
function contarSLOC(archivo: string, lenguaje: Lenguaje): number {
  const contenido = leerArchivo(archivo);
  const líneas = contenido.split('\n');
  
  let sloc = 0;
  let enComentarioDeBloque = false;
  
  for (const línea of líneas) {
    const sinEspacios = línea.trim();
    
    // Saltar líneas vacías
    if (sinEspacios.length === 0) continue;
    
    // Manejar comentarios de bloque basado en lenguaje
    if (lenguaje === Lenguaje.TypeScript || lenguaje === Lenguaje.JavaScript) {
      if (sinEspacios.startsWith('/*')) enComentarioDeBloque = true;
      if (enComentarioDeBloque) {
        if (sinEspacios.endsWith('*/')) enComentarioDeBloque = false;
        continue;
      }
      if (sinEspacios.startsWith('//')) continue;
    } else if (lenguaje === Lenguaje.Rust) {
      if (sinEspacios.startsWith('/*')) enComentarioDeBloque = true;
      if (enComentarioDeBloque) {
        if (sinEspacios.endsWith('*/')) enComentarioDeBloque = false;
        continue;
      }
      if (sinEspacios.startsWith('//')) continue;
    } else if (lenguaje === Lenguaje.Python) {
      if (sinEspacios.startsWith('#')) continue;
      if (sinEspacios.startsWith('"""') || sinEspacios.startsWith("'''")) {
        // Alternar estado de docstring (simplificado)
        continue;
      }
    } else if (lenguaje === Lenguaje.SQL) {
      if (sinEspacios.startsWith('--')) continue;
    }
    
    sloc++;
  }
  
  return sloc;
}
```

### 2. Fórmula de COCOMO II Post-Arquitectura

**Ecuación Básica de Esfuerzo COCOMO II:**

```
PM = A × (SLOC/1000)^B × EAF
```

Donde:
- **PM** = Person-Meses de esfuerzo
- **A** = 2.94 (constante de modo orgánico)
- **B** = 1.05 (exponente de modo orgánico)
- **SLOC** = Líneas de Código Fuente (en miles)
- **EAF** = Factor de Ajuste de Esfuerzo (producto de conductores de costo)

**Factores de Escala (aplicados al exponente B):**

```
B = 0.91 + 0.01 × Σ(SF_i)

SF = PREC + FLEX + RESL + TEAM + PMAT
```

Para ByeBut (valores típicos de startup en etapa temprana):
- **PREC** (Precedencia) = 4.0 (baja, dominio nuevo)
- **FLEX** (Flexibilidad de Desarrollo) = 3.0 (media, algunas restricciones)
- **RESL** (Resolución de Arquitectura/Riesgo) = 3.5 (media-alta, cierta incertidumbre)
- **TEAM** (Cohesión del Equipo) = 2.0 (alta, liderada por fundador)
- **PMAT** (Madurez del Proceso) = 4.5 (baja, etapa temprana)

```
SF_total = 17.0
B = 0.91 + 0.01 × 17.0 = 1.08
```

**Conductores de Costo (multiplicadores EAF):**

Factores de Producto:
- **RELY** (Confiabilidad Requerida) = 1.10 (alta, aplicación de seguridad familiar)
- **DATA** (Tamaño de Base de Datos) = 1.00 (nominal)
- **CPLX** (Complejidad del Producto) = 1.15 (media-alta, WebSocket + crypto)
- **RUSE** (Reutilización Requerida) = 1.00 (nominal)
- **DOCU** (Documentación) = 0.95 (media-baja, velocidad de startup)

Factores de Plataforma:
- **TIME** (Restricción de Tiempo de Ejecución) = 1.00 (nominal)
- **STOR** (Restricción de Almacenamiento Principal) = 1.00 (nominal)
- **PVOL** (Volatilidad de Plataforma) = 0.95 (plataformas cloud estables)

Factores de Personal:
- **ACAP** (Capacidad de Analista) = 0.85 (alta, fundador experimentado)
- **PCAP** (Capacidad de Programador) = 0.88 (alta, aumentado por IA)
- **PCON** (Continuidad de Personal) = 1.00 (nominal, fundador individual)
- **APEX** (Experiencia en Aplicaciones) = 0.95 (media-alta)
- **PLEX** (Experiencia en Plataforma) = 0.95 (media-alta)
- **LTEX** (Experiencia en Lenguaje/Herramientas) = 0.91 (alta, stack moderno)

Factores de Proyecto:
- **TOOL** (Uso de Herramientas de Software) = 0.90 (muy alto, asistentes de IA)
- **SITE** (Desarrollo Multi-sitio) = 1.00 (nominal, desarrollador único)
- **SCED** (Cronograma Requerido) = 1.00 (nominal)

```
EAF = 1.10 × 1.00 × 1.15 × 1.00 × 0.95 × 1.00 × 1.00 × 0.95 
      × 0.85 × 0.88 × 1.00 × 0.95 × 0.95 × 0.91 × 0.90 × 1.00 × 1.00
    = 0.756
```

**Ajuste de Aceleración por IA:**

Después de computar el PM base de COCOMO, aplicar factores de aceleración por IA según tipo de módulo:

```typescript
function esfuerzoAjustadoPorIA(
  pmBase: number,
  tipoDeModulo: NombreDelMódulo,
  config: ConfigDEValoración
): EstimaciónDeRango {
  let factor: { bajo: number; medio: number; alto: number };
  
  switch (tipoDeModulo) {
    case NombreDelMódulo.LandingNext:
      factor = config.factoresDEaceleraciónDEIA.ui; // 3-6x
      break;
    case NombreDelMódulo.ExpressBackend:
    case NombreDelMódulo.PythonDeviceAgent:
      factor = config.factoresDEaceleraciónDEIA.backend; // 2-4x
      break;
    case NombreDelMódulo.RustSidecar:
      factor = config.factoresDEaceleraciónDEIA.sistemas; // 1.2-2x
      break;
    case NombreDelMódulo.SupabaseSchema:
      factor = config.factoresDEaceleraciónDEIA.baseDEDatos; // 2-3x
      break;
    case NombreDelMódulo.ConfiguraciónDeInfraestructura:
      factor = config.factoresDEaceleraciónDEIA.backend; // 2-4x
      break;
  }
  
  return {
    bajo: pmBase / factor.alto,   // aceleración alta = esfuerzo bajo
    medio: pmBase / factor.medio,
    alto: pmBase / factor.bajo    // aceleración baja = esfuerzo alto
  };
}
```

**Cálculo Completo de COCOMO II:**

```typescript
function calcularCOCOMO(
  sloc: number,
  tipoDeModulo: NombreDelMódulo,
  config: ConfigDEValoración
): EstimaciónDeRango {
  const A = config.parámetrosDECOCOMO.a; // 2.94
  const B = 1.08; // con factores de escala
  const EAF = 0.756; // producto de conductores de costo
  
  const pmBase = A * Math.pow(sloc / 1000, B) * EAF;
  
  return esfuerzoAjustadoPorIA(pmBase, tipoDeModulo, config);
}
```

### 3. Cálculo de Function Points (IFPUG)

**Function Points sin Ajustar (UFP):**

```
UFP = Σ(Conteo_i × Peso_i)
```

Pesos de componentes:
- **Entradas Externas (EI)**: Endpoints de API que aceptan datos
  - Simple: 3 FP
  - Promedio: 4 FP
  - Compleja: 6 FP
- **Salidas Externas (EO)**: Reportes, respuestas con datos derivados
  - Simple: 4 FP
  - Promedio: 5 FP
  - Compleja: 7 FP
- **Consultas Externas (EQ)**: Endpoints de API de solo lectura
  - Simple: 3 FP
  - Promedio: 4 FP
  - Compleja: 6 FP
- **Archivos Lógicos Internos (ILF)**: Tablas de base de datos
  - Simple: 7 FP
  - Promedio: 10 FP
  - Compleja: 15 FP
- **Archivos de Interfaz Externos (EIF)**: APIs externas integradas
  - Simple: 5 FP
  - Promedio: 7 FP
  - Compleja: 10 FP

**Para ByeBut (estimado):**

```typescript
function calcularFunctionPoints(): number {
  const ei = 25; // endpoints de API (POST/PUT/DELETE)
  const eo = 15; // reportes, dashboards
  const eq = 30; // endpoints GET
  const ilf = 20; // tablas de BD (devices_unified, usuarios, sesiones, etc.)
  const eif = 8;  // APIs externas (Supabase Auth, Railway, Vercel, proveedores de pago)
  
  // Asumir complejidad promedio para la mayoría de componentes
  const ufp = (ei * 4) + (eo * 5) + (eq * 4) + (ilf * 10) + (eif * 7);
  
  // UFP = 100 + 75 + 120 + 200 + 56 = 551 FP
  
  return ufp;
}
```

**Convertir FP a Person-Horas:**

```typescript
function functionPointsAHoras(
  fp: number,
  config: ConfigDEValoración
): EstimaciónDeRango {
  const tasas = config.tasasDEFunctionPoint.horasPorFP; // 6-12 horas/FP
  
  return {
    bajo: fp * tasas.bajo,
    medio: fp * tasas.medio,
    alto: fp * tasas.alto
  };
}
```

### 4. Cuantificación de Deuda Técnica (Método CAST)

**Fórmula de Esfuerzo de Remedición:**

```
Esfuerzo_Remedición_Días = (SLOC / 1000) × Días_por_KLOC × Peso_Severidad
```

Pesos de severidad:
- Crítica: 1.5× (bloquea producción, vulnerabilidades de seguridad)
- Alta: 1.0× (impacta mantenibilidad, APIs deprecadas)
- Media: 0.5× (problemas cosméticos, code smells menores)

```typescript
function calcularDeudaTécnica(
  sloc: number,
  problemas: Problema[],
  config: ConfigDEValoración
): AnálisisDeDeudaTécnica {
  const kloc = sloc / 1000;
  const tasa = config.tasasDEDeudaTécnica.díasPorKLOC.medio; // 1.85 días/KLOC
  
  const problemasAlCríticos = problemas.filter(i => i.severidad === "crítica");
  const problemasAltos = problemas.filter(i => i.severidad === "alta");
  const problemasMedios = problemas.filter(i => i.severidad === "media");
  
  const díasAlCríticos = kloc * tasa * 1.5;
  const díasAltos = kloc * tasa * 1.0;
  const díasMedios = kloc * tasa * 0.5;
  const díasTotales = díasAlCríticos + díasAltos + díasMedios;
  
  const tasaDíaLatAm = config.tasasDEDesarrollador.latAm.medio * 8; // 8 horas/día
  const costoDeRemedición = díasTotales * tasaDíaLatAm;
  
  return {
    problemasAlCríticos,
    problemasAltos,
    problemasMedios,
    esfuerzoDeRemedición: {
      díasAlCríticos,
      díasAltos,
      díasMedios,
      díasTotales
    },
    costoDeRemedición: {
      costoLatAm: {
        bajo: díasTotales * config.tasasDEDesarrollador.latAm.bajo * 8,
        medio: costoDeRemedición,
        alto: díasTotales * config.tasasDEDesarrollador.latAm.alto * 8
      },
      costoUS: {
        bajo: díasTotales * config.tasasDEDesarrollador.us.bajo * 8,
        medio: díasTotales * config.tasasDEDesarrollador.us.medio * 8,
        alto: díasTotales * config.tasasDEDesarrollador.us.alto * 8
      },
      costoEU: {
        bajo: díasTotales * config.tasasDEDesarrollador.eu.bajo * 8,
        medio: díasTotales * config.tasasDEDesarrollador.eu.medio * 8,
        alto: díasTotales * config.tasasDEDesarrollador.eu.alto * 8
      }
    }
  };
}
```

### 5. Cálculo de RCN y RCNLD

**Costo de Reposición Nuevo (RCN):**

```
RCN = Σ(Costo_Módulo_i) + Costo_Setup_Infraestructura
```

```typescript
function calcularRCN(
  módulos: Módulo[],
  costoDeSetupDeInfra: number
): CostoDeReposiciónNuevo {
  const slocTotal = módulos.reduce((suma, m) => suma + m.sloc.total, 0);
  
  const esfuerzoTotalMeses: EstimaciónDeRango = {
    bajo: módulos.reduce((suma, m) => suma + m.esfuerzo.personMesesAjustadosPorIA.bajo, 0),
    medio: módulos.reduce((suma, m) => suma + m.esfuerzo.personMesesAjustadosPorIA.medio, 0),
    alto: módulos.reduce((suma, m) => suma + m.esfuerzo.personMesesAjustadosPorIA.alto, 0)
  };
  
  const porMódulo = new Map<NombreDelMódulo, EstimacionesDeCosto>();
  módulos.forEach(m => porMódulo.set(m.nombre, m.costo));
  
  const costoLatAm: EstimaciónDeRango = {
    bajo: módulos.reduce((suma, m) => suma + m.costo.costoLatAm.bajo, 0) + costoDeSetupDeInfra,
    medio: módulos.reduce((suma, m) => suma + m.costo.costoLatAm.medio, 0) + costoDeSetupDeInfra,
    alto: módulos.reduce((suma, m) => suma + m.costo.costoLatAm.alto, 0) + costoDeSetupDeInfra
  };
  
  // Similar para costoUS y costoEU
  
  return { slocTotal, esfuerzoTotalMeses, costoLatAm, costoUS, costoEU, porMódulo };
}
```

**Costo de Reposición Nuevo Menos Depreciación (RCNLD):**

```
RCNLD = RCN - Costo_Deuda_Técnica - Depreciación_Obsolescencia

Depreciación_Obsolescencia = RCN × Tasa_Obsolescencia
```

```typescript
function calcularRCNLD(
  rcn: CostoDeReposiciónNuevo,
  deudaTécnica: AnálisisDeDeudaTécnica,
  config: ConfigDEValoración
): CostoDeReposiciónNuevoMenosDepreciación {
  const tasaDeObsolescencia = config.tasasDEObsolescencia.medio; // 0.20 (20%)
  
  const montoDeObsolescencia = rcn.costoLatAm.medio * tasaDeObsolescencia;
  const costoDEDeudaTécnica = deudaTécnica.costoDeRemedición.costoLatAm.medio;
  
  const valorRCNLD = rcn.costoLatAm.medio - costoDEDeudaTécnica - montoDeObsolescencia;
  
  return {
    rcn,
    costoDEDeudaTécnica,
    tasaDeObsolescencia,
    montoDeObsolescencia,
    rcnld: {
      bajo: rcn.costoLatAm.bajo - costoDEDeudaTécnica - (rcn.costoLatAm.bajo * tasaDeObsolescencia),
      medio: valorRCNLD,
      alto: rcn.costoLatAm.alto - costoDEDeudaTécnica - (rcn.costoLatAm.alto * tasaDeObsolescencia)
    }
  };
}
```

### 6. Flujo de Caja Descontado (DCF)

**Proyección de Flujo de Caja Libre:**

```
Ingresos_Año_i = Clientes_i × ARPU_i
COGS_Año_i = Ingresos_i × (1 - Margen_Bruto_i)
Ganancia_Bruta_Año_i = Ingresos_i - COGS_i
EBITDA_Año_i = Ganancia_Bruta_i - Opex_i
FCL_Año_i = EBITDA_i - Capex_i
```

**Factor de Descuento:**

```
Factor_Descuento_i = 1 / (1 + WACC)^i
```

**Valor Presente:**

```
VP_i = FCL_i × Factor_Descuento_i
```

**Valor Terminal (Método de Crecimiento Perpetuo):**

```
Valor_Terminal = FCL_año5 × (1 + g) / (WACC - g)

Donde g = tasa de crecimiento terminal (2-4%)
```

**Valor Terminal (Método de Múltiplo de Salida):**

```
Valor_Terminal = Ingresos_año5 × Múltiplo_Salida

Donde Múltiplo_Salida = 3-8× para SaaS
```

**Valor Neto Presente:**

```
VPN = Σ(VP_i) + (Valor_Terminal / (1 + WACC)^5)
```

```typescript
function calcularDCF(supuestos: SupuestosDeFlujoDeCaja): FlujoDeCajaDescontado {
  const proyecciones: ProyecciónAnual[] = [];
  let clientes = 0;
  
  for (let año = 1; año <= 5; año++) {
    clientes += supuestos.tasaDeAdquisiciónDeClientes[año - 1];
    clientes = clientes * (1 - supuestos.tasaDEChurn[año - 1]);
    
    const ingresos = clientes * supuestos.arpu[año - 1];
    const cogs = ingresos * (1 - supuestos.margenBruto[año - 1]);
    const gananciaBruta = ingresos - cogs;
    const opex = año === 1 
      ? 300000  // estimación de opex inicial
      : proyecciones[año - 2].opex * (1 + supuestos.crecimientoDEOpex[año - 1]);
    const ebitda = gananciaBruta - opex;
    const capex = ingresos * 0.05; // 5% de ingresos como capex
    const flujoDECajaLibre = ebitda - capex;
    
    const factorDeDescuento = 1 / Math.pow(1 + supuestos.wacc, año);
    const valorPresente = flujoDECajaLibre * factorDeDescuento;
    
    proyecciones.push({
      año,
      clientes,
      ingresos,
      cogs,
      gananciaBruta,
      opex,
      ebitda,
      capex,
      flujoDECajaLibre,
      factorDeDescuento,
      valorPresente
    });
  }
  
  // Valor terminal usando crecimiento perpetuo
  const fcl_año5 = proyecciones[4].flujoDECajaLibre;
  const valorTerminal = fcl_año5 * (1 + supuestos.tasaDECrecimientoTerminal) 
                        / (supuestos.wacc - supuestos.tasaDECrecimientoTerminal);
  const vp_terminal = valorTerminal / Math.pow(1 + supuestos.wacc, 5);
  
  const vpn = proyecciones.reduce((suma, p) => suma + p.valorPresente, 0) + vp_terminal;
  
  return { supuestos, proyecciones, valorTerminal, vpn, análisisDeS ensibilidad };
}
```

### 7. Método de Berkus

```
Valoración_Total = Idea_Sólida + Prototipo + Equipo_Calidad + Relaciones_Estratégicas + Lanzamiento_Producto

Máximo por factor = 500K
Máximo total = 2.5M
```

```typescript
function calcularBerkus(): ValoraciónDEBerkus {
  return {
    ideaSólida: 400000,                 // Concepto fuerte, problema validado
    prototipo: 450000,                  // Producto funcional en 5 subsistemas
    gestionDECalidad: 350000,           // Fundador técnico, pero solo (riesgo)
    relacionesEstratégicas: 200000,     // Pipeline, sin contratos firmados aún
    lanzamientoDEProducto: 250000,      // Demo lista, pre-ingresos
    total: 1650000,
    justificaciones: new Map([
      ["ideaSólida", "Control parental + EdTech + seguridad familiar es mercado validado con demanda creciente"],
      ["prototipo", "Plataforma funcional con Next.js, Express, Rust, agentes Python e integración Supabase"],
      ["gestionDECalidad", "Fundador técnico experimentado, pero equipo individual introduce riesgo de ejecución"],
      ["relacionesEstratégicas", "Conversaciones de pipeline con compradores institucionales, sin contratos comprometidos"],
      ["lanzamientoDEProducto", "Demo lista para 31/08, sin ingresos aún, ejecución temprana de GTM"]
    ])
  };
}
```

### 8. Método de Scorecard

```
Valoración_Ajustada = Línea × Π(Ajuste_Factor_i)

Ajuste_Factor_i = 0.5 + (Puntuación_i × Peso_i)

Donde Puntuación varía de 0 (pobre) a 2 (excelente), 1 = promedio
```

```typescript
function calcularScorecard(config: ConfigDEValoración): ValoraciónDeScorecard {
  const línea = config.datosDelMercado.líneasLatAmSeed.medio; // USD 3.5M
  
  const factores = {
    equipoDeGestión: { peso: 0.30, puntuación: 1.2, multiplicadorDeAjuste: 1.0 },
    tamañoDelMercado: { peso: 0.25, puntuación: 1.5, multiplicadorDeAjuste: 1.0 },
    tecnologíaDelProducto: { peso: 0.15, puntuación: 1.6, multiplicadorDeAjuste: 1.0 },
    ambienteCompetitivo: { peso: 0.10, puntuación: 1.0, multiplicadorDeAjuste: 1.0 },
    marketingSalesVertas: { peso: 0.10, puntuación: 0.8, multiplicadorDeAjuste: 1.0 },
    necesidadDeInversión: { peso: 0.05, puntuación: 1.2, multiplicadorDeAjuste: 1.0 },
    otro: { peso: 0.05, puntuación: 1.0, multiplicadorDeAjuste: 1.0 }
  };
  
  // Calcular multiplicadores de ajuste
  Object.keys(factores).forEach(clave => {
    const factor = factores[clave];
    factor.multiplicadorDeAjuste = 0.5 + (factor.puntuación * factor.peso);
  });
  
  // Ajuste total
  const ajusteTotal = Object.values(factores)
    .reduce((producto, f) => producto * f.multiplicadorDeAjuste, 1.0);
  
  const valoraciónAjustada = línea * ajusteTotal;
  
  return {
    línea,
    factores,
    valoraciónAjustada,
    justificaciones: new Map([
      ["equipoDeGestión", "Fundador técnico con fuerte ejecución, pero solo aumenta el riesgo"],
      ["tamañoDelMercado", "Mercado de direcciones grande (familias, escuelas, empresas) en LatAm y global"],
      ["tecnologíaDelProducto", "Stack multi-lenguaje sofisticado con agentes Rust propietarios"],
      ["ambienteCompetitivo", "Jugadores establecidos existen, diferenciación a través de local-first + features de IA"],
      ["marketingSalesVertas", "GTM temprana, pipeline pero sin trayectoria de ventas aún"],
      ["necesidadDeInversión", "Necesidades de capital moderadas para GTM, infraestructura escala eficientemente"],
      ["otro", "Ventaja geográfica en LatAm, pero etapa temprana"]
    ])
  };
}
```

### 9. Valoración por Múltiplos de SaaS

```
Valoración = ARR × Múltiplo × Ajuste_Regional

Ajuste_Regional_LatAm = 0.6 a 0.8 (descuento del 20-40% vs US)
```

```typescript
function calcularMúltiplosDESaas(
  arrProyectado: EstimaciónDeRango,
  config: ConfigDEValoración
): ComparacionesDeMercado {
  const pares: ParComparable[] = [
    {
      nombre: "Qustodio",
      vertical: "control parental",
      fase: "crecimiento",
      arr: 15000000,
      valoración: 75000000,
      múltiplo: 5.0,
      ajusteLatAm: 0.70
    },
    {
      nombre: "Bark Technologies",
      vertical: "seguridad familiar",
      fase: "madura",
      arr: 50000000,
      valoración: 400000000,
      múltiplo: 8.0,
      ajusteLatAm: 0.70
    },
    {
      nombre: "ClassDojo",
      vertical: "EdTech",
      fase: "crecimiento",
      arr: 30000000,
      valoración: 150000000,
      múltiplo: 5.0,
      ajusteLatAm: 0.75
    }
  ];
  
  // Usar múltiplo mediano con ajuste LatAm
  const múltiploMediano = 5.0;
  const descuentoLatAm = config.datosDelMercado.descuentoLatAm.medio; // 0.30
  const múltiploAjustado = múltiploMediano * (1 - descuentoLatAm);
  
  const rangoDeValoración: EstimaciónDeRango = {
    bajo: arrProyectado.bajo * múltiploAjustado,
    medio: arrProyectado.medio * múltiploAjustado,
    alto: arrProyectado.alto * múltiploAjustado
  };
  
  return {
    pares,
    métricasDeByeBut: {
      arrActual: 0,  // pre-ingresos
      arrProyectado,
      tasaDECrecimiento: 0   // N/A para pre-ingresos
    },
    rangoDeValoración
  };
}
```

### 10. Prima de Adquirente Estratégico

```
Valoración_Estratégica = Valoración_Base + Valor_Sinergias

Valor_Sinergias = Σ(Componente_Sinergia_i)

Prima_Estratégica = Valor_Sinergias / Valoración_Base
```

```typescript
function calcularEscenariosDEAdquirentes(
  valoraciónBase: number
): EscenariosDEAdquirentes {
  const escenarios: EscenarioDeAdquirente[] = [
    {
      tipoDeAdquirente: "Plataforma EdTech Grande (ej: Coursera, Udemy)",
      valoraciónBase,
      sinergias: {
        ventasCruzadasDeClientes: 500000,        // Venta a base de usuarios padres existentes
        ahorrosDeintegraciónDETecnología: 300000, // Reducir features de monitoreo duplicadas
        expansiónDelMercado: 800000,             // Acelerar expansión LatAm
        amenazaCompetitiva: 200000,              // Remover competidor potencial
        total: 1800000
      },
      primaEstraégica: 0.30,  // 30%
      valoraciónEstratégica: valoraciónBase * 1.30,
      justificación: "Adquirente EdTech gana features de seguridad familiar instantáneas y presencia LatAm"
    },
    {
      tipoDeAdquirente: "Incumbente de Control Parental (ej: Norton Family, Kaspersky Safe Kids)",
      valoraciónBase,
      sinergias: {
        ventasCruzadasDeClientes: 1000000,      // Base de usuarios grande existente
        ahorrosDeintegraciónDETecnología: 600000, // Reemplazar sistemas de monitoreo legacy con stack moderno
        expansiónDelMercado: 1200000,           // Entrar mercado LatAm
        amenazaCompetitiva: 500000,             // Eliminar competidor emergente
        total: 3300000
      },
      primaEstraégica: 0.55,  // 55%
      valoraciónEstratégica: valoraciónBase * 1.55,
      justificación: "Incumbente gana stack moderno, agentes IA, y posicionamiento fuerte LatAm"
    },
    {
      tipoDeAdquirente: "OEM de Dispositivo (ej: Samsung, Lenovo)",
      valoraciónBase,
      sinergias: {
        ventasCruzadasDeClientes: 2000000,      // Pre-instalar en millones de dispositivos
        ahorrosDeintegraciónDETecnología: 400000, // Integrar con features de OS del dispositivo
        expansiónDelMercado: 600000,            // Valor agregado para paquetes de dispositivos familiares
        amenazaCompetitiva: 300000,             // Diferenciar de Apple Screen Time
        total: 3300000
      },
      primaEstraégica: 0.55,  // 55%
      valoraciónEstratégica: valoraciónBase * 1.55,
      justificación: "OEM agrupa ByeBut como feature de seguridad familiar premium con dispositivos"
    },
    {
      tipoDeAdquirente: "Proveedor Telco (ej: Antel, Movistar)",
      valoraciónBase,
      sinergias: {
        ventasCruzadasDeClientes: 1500000,      // Venta a familias con banda ancha
        ahorrosDeintegraciónDETecnología: 200000, // Apalancar monitoreo de red existente
        expansiónDelMercado: 400000,            // Fortalecer offerings de servicio familiar
        amenazaCompetitiva: 100000,             // Amenaza competitiva menor
        total: 2200000
      },
      primaEstraégica: 0.37,  // 37%
      valoraciónEstratégica: valoraciónBase * 1.37,
      justificación: "Telco agrega seguridad familiar como tier de servicio premium para clientes de internet familiar"
    }
  ];
  
  return { escenarios };
}
```

## Interfaces de Componentes

### Scanner de Workspace

```typescript
interface ScannerDeWorkspace {
  escanear(rutaRaíz: string, exclusiones: string[]): Promise<InfoDelArchivo[]>;
}

class ScannerDelSistemaDeArchivos implements ScannerDeWorkspace {
  async escanear(rutaRaíz: string, exclusiones: string[]): Promise<InfoDelArchivo[]> {
    const archivos: InfoDelArchivo[] = [];
    
    // Recorrido recursivo de directorios
    const recorrer = async (dir: string) => {
      const entradas = await fs.readdir(dir, { withFileTypes: true });
      
      for (const entrada of entradas) {
        const rutaCompleta = path.join(dir, entrada.name);
        const rutaRelativa = path.relative(rutaRaíz, rutaCompleta);
        
        // Verificar exclusiones
        if (exclusiones.some(ex => rutaRelativa.includes(ex))) continue;
        
        if (entrada.isDirectory()) {
          await recorrer(rutaCompleta);
        } else if (entrada.isFile()) {
          const lenguaje = detectarLenguaje(entrada.name);
          if (lenguaje) {
            const sloc = contarSLOC(rutaCompleta, lenguaje);
            const complejidad = await calcularComplejidad(rutaCompleta, lenguaje);
            
            archivos.push({
              ruta: rutaRelativa,
              lenguaje,
              sloc,
              complejidadCiclomática: complejidad,
              atribución: { códigoDeFundador: 0, códigoAsistidoPorIA: 0, códigoDeScaffolding: 0 }
            });
          }
        }
      }
    };
    
    await recorrer(rutaRaíz);
    return archivos;
  }
}
```

### Analizador de Codebase

```typescript
interface AnalizadorDeCodebase {
  analizar(archivos: InfoDelArchivo[]): Promise<ResultadosDelAnálisis>;
}

interface ResultadosDelAnálisis {
  sloc: SLOCPorLenguaje;
  complejidad: MétricasDeComplejidad;
  dependencias: GrafoDeDependencias;
  tecnologías: InventarioDeTecnologías;
}

class AnalizadorEstático implements AnalizadorDeCodebase {
  async analizar(archivos: InfoDelArchivo[]): Promise<ResultadosDelAnálisis> {
    const sloc = this.agregadoSLOC(archivos);
    const complejidad = this.computarMétricasDeComplejidad(archivos);
    const dependencias = await this.extraerDependencias();
    const tecnologías = await this.detectarTecnologías(archivos, dependencias);
    
    return { sloc, complejidad, dependencias, tecnologías };
  }
  
  private agregadoSLOC(archivos: InfoDelArchivo[]): SLOCPorLenguaje {
    const resultado: SLOCPorLenguaje = {
      typeScript: 0,
      javaScript: 0,
      rust: 0,
      python: 0,
      sql: 0,
      configuración: 0,
      total: 0
    };
    
    for (const archivo of archivos) {
      resultado[archivo.lenguaje] += archivo.sloc;
      resultado.total += archivo.sloc;
    }
    
    return resultado;
  }
  
  private computarMétricasDeComplejidad(archivos: InfoDelArchivo[]): MétricasDeComplejidad {
    const complejidades = archivos.map(a => a.complejidadCiclomática);
    const complejidadPromedio = complejidades.reduce((a, b) => a + b, 0) / complejidades.length;
    const complejidadMáxima = Math.max(...complejidades);
    
    const archivosConAltaComplejidad = archivos
      .filter(a => a.complejidadCiclomática > 20 || a.sloc > 500)
      .map(a => a.ruta);
    
    return {
      complejidadPromedio,
      complejidadMáxima,
      archivosConAltaComplejidad
    };
  }
  
  private async extraerDependencias(): Promise<GrafoDeDependencias> {
    // Parsear package.json, Cargo.toml, requirements.txt, migraciones de supabase
    // Implementación omitida por brevedad
    return {
      packageJson: [],
      cargoToml: [],
      requirementsTxt: [],
      migracionesDSupabase: []
    };
  }
  
  private async detectarTecnologías(
    archivos: InfoDelArchivo[],
    deps: GrafoDeDependencias
  ): InventarioDETecnologías {
    // Detección heurística basada en imports, estructura de archivo, dependencias
    // Implementación omitida por brevedad
    return {
      frameworks: ["Next.js 14", "Express", "Axum", "Tokio"],
      librerías: ["React", "Zod", "ioredis", "pg"],
      patrones: ["API Routes", "WebSocket", "RLS"]
    };
  }
}
```

### Calculador de Costos

```typescript
interface CalculadorDECostos {
  calcularCostosDEMódulos(
    módulos: Módulo[],
    config: ConfigDEValoración
  ): Promise<Módulo[]>;
}

class CalculadorDECOCOMO implements CalculadorDECostos {
  async calcularCostosDEMódulos(
    módulos: Módulo[],
    config: ConfigDEValoración
  ): Promise<Módulo[]> {
    for (const módulo of módulos) {
      const sloc = módulo.sloc.total;
      
      // COCOMO II
      const personMesesCOCOMO = calcularCOCOMO(sloc, módulo.nombre, config);
      
      // Function Points
      const fp = this.estimarFunctionPoints(módulo);
      const horasDEFunctionPoints = functionPointsAHoras(fp, config);
      
      // Ajustado por IA
      const personMesesAjustadosPorIA = esfuerzoAjustadoPorIA(
        personMesesCOCOMO.medio,
        módulo.nombre,
        config
      );
      
      módulo.esfuerzo = {
        personMesesCOCOMO,
        functionPoints: fp,
        horasDEFunctionPoints,
        personMesesAjustadosPorIA
      };
      
      // Convertir a costos
      módulo.costo = this.esfuerzAaCosto(personMesesAjustadosPorIA, config);
    }
    
    return módulos;
  }
  
  private estimarFunctionPoints(módulo: Módulo): number {
    // Estimación simplificada de FP basada en características del módulo
    // La implementación real contaría endpoints de API, tablas, pantallas, etc.
    return Math.round(módulo.sloc.total / 50); // heurística tosca
  }
  
  private esfuerzAaCosto(
    esfuerzoMeses: EstimaciónDeRango,
    config: ConfigDEValoración
  ): EstimacionesDeCosto {
    const horasPorMes = config.horasDEPersonMes; // 152
    
    return {
      costoLatAm: {
        bajo: esfuerzoMeses.bajo * horasPorMes * config.tasasDEDesarrollador.latAm.bajo,
        medio: esfuerzoMeses.medio * horasPorMes * config.tasasDEDesarrollador.latAm.medio,
        alto: esfuerzoMeses.alto * horasPorMes * config.tasasDEDesarrollador.latAm.alto
      },
      costoUS: {
        bajo: esfuerzoMeses.bajo * horasPorMes * config.tasasDEDesarrollador.us.bajo,
        medio: esfuerzoMeses.medio * horasPorMes * config.tasasDEDesarrollador.us.medio,
        alto: esfuerzoMeses.alto * horasPorMes * config.tasasDEDesarrollador.us.alto
      },
      costoEU: {
        bajo: esfuerzoMeses.bajo * horasPorMes * config.tasasDEDesarrollador.eu.bajo,
        medio: esfuerzoMeses.medio * horasPorMes * config.tasasDEDesarrollador.eu.medio,
        alto: esfuerzoMeses.alto * horasPorMes * config.tasasDEDesarrollador.eu.alto
      }
    };
  }
}
```

### Motor de Metodologías

```typescript
interface MotorDeMetodologías {
  computarTodasLasMetodologías(
    estimacionesDeCosto: EstimacionesDeCosto,
    deudaTécnica: AnálisisDeDeudaTécnica,
    supuestosDeNegocio: any,
    config: ConfigDEValoración
  ): Promise<ResultadosDEValoración>;
}

interface ResultadosDEValoración {
  rcn: CostoDeReposiciónNuevo;
  rcnld: CostoDeReposiciónNuevoMenosDepreciación;
  dcf: FlujoDeCajaDescontado;
  berkus: ValoraciónDEBerkus;
  scorecard: ValoraciónDeScorecard;
  múltiplosDeS aas: ComparacionesDeMercado;
  escenariosDEAdquirentes: EscenariosDEAdquirentes;
  validación: ReporteDeValidación;
}

class MotorDeMetodologíasIntegral implements MotorDeMetodologías {
  async computarTodasLasMetodologías(
    estimacionesDeCosto: EstimacionesDeCosto,
    deudaTécnica: AnálisisDeDeudaTécnica,
    supuestosDeNegocio: any,
    config: ConfigDEValoración
  ): Promise<ResultadosDEValoración> {
    const rcn = calcularRCN(módulos, costoDeSetupDeInfra);
    const rcnld = calcularRCNLD(rcn, deudaTécnica, config);
    const dcf = calcularDCF(supuestosDeNegocio.dcf);
    const berkus = calcularBerkus();
    const scorecard = calcularScorecard(config);
    const múltiplosDeS aas = calcularMúltiplosDESaas(supuestosDeNegocio.arrProyectado, config);
    const escenariosDEAdquirentes = calcularEscenariosDEAdquirentes(rcnld.rcnld.medio);
    
    const validación = this.validarResultados({
      rcn,
      rcnld,
      dcf,
      berkus,
      scorecard,
      múltiplosDeS aas
    });
    
    return {
      rcn,
      rcnld,
      dcf,
      berkus,
      scorecard,
      múltiplosDeS aas,
      escenariosDEAdquirentes,
      validación
    };
  }
  
  private validarResultados(resultados: Partial<ResultadosDEValoración>): ReporteDeValidación {
    const controles: ControlDeValidación[] = [];
    const banderas: BanderaDeValidación[] = [];
    
    // Control 1: RCNLD <= RCN
    controles.push({
      nombre: "RCNLD <= RCN",
      aprobado: resultados.rcnld.rcnld.medio <= resultados.rcn.costoLatAm.medio,
      actual: resultados.rcnld.rcnld.medio,
      esperado: `<= ${resultados.rcn.costoLatAm.medio}`,
      severidad: "crítica"
    });
    
    // Control 2: Valor terminal razonable (2-10× ingresos Año 5)
    const ingresos_año5 = resultados.dcf.proyecciones[4].ingresos;
    const múltiploDeTV = resultados.dcf.valorTerminal / ingresos_año5;
    controles.push({
      nombre: "Múltiplo de Valor Terminal de DCF",
      aprobado: múltiploDeTV >= 2 && múltiploDeTV <= 10,
      actual: múltiploDeTV,
      esperado: "2-10×",
      severidad: "advertencia"
    });
    
    // Control 3: Métodos VC en rango de mercado
    controles.push({
      nombre: "Berkus en Rango",
      aprobado: resultados.berkus.total >= 1000000 && resultados.berkus.total <= 8000000,
      actual: resultados.berkus.total,
      esperado: "1M-8M USD",
      severidad: "advertencia"
    });
    
    // Determinar estado general
    const fallosAlCríticos = controles.filter(c => !c.aprobado && c.severidad === "crítica");
    const fallosDeAdvertencia = controles.filter(c => !c.aprobado && c.severidad === "advertencia");
    
    let estado: "APROBADO" | "REVISIÓN" | "RECHAZADO";
    if (fallosAlCríticos.length > 0) {
      estado = "RECHAZADO";
    } else if (fallosDeAdvertencia.length > 0) {
      estado = "REVISIÓN";
    } else {
      estado = "APROBADO";
    }
    
    return { estado, controles, banderas };
  }
}
```

### Generador de Reportes

```typescript
interface GeneradorDeReportes {
  generarMarkdown(resultados: ResultadosDEValoración): Promise<string>;
  generarExcel(resultados: ResultadosDEValoración): Promise<Buffer>;
}

class GeneradorDeMarkdownYExcel implements GeneradorDeReportes {
  async generarMarkdown(resultados: ResultadosDEValoración): Promise<string> {
    let md = "# Reporte de Valoración Técnico-Financiera de ByeBut\n\n";
    
    md += "## Resumen Ejecutivo\n\n";
    md += this.generarResumenEjecutivo(resultados);
    
    md += "\n## Métricas de Codebase\n\n";
    md += this.generarSectionDECodebase(resultados);
    
    md += "\n## Metodologías de Valoración\n\n";
    md += this.generarSectionDEMetodologías(resultados);
    
    md += "\n## Supuestos y Fuentes de Datos\n\n";
    md += this.generarSectionDESupuestos(resultados);
    
    md += "\n## Reporte de Validación\n\n";
    md += this.generarSectionDEValidación(resultados.validación);
    
    return md;
  }
  
  async generarExcel(resultados: ResultadosDEValoración): Promise<Buffer> {
    // Usar librería como exceljs para crear libro de trabajo
    // Implementación omitida por brevedad
    return Buffer.from([]);
  }
  
  private generarResumenEjecutivo(resultados: ResultadosDEValoración): string {
    const valuaciones = [
      resultados.rcnld.rcnld.medio,
      resultados.dcf.vpn,
      resultados.berkus.total,
      resultados.scorecard.valoraciónAjustada
    ];
    
    const bajo = Math.min(...valuaciones);
    const alto = Math.max(...valuaciones);
    const medio = valuaciones.reduce((a, b) => a + b, 0) / valuaciones.length;
    
    return `
**Rango de Valoración:** USD ${bajo.toLocaleString()} - ${alto.toLocaleString()}  
**Estimación de Punto Medio:** USD ${medio.toLocaleString()}

**Resumen de Metodología:**
- RCNLD (Costo de Reposición): USD ${resultados.rcnld.rcnld.medio.toLocaleString()}
- DCF (Valor Neto Presente): USD ${resultados.dcf.vpn.toLocaleString()}
- Método de Berkus: USD ${resultados.berkus.total.toLocaleString()}
- Método de Scorecard: USD ${resultados.scorecard.valoraciónAjustada.toLocaleString()}

**Estado de Validación:** ${resultados.validación.estado}
`;
  }
  
  private generarSectionDECodebase(resultados: ResultadosDEValoración): string {
    // Dar formato a tablas de SLOC, métricas de complejidad, etc.
    return "Detalles de implementación omitidos por brevedad";
  }
  
  private generarSectionDEMetodologías(resultados: ResultadosDEValoración): string {
    // Tablas detalladas para cada metodología
    return "Detalles de implementación omitidos por brevedad";
  }
  
  private generarSectionDESupuestos(resultados: ResultadosDEValoración): string {
    // Listar todos los supuestos con fuentes y niveles de confianza
    return "Detalles de implementación omitidos por brevedad";
  }
  
  private generarSectionDEValidación(validación: ReporteDeValidación): string {
    let section = `**Estado General:** ${validación.estado}\n\n`;
    
    section += "### Controles de Validación\n\n";
    for (const control of validación.controles) {
      const icono = control.aprobado ? "✅" : "❌";
      section += `${icono} **${control.nombre}**: ${control.aprobado ? "APROBADO" : "RECHAZADO"}\n`;
      section += `  - Actual: ${control.actual}\n`;
      section += `  - Esperado: ${control.esperado}\n`;
      section += `  - Severidad: ${control.severidad}\n\n`;
    }
    
    if (validación.banderas.length > 0) {
      section += "### Banderas y Recomendaciones\n\n";
      for (const bandera of validación.banderas) {
        section += `- **${bandera.metodología}**: ${bandera.problema}\n`;
        section += `  Recomendación: ${bandera.recomendación}\n\n`;
      }
    }
    
    return section;
  }
}
```

## Manejo de Errores

El sistema implementa manejo integral de errores en cada etapa:

1. **Errores del Sistema de Archivos**: Manejo elegante de permiso denegado, archivo no encontrado, errores de recorrido de ruta
2. **Errores de Parseo**: Parseo robusto con respaldo para manifiestos malformados
3. **Errores de Cálculo**: Verificaciones de división por cero, detección de NaN, manejo de infinito
4. **Errores de Validación**: Mensajes de error claros cuando fallan controles de validación
5. **Errores de Configuración**: Validación de esquema para YAML config con mensajes de error útiles

```typescript
class ErrorDeValoración extends Error {
  constructor(
    public etapa: string,
    public código: string,
    message: string
  ) {
    super(`[${etapa}] ${código}: ${message}`);
    this.name = "ErrorDeValoración";
  }
}

// Ejemplo de uso
try {
  const sloc = contarSLOC(archivo, lenguaje);
} catch (error) {
  throw new ErrorDeValoración(
    "AnalizadorDeCodebase",
    "CONTEO_SLOC_FALLIDO",
    `Falló conteo de SLOC para ${archivo}: ${error.message}`
  );
}
```

## Estrategia de Testing

### Tests Unitarios
- Conteo de SLOC con varios estilos de comentarios y casos límite
- Verificación de fórmula COCOMO con entradas conocidas
- Precisión de cálculo de Function Points
- Computación de costo de deuda técnica
- Fórmulas de descuento de DCF y valores terminales
- Aplicación de reglas de validación

### Tests de Integración
- Pipeline end-to-end desde escaneo de workspace hasta generación de reporte
- Múltiples estructuras de workspace (monorepo, multi-módulo)
- Comportamiento de sobrescritura de configuración
- Validación de formato de reporte (estructura markdown, pestañas Excel)

### Tests Basados en Propiedades (ver sección Propiedades de Corrección)

## Consideraciones de Desempeño

- **Procesamiento Paralelo de Archivos**: Usar worker threads para analizar archivos concurrentemente
- **Análisis Incremental**: Cachear resultados de análisis, solo re-analizar archivos modificados
- **Streaming de Archivos Grandes**: Procesar archivos grandes en chunks en lugar de cargar completamente en memoria
- **Resolución de Dependencias Lazy**: Solo parsear manifiestos de paquetes cuando sea necesario para análisis de dependencias
- **Optimización de Generación de Reportes**: Hacer streaming de salida markdown, usar librería Excel eficiente

Desempeño esperado en codebase de ByeBut (~60K SLOC):
- Escaneo de workspace: <5 segundos
- Análisis completo: <30 segundos
- Computación de valoración: <5 segundos
- Generación de reporte: <10 segundos
- **End-to-end total: <60 segundos**

## Esquema de Configuración

```yaml
# valuation_config.yaml

tasas_desarrollador:
  latAm:
    bajo: 45
    medio: 57.5
    alto: 70
  us:
    bajo: 120
    medio: 150
    alto: 180
  eu:
    bajo: 110
    medio: 137.5
    alto: 165

factores_aceleración_ia:
  ui:
    bajo: 3.0
    medio: 4.5
    alto: 6.0
  backend:
    bajo: 2.0
    medio: 3.0
    alto: 4.0
  sistemas:
    bajo: 1.2
    medio: 1.6
    alto: 2.0
  base_datos:
    bajo: 2.0
    medio: 2.5
    alto: 3.0

parámetros_cocomo:
  a: 2.94
  b: 1.05

tasas_function_point:
  horas_por_fp:
    bajo: 6
    medio: 9
    alto: 12

tasas_deuda_técnica:
  días_por_kloc:
    bajo: 1.6
    medio: 1.85
    alto: 2.1

rango_wacc:
  latAm:
    bajo: 0.35
    medio: 0.45
    alto: 0.55
  us:
    bajo: 0.15
    medio: 0.20
    alto: 0.25
  eu:
    bajo: 0.12
    medio: 0.17
    alto: 0.22

tasas_obsolescencia:
  bajo: 0.10
  medio: 0.20
  alto: 0.30

horas_person_mes: 152

datos_mercado:
  línea_latam_seed:
    bajo: 2000000
    medio: 3500000
    alto: 5000000
  múltiplos_saas:
    bajo: 0.5
    medio: 5.0
    alto: 15.0
  descuento_latam:
    bajo: 0.20
    medio: 0.30
    alto: 0.40
```

## Lenguaje de Implementación

El sistema de valoración será implementado en **TypeScript** por las siguientes razones:

1. **Type Safety**: Tipado fuerte previene errores de cálculo y asegura consistencia de datos
2. **Alineación con ByeBut**: Coincide con el lenguaje principal de la codebase siendo analizada
3. **Herramientas Excelentes**: VSCode, ESLint, Prettier proporcionan experiencia de desarrollo superior
4. **Librerías**: Ecosistema rico para operaciones del sistema de archivos (fs-extra), generación Excel (exceljs), parseo YAML (js-yaml)
5. **Desempeño**: Node.js proporciona desempeño adecuado para operaciones del sistema de archivos y cálculos numéricos
6. **Deploy**: Fácil de empaquetar como herramienta CLI o servicio web

Alternativa considerada: **Python** (librerías de análisis de datos fuertes), pero TypeScript elegida para mejor integración con toolchain de ByeBut.

## Ejemplos de Pseudocódigo Estructurado

### Pipeline Principal de Valoración

```
FUNCIÓN ejecutarValoración(rutaDelWorkspace, rutaDeConfig)
  config ← cargarConfig(rutaDeConfig)
  
  PASO 1: Escanear workspace
  archivos ← ScannerDeWorkspace.escanear(rutaDelWorkspace, EXCLUSIONES)
  
  PASO 2: Analizar codebase
  análisis ← AnalizadorDeCodebase.analizar(archivos)
  
  PASO 3: Clasificar atribución
  atribución ← ClasificadorDeAtribución.clasificar(archivos, metadatosDeGit, config.sobrescrituras)
  
  PASO 4: Calcular costos
  módulos ← agruparArchivosPorMódulo(archivos, análisis, atribución)
  estimacionesDeCosto ← CalculadorDECostos.calcularCostosDEMódulos(módulos, config)
  deudaTécnica ← CalculadorDECostos.cuantificarDeudaTécnica(análisis, config)
  costosDeInfra ← CalculadorDECostos.estimarCostosDeInfra(config)
  
  PASO 5: Aplicar metodologías de valoración
  valuaciones ← MotorDeMetodologías.computarTodasLasMetodologías(
    estimacionesDeCosto,
    deudaTécnica,
    supuestosDeNegocio,
    config
  )
  
  PASO 6: Generar reportes
  reporteMarkdown ← GeneradorDeReportes.generarMarkdown(valuaciones)
  libroExcel ← GeneradorDeReportes.generarExcel(valuaciones)
  
  SALIDA reporteMarkdown, libroExcel, valuaciones.validación
FIN FUNCIÓN
```

## Propiedades de Corrección

*Una propiedad es una característica o comportamiento que debe ser verdad en todas las ejecuciones válidas de un sistema—esencialmente, una declaración formal de qué debe hacer el sistema. Las propiedades sirven como puente entre especificaciones legibles por humanos y garantías de corrección verificables por máquinas.*

### Reflexión de Propiedades

Después de analizar todos los criterios de aceptación, se identificaron y consolidaron varias redundancias:

**Redundancias Eliminadas:**
- Múltiples propiedades "suma equals total" (5.3, 5.5, 10.2) consolidadas en Propiedad 11
- Múltiples propiedades "validación de rango" (3.7, 11.7, 12.3, 12.4) consolidadas en Propiedad 14
- Múltiples propiedades "todos los items aparecen en reporte" (2.5, 6.4, 7.6, 9.5, 10.4, 11.1, 11.2) consolidadas en Propiedad 24
- Múltiples propiedades de "aplicación de fórmula" (3.2, 3.3, 3.5, 3.6, 4.3, 4.4, 6.2, 7.2, 7.5, 8.2, 8.3, 10.3) consolidadas en Propiedad 5

**Propiedades Consolidadas:**
- Corrección de cálculos (fórmulas) → Propiedad 5
- Invariantes de sumatoria → Propiedad 11
- Invariantes de ordenamiento de rango → Propiedad 14
- Completitud de reporte → Propiedad 24

Esta reflexión redujo el conteo de propiedades de 85+ criterios individuales a 26 propiedades comprensivas y no-redundantes.

### Propiedad 1: Exclusión de Directorio

*Para cualquier* estructura de workspace y patrones de exclusión, los archivos escaneados nunca deben incluir rutas que contengan ningún nombre de directorio excluido (node_modules, .git, dist, build, vendor).

**Valida: Requisitos 1.1**

### Propiedad 2: Clasificación de Lenguaje SLOC

*Para cualquier* archivo con extensión conocida, el contador de SLOC debe clasificarlo exactamente a una categoría de lenguaje.

**Valida: Requisitos 1.2**

### Propiedad 3: Preservación de Round-Trip JSON

*Para cualquier* estructura de resultado de análisis, serializarla a JSON y luego deserializarla debe producir una estructura equivalente con todos los datos preservados.

**Valida: Requisitos 1.8**

### Propiedad 4: Suma de Porcentaje de Atribución

*Para cualquier* clasificación de atribución de archivo, la suma de códigoDeFundador + códigoAsistidoPorIA + códigoDeScaffolding porcentajes debe equal 100.

**Valida: Requisitos 2.1**

### Propiedad 5: Corrección de Aplicación de Fórmula

*Para cualquier* valor de entrada a fórmulas matemáticas (COCOMO, conversión FP, deuda técnica, RCN, descuento, primas), la salida debe coincidir exactamente con la especificación de fórmula.

Esta propiedad cubre:
- COCOMO: PM = A × (SLOC/1000)^B × EAF (Req 3.2)
- Ajuste de IA: PM ajustado = PM base / factor IA (Req 3.3)
- FP a horas: horas = FP × tasa (Req 3.5)
- Costo = esfuerzo × tasa (Req 3.6)
- Deuda técnica: días = KLOC × tasa (Req 4.3)
- Costo deuda técnica: costo = días × tasa (Req 4.4)
- Prima de IP: valor nuevo = RCN × (1 + prima) (Req 6.2)
- Valoración ARR: valor = ARR × múltiplo (Req 7.2)
- Descuento: ajustado = valor × (1 - descuento) (Req 7.5)
- FCL: FCL = ingresos - COGS - opex - capex (Req 8.2)
- Factor descuento: FD = 1 / (1 + WACC)^año (Req 8.3)
- Prima estratégica: valor estratégico = base × (1 + prima) (Req 10.3)

**Valida: Requisitos 3.2, 3.3, 3.5, 3.6, 4.3, 4.4, 6.2, 7.2, 7.5, 8.2, 8.3, 10.3**

### Propiedad 6: Precedencia de Sobrescritura de Configuración

*Para cualquier* estimación heurística y sobrescritura manual proporcionadas en configuración, el valor de sobrescritura debe siempre ser usado en el resultado final.

**Valida: Requisitos 2.3**

### Propiedad 7: Conteos No-Negativos

*Para cualquier* resultado de análisis, todos los valores de conteo (SLOC, complejidad, dependencias, problemas, FP) deben ser enteros no-negativos.

**Valida: Requisitos 1.2, 1.5, 4.2, 3.4**

### Propiedad 8: Clasificación de Umbral de Complejidad

*Para cualquier* archivo con SLOC medida y complejidad ciclomática, debe clasificarse como alta-complejidad si y solo si SLOC > 500 O complejidad > 20.

**Valida: Requisitos 1.6**

### Propiedad 9: Escala Monótona de Costos

*Para cualquier* costo de infraestructura base y factores de escala (10×, 100×, 1000×), los costos proyectados deben aumentar monótonamente con factor de escala.

**Valida: Requisitos 5.4**

### Propiedad 10: Precisión de Detección de Tecnología

*Para cualquier* tecnología detectada en el inventario, debe existir al menos un archivo o dependencia que proporcione evidencia para esa tecnología.

**Valida: Requisitos 1.7**

### Propiedad 11: Invariantes de Sumatoria

*Para cualquier* conjunto de valores de componente, cuando se agregan en un total, el total debe igual la suma exacta de todos los componentes.

Esta propiedad cubre:
- Costos de ambiente suman a total (Req 5.3)
- Componentes de capital suman a total (Req 5.5)
- Componentes de sinergia suman a total (Req 10.2)

**Valida: Requisitos 5.3, 5.5, 10.2**

### Propiedad 12: Ordenamiento de Depreciación RCNLD

*Para cualquier* valor RCN, costo de deuda técnica, y tasa de obsolescencia, el RCNLD computado debe ser siempre menor o igual a RCN.

**Valida: Requisitos 4.6, 12.2**

### Propiedad 13: Proyección de Cinco Años de DCF

*Para cualquier* suposición DCF, el array de proyecciones debe contener exactamente 5 objetos de proyección anual.

**Valida: Requisitos 8.1**

### Propiedad 14: Invariantes de Ordenamiento de Rango

*Para cualquier* estimación de rango con valores bajo/medio/alto, el ordenamiento bajo ≤ medio ≤ alto debe siempre mantenerse.

Esta propiedad cubre:
- Estimaciones de esfuerzo de módulo (Req 3.7)
- Rangos de resumen de valoración (Req 11.7)
- Razonabilidad de valor terminal (Req 12.3)
- Rangos de método VC (Req 12.4)

**Valida: Requisitos 3.7, 11.7, 12.3, 12.4**

### Propiedad 15: Restricciones del Método Berkus

*Para cualquier* valoración Berkus, cada score de factor debe estar en rango [0, 500000] y el total debe ser ≤ 2500000.

**Valida: Requisitos 9.1**

### Propiedad 16: Suma de Pesos de Scorecard

*Para cualquier* valoración Scorecard, la suma de todos los pesos de factor debe equal exactamente 1.0 (100%).

**Valida: Requisitos 9.2**

### Propiedad 17: Completitud del Análisis de Sensibilidad

*Para cualquier* análisis de sensibilidad de DCF con rangos de parámetro para WACC, crecimiento, y múltiplo terminal, la matriz de sensibilidad debe contener valores para todas las combinaciones de parámetro.

**Valida: Requisitos 8.5**

### Propiedad 18: Clasificación de Estado de Validación

*Para cualquier* conjunto de resultados de control de validación, exactamente un estado de validación (APROBADO, REVISIÓN, RECHAZADO) debe ser asignado basado en la severidad de controles fallidos.

**Valida: Requisitos 12.7**

### Propiedad 19: Tolerancia de Control de Consistencia

*Para cualquier* par de estimaciones RCN de metodologías diferentes (COCOMO vs Function Points), si su diferencia excede 30%, un bandera de validación debe ser levantada.

**Valida: Requisitos 12.1**

### Propiedad 20: Detección de Outlier

*Para cualquier* conjunto de valuaciones de metodología, si una valoración difiere de la mediana por más de 3×, debe ser flagged como outlier.

**Valida: Requisitos 12.5**

### Propiedad 21: Reactividad de Configuración

*Para cualquier* cambio de parámetro de configuración, todos los cálculos que dependan de ese parámetro deben reflejar el nuevo valor en ejecuciones subsecuentes.

**Valida: Requisitos 13.2**

### Propiedad 22: Completitud de Pista de Auditoría

*Para cualquier* estimación en la valoración, su fuente (basada en suposición o datos actuales) debe ser registrada en la pista de auditoría.

**Valida: Requisitos 14.3**

### Propiedad 23: Sustitución de Sobrescritura

*Para cualquier* estimación con sobrescritura de datos actuales disponible, el resultado final debe usar los datos actuales, no la estimación.

**Valida: Requisitos 14.1, 14.2**

### Propiedad 24: Completitud de Sección de Reporte

*Para cualquier* conjunto de resultados de valoración, todas las secciones requeridas y items de datos deben aparecer en los reportes generados.

Esta propiedad cubre:
- Tabla de resumen de atribución incluye todos los lenguajes (Req 2.5)
- Sección de assets de IP lista todos los assets (Req 6.4)
- Tabla de comparables incluye todos los pares (Req 7.6)
- Reportes de Berkus/Scorecard incluyen todos los factores (Req 9.5)
- Escenarios estratégicos incluyen todos los perfiles de adquirente (Req 10.4)
- Reporte markdown tiene todas las secciones requeridas (Req 11.1)
- Libro Excel tiene todas las pestañas requeridas (Req 11.2)

**Valida: Requisitos 2.5, 6.4, 7.6, 9.5, 10.4, 11.1, 11.2**

### Propiedad 25: Consistencia de Conversión de Divisa

*Para cualquier* valor monetario, cálculo de costo, y divisa base seleccionada, todos los valores de salida deben ser expresados en la divisa seleccionada usando tasas de cambio consistentes.

**Valida: Requisitos 15.1**

### Propiedad 26: Aplicación de Tasa Regional

*Para cualquier* región (LatAm, US, EU) y cálculo de costo, la tasa de desarrollador aplicada debe caer dentro del rango configurado para esa región.

**Valida: Requisitos 15.2**
