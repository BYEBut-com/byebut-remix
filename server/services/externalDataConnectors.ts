/**
 * External Data Connectors — Integración con APIs públicas globales
 *
 * Fuentes públicas que NO requieren API key (open data):
 * - Gobierno Uruguay: https://www.gub.uy (open data)
 * - Gobierno Argentina: https://datos.gob.ar
 * - Gobierno Brasil: https://dados.gov.br
 * - Gobierno Chile: https://datos.gob.cl
 * - Gobierno Colombia: https://www.datos.gov.co
 * - Gobierno México: https://datos.gob.mx
 * - Gobierno España: https://datos.gob.es
 * - Gobierno USA: https://data.gov
 * - OpenStreetMap: datos geográficos globales
 * - World Bank: indicadores económicos globales
 * - UN Comtrade: datos de comercio internacional
 *
 * Fuentes que requieren API key (TODO credenciales):
 * - Google Maps, Stripe, Salesforce, etc.
 */

import axios from 'axios';

interface DataSource {
  id: string;
  name: string;
  country: string;
  baseUrl: string;
  requiresAuth: boolean;
  description: string;
  endpoints: string[];
}

interface ConnectorResult {
  source: string;
  success: boolean;
  data: unknown;
  error?: string;
  timestamp: string;
}

// Fuentes públicas open data (sin API key)
const PUBLIC_DATA_SOURCES: DataSource[] = [
  // Uruguay
  {
    id: 'uy-gub-uy',
    name: 'Gobierno Uruguay Open Data',
    country: 'UY',
    baseUrl: 'https://catalogodatos.gub.uy',
    requiresAuth: false,
    description: 'Datos abiertos del gobierno uruguayo',
    endpoints: ['/dataset', '/organization'],
  },
  // Argentina
  {
    id: 'ar-datos-gob-ar',
    name: 'Datos Argentina',
    country: 'AR',
    baseUrl: 'https://datos.gob.ar',
    requiresAuth: false,
    description: 'Portal de datos abiertos del gobierno argentino',
    endpoints: ['/dataset', '/organization'],
  },
  // Brasil
  {
    id: 'br-dados-gov-br',
    name: 'Dados.gov.br',
    country: 'BR',
    baseUrl: 'https://dados.gov.br',
    requiresAuth: false,
    description: 'Portal de datos abiertos del gobierno brasileño',
    endpoints: ['/dataset', '/organization'],
  },
  // Chile
  {
    id: 'cl-datos-gob-cl',
    name: 'Datos Chile',
    country: 'CL',
    baseUrl: 'https://datos.gob.cl',
    requiresAuth: false,
    description: 'Portal de datos abiertos del gobierno chileno',
    endpoints: ['/dataset', '/organization'],
  },
  // Colombia
  {
    id: 'co-datos-gov-co',
    name: 'Datos Colombia',
    country: 'CO',
    baseUrl: 'https://www.datos.gov.co',
    requiresAuth: false,
    description: 'Portal de datos abiertos del gobierno colombiano',
    endpoints: ['/dataset', '/organization'],
  },
  // México
  {
    id: 'mx-datos-gob-mx',
    name: 'Datos México',
    country: 'MX',
    baseUrl: 'https://datos.gob.mx',
    requiresAuth: false,
    description: 'Portal de datos abiertos del gobierno mexicano',
    endpoints: ['/dataset', '/organization'],
  },
  // España
  {
    id: 'es-datos-gob-es',
    name: 'Datos España',
    country: 'ES',
    baseUrl: 'https://datos.gob.es',
    requiresAuth: false,
    description: 'Portal de datos abiertos del gobierno español',
    endpoints: ['/dataset', '/organization'],
  },
  // USA
  {
    id: 'us-data-gov',
    name: 'Data.gov USA',
    country: 'US',
    baseUrl: 'https://data.gov',
    requiresAuth: false,
    description: 'Portal de datos abiertos del gobierno estadounidense',
    endpoints: ['/dataset', '/organization'],
  },
  // Global
  {
    id: 'global-osm',
    name: 'OpenStreetMap',
    country: 'GLOBAL',
    baseUrl: 'https://api.openstreetmap.org',
    requiresAuth: false,
    description: 'Datos geográficos globales',
    endpoints: ['/api/0.6/nominat'],
  },
  {
    id: 'global-worldbank',
    name: 'World Bank Open Data',
    country: 'GLOBAL',
    baseUrl: 'https://api.worldbank.org',
    requiresAuth: false,
    description: 'Indicadores económicos globales del Banco Mundial',
    endpoints: ['/v2/country', '/v2/indicator'],
  },
  {
    id: 'global-un-comtrade',
    name: 'UN Comtrade',
    country: 'GLOBAL',
    baseUrl: 'https://comtradeplus.un.org',
    requiresAuth: false,
    description: 'Datos de comercio internacional de la ONU',
    endpoints: ['/v1/get'],
  },
];

class ExternalDataConnectors {
  /**
   * Lista todas las fuentes de datos disponibles
   */
  listSources(): DataSource[] {
    return PUBLIC_DATA_SOURCES;
  }

  /**
   * Obtiene datos de una fuente específica
   */
  async fetchFromSource(
    sourceId: string,
    endpoint: string,
    params?: Record<string, unknown>
  ): Promise<ConnectorResult> {
    const source = PUBLIC_DATA_SOURCES.find((s) => s.id === sourceId);
    if (!source) {
      return {
        source: sourceId,
        success: false,
        data: null,
        error: `Source '${sourceId}' not found`,
        timestamp: new Date().toISOString(),
      };
    }

    try {
      const url = `${source.baseUrl}${endpoint}`;
      const response = await axios.get(url, {
        params,
        timeout: 30000,
        headers: {
          'User-Agent': 'ByeBut-DataConnectors/1.0',
        },
      });

      return {
        source: sourceId,
        success: true,
        data: response.data,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        source: sourceId,
        success: false,
        data: null,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Busca datasets por país y vertical
   */
  async searchDatasets(
    country: string,
    vertical: string,
    keywords?: string[]
  ): Promise<ConnectorResult[]> {
    const results: ConnectorResult[] = [];

    // Buscar en la fuente del país
    const countrySource = PUBLIC_DATA_SOURCES.find((s) => s.country === country);
    if (countrySource) {
      const result = await this.fetchFromSource(countrySource.id, '/dataset', {
        q: keywords?.join(' ') || vertical,
      });
      results.push(result);
    }

    // Buscar en fuentes globales
    const globalSources = PUBLIC_DATA_SOURCES.filter((s) => s.country === 'GLOBAL');
    for (const source of globalSources) {
      const result = await this.fetchFromSource(source.id, '/dataset', {
        q: keywords?.join(' ') || vertical,
      });
      results.push(result);
    }

    return results;
  }

  /**
   * Obtiene indicadores económicos del World Bank por país
   */
  async getEconomicIndicators(countryCode: string): Promise<ConnectorResult> {
    return this.fetchFromSource('global-worldbank', '/v2/country', {
      format: 'json',
      per_page: 50,
    });
  }

  /**
   * Obtiene datos de comercio UN Comtrade
   */
  async getTradeData(
    reporterCode: string,
    partnerCode?: string,
    year?: number
  ): Promise<ConnectorResult> {
    return this.fetchFromSource('global-un-comtrade', '/v1/get', {
      reporterCode,
      partnerCode,
      year,
      format: 'json',
    });
  }

  /**
   * Geocodificación con OpenStreetMap
   */
  async geocode(query: string): Promise<ConnectorResult> {
    return this.fetchFromSource('global-osm', '/api/0.6/nominat', {
      q: query,
      format: 'json',
      addressdetails: 1,
    });
  }
}

export default new ExternalDataConnectors();
