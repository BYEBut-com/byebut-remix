/**
 * ByeBut Backend - Universal Smart TV / BEDS Device Ecosystem Service
 *
 * Engine supporting Samsung Tizen, LG webOS, Android TV, Fire TV, Apple TV, and Roku.
 * Integrates:
 *  - QR / pairing-code flow (smart_tv_pairing_sessions -> devices_unified device_type='tv')
 *  - Screen Time & Telemetry Ingestion with emission-factor provenance + dedup
 *    (bridge to PoD / Carbon Credits, docs/CARBON_DOMAIN.md)
 *  - SSDP / UPnP Local Network TV Discovery
 *  - Samsung SmartThings & LG ThinQ Cloud Adapters (metadata.tv.cloud_*)
 *  - Remote Lockdown, Ambient Switch, and Curfew Enforcement
 *
 * Schema reality (verified 2026-11-24):
 *  - public.smart_tv_devices is a VIEW over devices_unified (device_type='tv').
 *    devices_unified.owner_id is NOT NULL -> pre-pairing state lives in
 *    smart_tv_pairing_sessions; the devices_unified row is created at /pair.
 *  - TV-specific fields (brand, os_type, commercial_config, daily_limit,
 *    bedtime, cloud adapter) live in devices_unified.metadata->'tv'.
 *  - smart_tv_sessions has dedup_key + emission factor provenance columns.
 *  - smart_tv_commands has command/payload/delivered_at/result columns.
 */

import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { getEmissionFactor } from './emissionFactors.js';
import {
  TV_SCREEN_PRICING,
  type TvScreenIndustry,
  type TvScreenBillingModel,
} from '../config/pricingMultiModel.js';
import dgram from 'dgram';
import { randomInt, randomUUID } from 'crypto';

export type SmartTvBrand =
  | 'Samsung'
  | 'LG'
  | 'Sony'
  | 'AndroidTV'
  | 'FireTV'
  | 'AppleTV'
  | 'Roku'
  | 'Generic';
export type SmartTvOS = 'Tizen' | 'webOS' | 'AndroidTV' | 'FireOS' | 'tvOS' | 'RokuOS' | 'WebPWA';
export type SmartTvStatus =
  | 'online'
  | 'offline'
  | 'locked'
  | 'ambient'
  | 'curfew'
  | 'eco_dimmed'
  | 'suspended';
export type CommercialEnvironment =
  | 'residential'
  | 'casino'
  | 'hotel'
  | 'digital_signage'
  | 'corporate_trading'
  | 'self_pos';

export interface CommercialEcoConfig {
  environment: CommercialEnvironment;
  idleDimmingThresholdSeconds: number; // e.g. 180s
  dimmingBrightnessPercent: number; // e.g. 50%
  nightStandbyEnabled: boolean;
  energyTariffKWhUSD: number; // e.g. $0.18 / kWh
  screenWattageMax: number; // 160W
  screenWattageDimmed: number; // 55W
  billingModel: 'saas_per_screen' | 'gain_share_30_percent' | 'oem_license';
  pricePerScreenMonthlyUSD: number; // $3.50 / screen / month
}

/** Bloque TV-específico persistido en devices_unified.metadata->'tv'. */
export interface TvMetadata {
  brand?: SmartTvBrand;
  os_type?: SmartTvOS;
  model?: string;
  ip_address?: string | null;
  mac_address?: string | null;
  daily_limit_minutes?: number;
  bedtime_start?: string;
  bedtime_end?: string;
  status_detail?: 'ambient' | 'eco_dimmed' | 'curfew' | 'active';
  commercial_config?: CommercialEcoConfig;
  cloud_adapter_type?: string;
  cloud_device_id?: string;
  cloud_access_token?: string;
}

export interface SmartTvDevice {
  id: string;
  deviceId?: string;
  userId: string;
  organizationId?: string;
  deviceName: string;
  brand: SmartTvBrand;
  model?: string;
  osType: SmartTvOS;
  ipAddress?: string;
  macAddress?: string;
  pairingCode?: string;
  isPaired: boolean;
  status: SmartTvStatus;
  dailyLimitMinutes: number;
  bedtimeStart: string;
  bedtimeEnd: string;
  cloudAdapterType?: string;
  cloudDeviceId?: string;
  lastHeartbeat: string;
  commercialConfig?: CommercialEcoConfig;
}

export interface SmartTvSessionReport {
  smartTvId: string;
  durationMinutes: number;
  appName?: string;
  mode: 'active' | 'ambient' | 'locked' | 'eco_dimmed';
  /** Idempotency key por evento (retry-safe, patrón carbon dedup). */
  dedupKey?: string;
  /** Watts nominales del panel si el agente los reporta (medido > estimado). */
  wattsBaseline?: number;
  wattsActual?: number;
  /** Región de red para emission_factors; default 'global'. */
  region?: string;
}

/** Estados que se mapean a devices_unified.status (CHECK constraint). */
const COARSE_STATUS: Record<string, 'online' | 'offline' | 'locked' | 'suspended'> = {
  active: 'online',
  ambient: 'online',
  eco_dimmed: 'online',
  online: 'online',
  locked: 'locked',
  curfew: 'locked',
  offline: 'offline',
  suspended: 'suspended',
};

export class SmartTvService {
  /**
   * Step 1: TV app boots up and requests a pairing code.
   * Pre-pairing state lives in smart_tv_pairing_sessions (no owner yet —
   * devices_unified.owner_id is NOT NULL so the device row is only created
   * when a parent claims the code via /pair).
   */
  public async generatePairingCode(tvMetadata: {
    deviceName?: string;
    brand?: SmartTvBrand;
    osType?: SmartTvOS;
    ipAddress?: string;
    model?: string;
    commercialConfig?: CommercialEcoConfig;
  }): Promise<{ pairingCode: string; temporaryTvId: string; qrPayload: string }> {
    let pairingCode = '';
    let inserted: any = null;

    // TV-XXXX tiene ~9k combinaciones; reintentar ante colisión de UNIQUE.
    for (let attempt = 0; attempt < 5 && !inserted; attempt++) {
      pairingCode = `TV-${randomInt(1000, 10000)}`;
      const { data, error } = await supabaseAdmin
        .from('smart_tv_pairing_sessions')
        .insert({
          pairing_code: pairingCode,
          device_name:
            tvMetadata.deviceName || `Smart TV (${tvMetadata.brand || 'Living Room'})`,
          brand: tvMetadata.brand || 'Generic',
          os_type: tvMetadata.osType || 'WebPWA',
          model: tvMetadata.model || 'Universal Screen',
          ip_address: tvMetadata.ipAddress || null,
          commercial_config: tvMetadata.commercialConfig || {},
        })
        .select()
        .single();

      if (!error) {
        inserted = data;
      } else if (error.code !== '23505') {
        logger.error('[SmartTV] Failed to generate pairing code:', error);
        throw new Error('Failed to initialize Smart TV pairing session');
      }
    }

    if (!inserted) {
      throw new Error('No se pudo generar un código de emparejamiento único');
    }

    const qrPayload = JSON.stringify({
      app: 'byebut',
      type: 'smart_tv_pair',
      code: pairingCode,
      tvId: inserted.id,
    });

    logger.info(`[SmartTV] Generated pairing code ${pairingCode} (session ${inserted.id})`);

    return {
      pairingCode,
      temporaryTvId: inserted.id,
      qrPayload,
    };
  }

  /**
   * Step 2: Parent scans QR / types code -> create the real devices_unified row.
   */
  public async pairTvWithUser(userId: string, pairingCode: string): Promise<SmartTvDevice> {
    const code = pairingCode.toUpperCase().trim();

    const { data: session, error: fetchError } = await supabaseAdmin
      .from('smart_tv_pairing_sessions')
      .select('*')
      .eq('pairing_code', code)
      .is('claimed_at', null)
      .gt('expires_at', new Date().toISOString())
      .single();

    if (fetchError || !session) {
      logger.warn(`[SmartTV] Invalid/expired pairing code attempt: ${pairingCode}`);
      throw new Error('Código de vinculación inválido o expirado');
    }

    const deviceId = `tv-${String(session.id).replace(/-/g, '').slice(0, 12)}`;
    const tvMeta: TvMetadata = {
      brand: (session.brand as SmartTvBrand) || 'Generic',
      os_type: (session.os_type as SmartTvOS) || 'WebPWA',
      model: session.model || 'Universal Screen',
      ip_address: session.ip_address || null,
      daily_limit_minutes: 90,
      bedtime_start: '21:00',
      bedtime_end: '07:00',
      commercial_config:
        (session.commercial_config as CommercialEcoConfig) || undefined,
      status_detail: 'active',
    };

    const { data: device, error: insertError } = await supabaseAdmin
      .from('devices_unified')
      .insert({
        device_id: deviceId,
        device_type: 'tv',
        device_name: session.device_name || 'Smart TV',
        owner_id: userId,
        status: 'online',
        storage_mode: 'cloud',
        metadata: { tv: tvMeta },
      })
      .select()
      .single();

    if (insertError) {
      logger.error('[SmartTV] Error creating paired TV device:', insertError);
      throw new Error('Error al vincular Smart TV con la cuenta familiar');
    }

    await supabaseAdmin
      .from('smart_tv_pairing_sessions')
      .update({ claimed_at: new Date().toISOString(), claimed_by: userId })
      .eq('id', session.id);

    logger.info(`[SmartTV] Paired TV ${device.id} (device_id ${deviceId}) with User ${userId}`);

    return {
      id: device.id,
      deviceId,
      userId,
      deviceName: device.device_name,
      brand: tvMeta.brand || 'Generic',
      model: tvMeta.model,
      osType: tvMeta.os_type || 'WebPWA',
      ipAddress: tvMeta.ip_address || undefined,
      isPaired: true,
      status: 'online',
      dailyLimitMinutes: 90,
      bedtimeStart: '21:00',
      bedtimeEnd: '07:00',
      commercialConfig: tvMeta.commercial_config,
      lastHeartbeat: device.last_heartbeat || new Date().toISOString(),
    };
  }

  /**
   * Resolver el devices_unified.id (uuid) de una TV por su id público.
   * Acepta: uuid de devices_unified.id, device_id texto ('tv-xxxx'), o
   * pairing session id (pre-pair -> no hay device, retorna null).
   */
  private async resolveDeviceRow(smartTvId: string): Promise<any | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      smartTvId
    );
    // Lookup por la vista: id.eq solo si es uuid válido (PostgREST castea y
    // un no-uuid rompería la query); device_id.eq siempre es texto.
    const orFilter = isUuid
      ? `id.eq.${smartTvId},device_id.eq.${smartTvId}`
      : `device_id.eq.${smartTvId}`;
    const byId = await supabaseAdmin
      .from('smart_tv_devices')
      .select('*')
      .or(orFilter)
      .maybeSingle();
    if (byId.data) return byId.data;

    // Fallback: devices_unified directo por device_id texto
    const { data } = await supabaseAdmin
      .from('devices_unified')
      .select('id, device_id, device_name, device_type, owner_id, organization_id, status, metadata, last_heartbeat, created_at, updated_at')
      .eq('device_id', smartTvId)
      .eq('device_type', 'tv')
      .maybeSingle();
    return data || null;
  }

  /**
   * Ingest Screen Time Session.
   * - dedup_key -> idempotente (mismo evento no cuenta dos veces).
   * - CO2 con emission_factors (region/scope_2/source/methodology) — nunca
   *   factor hardcodeado (regla CARBON_DOMAIN.md).
   * - wattsBaseline/Actual del agente -> methodology 'measured'; sin ellos
   *   'estimated' con default 150W de panel 55-65" 4K.
   */
  public async recordTvSession(report: SmartTvSessionReport): Promise<{
    sessionId: string;
    co2GramsAvoided: number;
    hoursTotal: number;
    deduplicated?: boolean;
    methodology?: string;
  }> {
    // Idempotencia: mismo dedup_key -> devolver el registro original.
    if (report.dedupKey) {
      const { data: existing } = await supabaseAdmin
        .from('smart_tv_sessions')
        .select('id, co2_grams_avoided')
        .eq('dedup_key', report.dedupKey)
        .maybeSingle();
      if (existing) {
        return {
          sessionId: existing.id,
          co2GramsAvoided: Number(existing.co2_grams_avoided || 0),
          hoursTotal: report.durationMinutes / 60,
          deduplicated: true,
        };
      }
    }

    const durationMin = Math.max(report.durationMinutes, 1);
    const hours = durationMin / 60;

    // Resolver atribución (owner/org) si la TV ya está paired.
    const deviceRow = await this.resolveDeviceRow(report.smartTvId);
    const tvMeta: TvMetadata = (deviceRow?.metadata?.tv as TvMetadata) || {};
    const commercialWatts = tvMeta.commercial_config?.screenWattageMax;

    // Potencia evitada:
    //  - eco_dimmed: solo el delta (max - dimmed) — no se apaga el panel.
    //  - ambient/locked: la pantalla queda en standby/ambient -> ~full save
    //    del baseline reportado (o spec 150W si el agente no reporta).
    // methodology 'measured' solo si el agente reportó watts reales.
    const wattsBaseline = report.wattsBaseline ?? commercialWatts ?? 150;
    const wattsDimmed = tvMeta.commercial_config?.screenWattageDimmed ?? 55;
    const isMeasured = typeof report.wattsBaseline === 'number';

    let wattsAvoided = 0;
    if (report.mode === 'ambient' || report.mode === 'locked') {
      wattsAvoided = wattsBaseline * 0.92; // standby/ambient ≈ 92% menos
    } else if (report.mode === 'eco_dimmed') {
      wattsAvoided = Math.max(0, wattsBaseline - wattsDimmed);
    }

    const factor = await getEmissionFactor(report.region || 'global');
    const kWhAvoided = (hours * wattsAvoided) / 1000;
    const co2GramsAvoided = Number((kWhAvoided * factor.factor_kg_co2e_per_kwh * 1000).toFixed(2));
    const methodology = isMeasured ? 'measured_agent_reported' : 'estimated_spec';

    const { data: session, error } = await supabaseAdmin
      .from('smart_tv_sessions')
      .insert({
        smart_tv_id: report.smartTvId,
        duration_minutes: durationMin,
        app_name: report.appName || 'Smart TV',
        co2_grams_avoided: co2GramsAvoided,
        mode: report.mode,
        dedup_key: report.dedupKey || null,
        user_id: deviceRow?.owner_id || deviceRow?.user_id || null,
        organization_id: deviceRow?.organization_id || null,
        watts_baseline: wattsBaseline,
        watts_actual: report.wattsActual ?? null,
        emission_factor_kg_per_kwh: factor.factor_kg_co2e_per_kwh,
        emission_factor_source: factor.source,
        emission_factor_region: factor.region,
        methodology,
        device_metadata: deviceRow
          ? { device_id: deviceRow.device_id, brand: tvMeta.brand, os_type: tvMeta.os_type }
          : {},
      })
      .select()
      .single();

    if (error) {
      // Carrera de dedup: otro request insertó la misma key primero.
      if (error.code === '23505' && report.dedupKey) {
        const { data: existing } = await supabaseAdmin
          .from('smart_tv_sessions')
          .select('id, co2_grams_avoided')
          .eq('dedup_key', report.dedupKey)
          .single();
        if (existing) {
          return {
            sessionId: existing.id,
            co2GramsAvoided: Number(existing.co2_grams_avoided || 0),
            hoursTotal: Number(hours.toFixed(2)),
            deduplicated: true,
          };
        }
      }
      logger.error('[SmartTV] Error saving TV session:', error);
      throw new Error('Failed to record TV session');
    }

    // Heartbeat + status en devices_unified (solo si la TV está paired).
    if (deviceRow) {
      const coarse = COARSE_STATUS[report.mode] || 'online';
      const detail =
        report.mode === 'active'
          ? 'active'
          : report.mode === 'eco_dimmed'
            ? 'eco_dimmed'
            : report.mode === 'locked'
              ? 'curfew'
              : report.mode;
      const mergedMeta = {
        ...(deviceRow.metadata || {}),
        tv: { ...tvMeta, status_detail: detail, last_mode: report.mode },
      };
      await supabaseAdmin
        .from('devices_unified')
        .update({
          last_heartbeat: new Date().toISOString(),
          status: coarse,
          metadata: mergedMeta,
        })
        .eq('id', deviceRow.id);
    }

    logger.info(
      `[SmartTV] Session ${session.id} for TV ${report.smartTvId}: ${durationMin}m, ${co2GramsAvoided}g CO2 (${methodology}, factor ${factor.factor_kg_co2e_per_kwh} ${factor.region}/${factor.source})`
    );

    return {
      sessionId: session.id,
      co2GramsAvoided,
      hoursTotal: Number(hours.toFixed(2)),
      methodology,
    };
  }

  /**
   * Dispatch remote control command. La TV lo recoge vía poll-commands
   * (o WebSocket futuro). `requestedBy` = user.id del padre que ordena.
   */
  public async dispatchTvCommand(
    smartTvId: string,
    command:
      | 'lock'
      | 'unlock'
      | 'ambient'
      | 'power_off'
      | 'volume_limit'
      | 'notify'
      | 'eco_dim'
      | 'eco_bright',
    payload: Record<string, any> = {},
    requestedBy?: string
  ): Promise<{ commandId: string; status: string }> {
    const { data, error } = await supabaseAdmin
      .from('smart_tv_commands')
      .insert({
        smart_tv_id: smartTvId,
        command,
        payload,
        status: 'pending',
        requested_by: requestedBy || null,
      })
      .select()
      .single();

    if (error) {
      logger.error('[SmartTV] Failed to dispatch command:', error);
      throw new Error('Failed to dispatch command to Smart TV');
    }

    // Ejecutar cloud adapter si la TV lo tiene configurado (SmartThings, etc.)
    await this.executeCloudCommand(smartTvId, command, payload);

    return {
      commandId: data.id,
      status: 'dispatched',
    };
  }

  /**
   * Ejecutar comando vía cloud adapter del fabricante (metadata.tv.cloud_*).
   */
  private async executeCloudCommand(
    smartTvId: string,
    command: string,
    payload: any
  ): Promise<void> {
    try {
      const deviceRow = await this.resolveDeviceRow(smartTvId);
      const tvMeta: TvMetadata = (deviceRow?.metadata?.tv as TvMetadata) || {};
      const adapter = tvMeta.cloud_adapter_type;
      const cloudDeviceId = tvMeta.cloud_device_id;
      const token = tvMeta.cloud_access_token;

      if (!adapter || !cloudDeviceId || !token) {
        return; // La TV depende de polling web / WebSocket
      }

      if (adapter === 'smartthings') {
        const endpoint = `https://api.smartthings.com/v1/devices/${cloudDeviceId}/commands`;
        const stCapability = 'switch';
        const stCommand =
          command === 'power_off' || command === 'lock' || command === 'eco_dim'
            ? 'off'
            : 'on';

        await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            commands: [{ component: 'main', capability: stCapability, command: stCommand }],
          }),
        }).catch((e) => logger.warn('[SmartThings] Cloud call error:', e));
      }
    } catch (err) {
      logger.error('[SmartTV] Cloud command execution failed:', err);
    }
  }

  /**
   * SSDP / UPnP Local Network Multicast Scanner — sin cambios de contrato.
   */
  public async scanLocalNetworkForSmartTVs(timeoutMs: number = 3000): Promise<
    Array<{
      brand: SmartTvBrand;
      ipAddress: string;
      serverHeader: string;
      usn: string;
    }>
  > {
    return new Promise((resolve) => {
      const socket = dgram.createSocket('udp4');
      const discoveredTvs = new Map<string, any>();

      const ssdpMessage =
        'M-SEARCH * HTTP/1.1\r\n' +
        'HOST: 239.255.255.250:1900\r\n' +
        'MAN: "ssdp:discover"\r\n' +
        'MX: 2\r\n' +
        'ST: ssdp:all\r\n\r\n';

      socket.on('message', (msg, rinfo) => {
        const text = msg.toString();
        const lower = text.toLowerCase();

        let brand: SmartTvBrand = 'Generic';
        if (
          lower.includes('samsung') ||
          lower.includes('tizen') ||
          lower.includes('sec-tv')
        )
          brand = 'Samsung';
        else if (lower.includes('lge') || lower.includes('webos')) brand = 'LG';
        else if (lower.includes('sony') || lower.includes('bravia')) brand = 'Sony';
        else if (lower.includes('roku')) brand = 'Roku';
        else if (lower.includes('firetv') || lower.includes('amazon')) brand = 'FireTV';
        else if (lower.includes('androidtv') || lower.includes('googlecast'))
          brand = 'AndroidTV';
        else if (lower.includes('appletv') || lower.includes('airplay')) brand = 'AppleTV';

        if (brand !== 'Generic' && !discoveredTvs.has(rinfo.address)) {
          discoveredTvs.set(rinfo.address, {
            brand,
            ipAddress: rinfo.address,
            serverHeader:
              text.split('\r\n').find((l) => l.toLowerCase().startsWith('server:')) ||
              'Smart TV',
            usn:
              text.split('\r\n').find((l) => l.toLowerCase().startsWith('usn:')) ||
              `usn:${rinfo.address}`,
          });
        }
      });

      socket.bind(() => {
        socket.send(ssdpMessage, 0, ssdpMessage.length, 1900, '239.255.255.250');
      });

      setTimeout(() => {
        try {
          socket.close();
        } catch {}
        resolve(Array.from(discoveredTvs.values()));
      }, timeoutMs);
    });
  }

  /**
   * Fetch all Smart TVs for a specific user / family (via la vista).
   */
  public async getUserSmartTvs(userId: string): Promise<SmartTvDevice[]> {
    const { data, error } = await supabaseAdmin
      .from('smart_tv_devices')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      logger.error('[SmartTV] Error fetching user TVs:', error);
      return [];
    }

    return (data || []).map((row) => this.mapTvRow(row));
  }

  /**
   * Stats de una TV: sesiones, CO2 acumulado, minutos por modo.
   * Para SmartTvControlPanel y dashboards.
   */
  public async getTvStats(smartTvId: string): Promise<{
    sessions: number;
    totalMinutes: number;
    co2GramsAvoided: number;
    byMode: Record<string, number>;
    lastSessionAt: string | null;
  }> {
    const { data, error } = await supabaseAdmin
      .from('smart_tv_sessions')
      .select('duration_minutes, co2_grams_avoided, mode, created_at')
      .eq('smart_tv_id', smartTvId)
      .order('created_at', { ascending: false })
      .limit(2000);

    if (error || !data) {
      return { sessions: 0, totalMinutes: 0, co2GramsAvoided: 0, byMode: {}, lastSessionAt: null };
    }

    const byMode: Record<string, number> = {};
    let totalMinutes = 0;
    let co2 = 0;
    for (const s of data) {
      totalMinutes += Number(s.duration_minutes || 0);
      co2 += Number(s.co2_grams_avoided || 0);
      byMode[s.mode || 'unknown'] = (byMode[s.mode || 'unknown'] || 0) + 1;
    }

    return {
      sessions: data.length,
      totalMinutes: Number(totalMinutes.toFixed(1)),
      co2GramsAvoided: Number(co2.toFixed(2)),
      byMode,
      lastSessionAt: data[0]?.created_at || null,
    };
  }

  /**
   * Fleet agregado por organización (vertical comercial: casino/hotel/DOOH).
   */
  public async getOrgFleet(organizationId: string): Promise<{
    devices: SmartTvDevice[];
    totals: {
      screens: number;
      online: number;
      locked: number;
      ecoDimmed: number;
      sessions24h: number;
      co2GramsAvoided: number;
      estimatedKwhAvoided: number;
    };
  }> {
    const { data: rows, error } = await supabaseAdmin
      .from('smart_tv_devices')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) {
      logger.error('[SmartTV] Error fetching org fleet:', error);
      return {
        devices: [],
        totals: {
          screens: 0,
          online: 0,
          locked: 0,
          ecoDimmed: 0,
          sessions24h: 0,
          co2GramsAvoided: 0,
          estimatedKwhAvoided: 0,
        },
      };
    }

    const devices = (rows || []).map((r) => this.mapTvRow(r));

    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { data: sessions } = await supabaseAdmin
      .from('smart_tv_sessions')
      .select('co2_grams_avoided, watts_baseline, mode')
      .eq('organization_id', organizationId)
      .gte('created_at', since);

    let co2g = 0;
    let sessions24h = 0;
    let kwhEst = 0;
    for (const s of sessions || []) {
      sessions24h++;
      co2g += Number(s.co2_grams_avoided || 0);
      // kWh estimado: CO2g / 1000 / factor ~0.4 kg/kWh -> kWh = co2g/1000/0.4
      // (aprox honesto: etiquetado 'estimated' en UI)
      kwhEst += Number(s.co2_grams_avoided || 0) / 1000 / 0.4;
    }

    return {
      devices,
      totals: {
        screens: devices.length,
        online: devices.filter((d) => d.status === 'online' || d.status === 'ambient' || d.status === 'eco_dimmed').length,
        locked: devices.filter((d) => d.status === 'locked' || d.status === 'curfew').length,
        ecoDimmed: devices.filter((d) => d.status === 'eco_dimmed').length,
        sessions24h,
        co2GramsAvoided: Number(co2g.toFixed(2)),
        estimatedKwhAvoided: Number(kwhEst.toFixed(2)),
      },
    };
  }

  /**
   * Calculate Business & Commercial ROI for Casino / Hotel / DOOH Fleets.
   * (SSOT — el fallback inline del route Next debe espejar esto exactamente.)
   */
  public calculateCommercialROI(params: {
    screenCount: number;
    idleHoursPerDay: number;
    industry?: 'casino' | 'hotel' | 'dooh' | 'corporate' | 'school';
    electricityTariffKWhUSD?: number;
    billingModel?:
      'saas_per_screen' | 'gain_share_50_percent' | 'gain_share_30_percent' | 'oem_license';
    pricePerScreenMonthlyUSD?: number;
  }): {
    totalScreens: number;
    industry: string;
    annualEnergySavedKWh: number;
    annualCustomerElectricitySavingsUSD: number;
    annualHardwareLifespanSavingsUSD: number;
    totalCustomerAnnualBenefitUSD: number;
    annualCO2AvoidedTons: number;
    equivalentTreesPlanted: number;
    byebutAnnualRevenueUSD: number;
    customerNetAnnualProfitUSD: number;
    customerROI: number;
  } {
    const industry = params.industry || 'casino';
    const tariff = params.electricityTariffKWhUSD || 0.18;
    const idleHours = Math.min(Math.max(params.idleHoursPerDay, 1), 24);
    const screens = Math.max(params.screenCount, 1);

    let defaultSaasPrice = 4.0;
    if (industry === 'casino') defaultSaasPrice = 12.5;
    else if (industry === 'dooh') defaultSaasPrice = 8.0;
    else if (industry === 'hotel') defaultSaasPrice = 3.5;
    else if (industry === 'school') defaultSaasPrice = 1.5;

    const saasPriceMonthly = params.pricePerScreenMonthlyUSD || defaultSaasPrice;
    const model =
      params.billingModel || (industry === 'casino' ? 'gain_share_50_percent' : 'saas_per_screen');

    const kwSavedPerScreen = 0.105;
    const dailyKWhPerScreen = kwSavedPerScreen * idleHours;
    const annualKWhPerScreen = dailyKWhPerScreen * 365;
    const annualEnergySavedKWh = Number((annualKWhPerScreen * screens).toFixed(0));

    const annualCustomerElectricitySavingsUSD = Number(
      (annualEnergySavedKWh * tariff).toFixed(2)
    );

    // Extensión de vida útil del panel: $125/pantalla/año de ahorro de capex
    // (reemplazo cada 6 años vs cada 3 por burn-in/thermal stress).
    const annualHardwareLifespanSavingsUSD = Number((screens * 125).toFixed(2));
    const totalCustomerAnnualBenefitUSD = Number(
      (annualCustomerElectricitySavingsUSD + annualHardwareLifespanSavingsUSD).toFixed(2)
    );

    const annualCO2AvoidedTons = Number(((annualEnergySavedKWh * 0.42) / 1000).toFixed(2));
    const equivalentTreesPlanted = Math.floor(annualCO2AvoidedTons * 46);

    let byebutAnnualRevenueUSD = 0;
    if (model === 'saas_per_screen') {
      byebutAnnualRevenueUSD = Number((screens * saasPriceMonthly * 12).toFixed(2));
    } else if (model === 'gain_share_50_percent') {
      byebutAnnualRevenueUSD = Number(
        (annualCustomerElectricitySavingsUSD * 0.5).toFixed(2)
      );
    } else if (model === 'gain_share_30_percent') {
      byebutAnnualRevenueUSD = Number(
        (annualCustomerElectricitySavingsUSD * 0.3).toFixed(2)
      );
    } else {
      byebutAnnualRevenueUSD = Number((screens * 35).toFixed(2));
    }

    const customerNetAnnualProfitUSD = Number(
      (totalCustomerAnnualBenefitUSD - byebutAnnualRevenueUSD).toFixed(2)
    );
    const customerROI = Math.round(
      (customerNetAnnualProfitUSD / Math.max(byebutAnnualRevenueUSD, 1)) * 100
    );

    return {
      totalScreens: screens,
      industry: industry.toUpperCase(),
      annualEnergySavedKWh,
      annualCustomerElectricitySavingsUSD,
      annualHardwareLifespanSavingsUSD,
      totalCustomerAnnualBenefitUSD,
      annualCO2AvoidedTons,
      equivalentTreesPlanted,
      byebutAnnualRevenueUSD,
      customerNetAnnualProfitUSD,
      customerROI,
    };
  }

  /**
   * Quote de billing para el SKU tvScreenSaaS (Smart TV / DOOH comercial).
   *
   * HONESTO: esto es una cotización/estimación (isQuote: true, methodology:
   * 'estimated'), NO un cobro. Cuenta las pantallas reales del fleet vía
   * getOrgFleet y aplica los tiers de TV_SCREEN_PRICING por industria.
   * El ahorro kWh usa el mismo spec estimado que calculateCommercialROI
   * (105W -> 55W en idle = 0.105 kW por hora idle).
   */
  public async getBillingQuote(params: {
    organizationId: string;
    industry?: TvScreenIndustry;
    billingModel?: TvScreenBillingModel;
    idleHoursPerDay?: number;
    electricityTariffKWhUSD?: number;
  }): Promise<{
    isQuote: true;
    methodology: 'estimated';
    organizationId: string;
    industry: TvScreenIndustry;
    screens: number;
    tierPrice: number;
    billingModel: TvScreenBillingModel;
    monthlyUSD: number;
    annualUSD: number;
    estimatedKwhAvoided: number;
  }> {
    const industry: TvScreenIndustry =
      params.industry && TV_SCREEN_PRICING.industries[params.industry]
        ? params.industry
        : 'corporate';
    const tier = TV_SCREEN_PRICING.industries[industry];
    const billingModel: TvScreenBillingModel =
      params.billingModel && TV_SCREEN_PRICING.billingModels[params.billingModel]
        ? params.billingModel
        : 'saas_per_screen';

    const fleet = await this.getOrgFleet(params.organizationId);
    const screens = fleet.totals.screens;

    const idleHours = Math.min(
      Math.max(params.idleHoursPerDay ?? tier.defaultIdleHoursPerDay, 1),
      24
    );
    const tariff = params.electricityTariffKWhUSD || 0.18;

    // Mismo spec estimado que calculateCommercialROI: 0.105 kW por hora idle.
    const estimatedKwhAvoided = Number((0.105 * idleHours * 365 * screens).toFixed(0));

    const modelConfig = TV_SCREEN_PRICING.billingModels[billingModel];
    let monthlyUSD = 0;
    if (modelConfig.pricingBasis === 'per_screen_monthly') {
      monthlyUSD = screens * tier.monthlyUSDPerScreen;
    } else if (modelConfig.pricingBasis === 'percent_of_savings') {
      const share = modelConfig.percentOfSavings ?? 0;
      monthlyUSD = (estimatedKwhAvoided * tariff * share) / 12;
    } else {
      // oem_license: $35/pantalla/año (mismo supuesto que calculateCommercialROI)
      monthlyUSD = (screens * 35) / 12;
    }
    monthlyUSD = Number(monthlyUSD.toFixed(2));

    return {
      isQuote: true,
      methodology: 'estimated',
      organizationId: params.organizationId,
      industry,
      screens,
      tierPrice: tier.monthlyUSDPerScreen,
      billingModel,
      monthlyUSD,
      annualUSD: Number((monthlyUSD * 12).toFixed(2)),
      estimatedKwhAvoided,
    };
  }

  /**
   * Mapea una fila de la vista smart_tv_devices (o devices_unified directo)
   * al contrato SmartTvDevice.
   */
  private mapTvRow(row: any): SmartTvDevice {
    const meta = (row.metadata?.tv || {}) as TvMetadata;
    const coarse = (row.status as string) || 'offline';
    const detail = meta.status_detail;

    let status: SmartTvStatus;
    if (coarse === 'locked') status = detail === 'curfew' ? 'curfew' : 'locked';
    else if (coarse === 'suspended') status = 'suspended';
    else if (coarse === 'offline') status = 'offline';
    else {
      // online: el detalle fino vive en metadata.tv.status_detail
      status = (detail as SmartTvStatus) || 'online';
      if (status === 'locked' || status === 'curfew') status = 'online';
    }

    return {
      id: row.id,
      deviceId: row.device_id,
      userId: row.user_id || row.owner_id,
      organizationId: row.organization_id,
      deviceName: row.device_name || 'Smart TV',
      brand: (meta.brand as SmartTvBrand) || 'Generic',
      model: meta.model,
      osType: (meta.os_type as SmartTvOS) || 'WebPWA',
      ipAddress: meta.ip_address || undefined,
      macAddress: meta.mac_address || undefined,
      pairingCode: undefined, // ya consumido al pair
      isPaired: true,
      status,
      dailyLimitMinutes: meta.daily_limit_minutes ?? 90,
      bedtimeStart: meta.bedtime_start || '21:00',
      bedtimeEnd: meta.bedtime_end || '07:00',
      cloudAdapterType: meta.cloud_adapter_type,
      cloudDeviceId: meta.cloud_device_id,
      lastHeartbeat: row.last_heartbeat || row.created_at,
      commercialConfig: meta.commercial_config,
    };
  }
}

export const smartTvService = new SmartTvService();
export default smartTvService;
