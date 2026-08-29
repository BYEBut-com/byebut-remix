/**
 * Tipos para la generación de reportes
 */
export interface Sección {
    título: string;
    contenido: string;
    subsecciones?: Sección[];
    tablas?: TablaDeReporte[];
    visualizaciones?: Visualización[];
}
export interface TablaDeReporte {
    encabezados: string[];
    filas: (string | number)[][];
    título?: string;
    notas?: string;
}
export interface Visualización {
    tipo: 'gráfico-pastel' | 'gráfico-barras' | 'gráfico-línea' | 'matriz-sensibilidad' | 'heatmap';
    título: string;
    datos: unknown;
    archivo?: string;
}
export interface ReporteMarkdown {
    título: string;
    fechaGeneración: Date;
    versión: string;
    resumenEjecutivo: Sección;
    secciones: Sección[];
    supuestos: Supuesto[];
    conclusiones: string;
    advertencias: string[];
    contenidoMarkdown: string;
}
export interface Supuesto {
    parámetro: string;
    valorActual: unknown;
    fuente: 'configuración' | 'benchmark' | 'estimación' | 'real';
    nivelDeConfianza: 'alto' | 'medio' | 'bajo';
    descripción: string;
    referencia?: string;
}
export interface WorkbookExcel {
    solapas: Solapa[];
    metadatos: {
        título: string;
        autor: string;
        fechaCreación: Date;
        versión: string;
    };
}
export interface Solapa {
    nombre: string;
    datos: (string | number | boolean | null)[][];
    encabezados: string[];
    anchoDeColumnas?: number[];
    formatoDeTabla?: {
        encabezadoColor?: string;
        filaAlternada?: boolean;
    };
    gráficos?: GráficoDESolapa[];
}
export interface GráficoDESolapa {
    tipo: 'barras' | 'línea' | 'pastel' | 'dispersión';
    título: string;
    datosDelRango: {
        inicio: string;
        fin: string;
    };
    posición: {
        fila: number;
        columna: number;
    };
}
export interface EstructuraDeReporte {
    título: string;
    subtítulo?: string;
    fecha: Date;
    versión: string;
    secciones: SecciónDeReporte[];
    metadatos: MetadatosDeReporte;
    validación: EstadoDeValidación;
}
export interface SecciónDeReporte {
    id: string;
    título: string;
    contenido: string;
    subsecciones?: SecciónDeReporte[];
    orden: number;
    visibilidad: 'pública' | 'confidencial';
}
export interface MetadatosDeReporte {
    autor: string;
    organización: string;
    contacto: string;
    disclaimer: string;
    clasificación: 'público' | 'confidencial' | 'restringido';
}
export interface EstadoDeValidación {
    estado: 'APROBADO' | 'REVISIÓN_PENDIENTE' | 'RECHAZADO';
    hallazgos: string[];
    revisadoPor?: string;
    fechaDeRevisión?: Date;
}
export interface RegistroDeSupuestos {
    supuestos: Supuesto[];
    fuentesDeBenchmark: FuenteDeReference[];
    brechasDeDatos: BrechaDeDatos[];
}
export interface FuenteDeReference {
    nombre: string;
    url?: string;
    año: number;
    descripción: string;
}
export interface BrechaDeDatos {
    métrica: string;
    descripción: string;
    impactoEnValoración: 'alto' | 'medio' | 'bajo';
    recomendación: string;
}
export interface RegistroDeValidación {
    controles: ControlDeValidación[];
    banderas: BanderaDeValidación[];
    estadoGeneral: 'APROBADO' | 'REVISIÓN' | 'RECHAZADO';
}
export interface ControlDeValidación {
    nombre: string;
    descripción: string;
    aprobado: boolean;
    valorActual: number | string;
    valorEsperado: string;
    desviación?: number | string;
    severidad: 'crítica' | 'advertencia' | 'info';
}
export interface BanderaDeValidación {
    tipo: 'metodología_outlier' | 'supuesto_incierto' | 'dato_faltante';
    descripción: string;
    recomendación: string;
    metodologíaAfectada?: string;
    impactoEnValoración: 'alto' | 'medio' | 'bajo';
}
