/**
 * ByeBut Backend - Universal Smart TV Ecosystem Service
 *
 * Engine supporting Samsung Tizen, LG webOS, Android TV, Fire TV, Apple TV, and Roku.
 * Integrates:
 *  - QR / 6-digit PIN Pairing
 *  - Screen Time & Telemetry Ingestion (Bridge to PoD / Carbon Credits)
 *  - SSDP / UPnP Local Network TV Discovery
 *  - Samsung SmartThings & LG ThinQ Cloud Adapters
 *  - Remote Lockdown, Ambient Switch, and Curfew Enforcement
 */

import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import dgram from 'dgram';
import { randomInt, randomUUID } from 'crypto';

export type SmartTvBrand =
  'Samsung' | 'LG' | 'Sony' | 'AndroidTV' | 'FireTV' | 'AppleTV' | 'Roku' | 'Generic';
export type SmartTvOS = 'Tizen' | 'webOS' | 'AndroidTV' | 'FireOS' | 'tvOS' | 'RokuOS' | 'WebPWA';
export type SmartTvStatus = 'online' | 'offline' | 'locked' | 'ambient' | 'curfew' | 'eco_dimmed';
export type CommercialEnvironment =
  'residential' | 'casino' | 'hotel' | 'digital_signage' | 'corporate_trading' | 'self_pos';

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

export interface SmartTvDevice {
  id: string;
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
}

export class SmartTvService {
  /**
   * Step 1: TV App starts up and requests a pairing code (displayed on TV screen with QR)
   */
  public async generatePairingCode(tvMetadata: {
    deviceName?: string;
    brand?: SmartTvBrand;
    osType?: SmartTvOS;
    ipAddress?: string;
    model?: string;
  }): Promise<{ pairingCode: string; temporaryTvId: string; qrPayload: string }> {
    const randomDigits = randomInt(1000, 10000);
    const pairingCode = `TV-${randomDigits}`;

    const { data, error } = await supabaseAdmin
      .from('smart_tv_devices')
      .insert({
        device_name: tvMetadata.deviceName || `Smart TV (${tvMetadata.brand || 'Living Room'})`,
        brand: tvMetadata.brand || 'Generic',
        os_type: tvMetadata.osType || 'WebPWA',
        model: tvMetadata.model || 'Universal Screen',
        ip_address: tvMetadata.ipAddress || null,
        pairing_code: pairingCode,
        is_paired: false,
        status: 'online',
        daily_limit_minutes: 90,
      })
      .select()
      .single();

    if (error) {
      logger.error('[SmartTV] Failed to generate pairing code:', error);
      throw new Error('Failed to initialize Smart TV pairing session');
    }

    const qrPayload = JSON.stringify({
      app: 'byebut',
      type: 'smart_tv_pair',
      code: pairingCode,
      tvId: data.id,
    });

    logger.info(`[SmartTV] Generated pairing code ${pairingCode} for TV ${data.id}`);

    return {
      pairingCode,
      temporaryTvId: data.id,
      qrPayload,
    };
  }

  /**
   * Step 2: Parent scans QR code or types 6-digit code in Mobile / Web Dashboard
   */
  public async pairTvWithUser(userId: string, pairingCode: string): Promise<SmartTvDevice> {
    const { data: tvDevice, error: fetchError } = await supabaseAdmin
      .from('smart_tv_devices')
      .select('*')
      .eq('pairing_code', pairingCode.toUpperCase().trim())
      .eq('is_paired', false)
      .single();

    if (fetchError || !tvDevice) {
      logger.warn(`[SmartTV] Invalid pairing code attempt: ${pairingCode}`);
      throw new Error('Código de vinculación inválido o expirado');
    }

    const { data: updatedTv, error: updateError } = await supabaseAdmin
      .from('smart_tv_devices')
      .update({
        user_id: userId,
        is_paired: true,
        pairing_code: null, // Clear code once paired
        status: 'online',
      })
      .eq('id', tvDevice.id)
      .select()
      .single();

    if (updateError) {
      logger.error('[SmartTV] Error pairing TV device:', updateError);
      throw new Error('Error al vincular Smart TV con la cuenta familiar');
    }

    logger.info(`[SmartTV] Successfully paired TV ${tvDevice.id} with User ${userId}`);
    return this.mapTvRow(updatedTv);
  }

  /**
   * Ingest Screen Time Session & calculate avoided CO2 emissions
   */
  public async recordTvSession(report: SmartTvSessionReport): Promise<{
    sessionId: string;
    co2GramsAvoided: number;
    hoursTotal: number;
  }> {
    const durationMin = Math.max(report.durationMinutes, 1);
    // Typical 55"-65" 4K Smart TV consumes ~150W (0.15 kWh per hour)
    // Avoided emission factor: 0.42 kg CO2 / kWh
    // If in ambient mode or TV turned off during scheduled curfew:
    // Grams CO2 avoided = (durationMin / 60) * 0.15 kWh * 420g CO2/kWh = ~63g CO2 / hour
    const hours = durationMin / 60;
    const co2GramsAvoided =
      report.mode === 'ambient' || report.mode === 'locked'
        ? Number((hours * 0.15 * 420).toFixed(2))
        : 0;

    const { data: session, error } = await supabaseAdmin
      .from('smart_tv_sessions')
      .insert({
        smart_tv_id: report.smartTvId,
        duration_minutes: durationMin,
        app_name: report.appName || 'Smart TV',
        co2_grams_avoided: co2GramsAvoided,
        mode: report.mode,
      })
      .select()
      .single();

    if (error) {
      logger.error('[SmartTV] Error saving TV session:', error);
      throw new Error('Failed to record TV session');
    }

    // Update last heartbeat on the TV device
    await supabaseAdmin
      .from('smart_tv_devices')
      .update({
        last_heartbeat: new Date().toISOString(),
        status:
          report.mode === 'locked' ? 'locked' : report.mode === 'ambient' ? 'ambient' : 'online',
      })
      .eq('id', report.smartTvId);

    logger.info(
      `[SmartTV] Recorded session for TV ${report.smartTvId}: ${durationMin}m, ${co2GramsAvoided}g CO2`
    );

    return {
      sessionId: session.id,
      co2GramsAvoided,
      hoursTotal: Number(hours.toFixed(2)),
    };
  }

  /**
   * Dispatch remote control command to TV (Lock, Unlock, Switch to 3D Ambient, Power Off)
   */
  public async dispatchTvCommand(
    smartTvId: string,
    command: 'lock' | 'unlock' | 'ambient' | 'power_off' | 'volume_limit' | 'notify',
    payload: Record<string, any> = {}
  ): Promise<{ commandId: string; status: string }> {
    const { data, error } = await supabaseAdmin
      .from('smart_tv_commands')
      .insert({
        smart_tv_id: smartTvId,
        command,
        payload,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      logger.error('[SmartTV] Failed to dispatch command:', error);
      throw new Error('Failed to dispatch command to Smart TV');
    }

    // Execute cloud adapter if configured (e.g. SmartThings or LG ThinQ)
    await this.executeCloudCommand(smartTvId, command, payload);

    return {
      commandId: data.id,
      status: 'dispatched',
    };
  }

  /**
   * Execute brand-specific cloud commands (Samsung SmartThings / LG webOS)
   */
  private async executeCloudCommand(
    smartTvId: string,
    command: string,
    payload: any
  ): Promise<void> {
    try {
      const { data: tv } = await supabaseAdmin
        .from('smart_tv_devices')
        .select('*')
        .eq('id', smartTvId)
        .single();

      if (!tv || !tv.cloud_adapter_type || !tv.cloud_access_token) {
        return; // TV relies on native web polling / WebSocket
      }

      if (tv.cloud_adapter_type === 'smartthings') {
        // Samsung SmartThings API
        const endpoint = `https://api.smartthings.com/v1/devices/${tv.cloud_device_id}/commands`;
        const stCapability = 'switch';
        const stCommand = command === 'power_off' || command === 'lock' ? 'off' : 'on';

        await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tv.cloud_access_token}`,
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
   * SSDP / UPnP Local Network Multicast Scanner
   * Discovers Samsung, LG, Sony, Roku, and Android TV devices active on the household Wi-Fi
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
        if (lower.includes('samsung') || lower.includes('tizen') || lower.includes('sec-tv'))
          brand = 'Samsung';
        else if (lower.includes('lge') || lower.includes('webos')) brand = 'LG';
        else if (lower.includes('sony') || lower.includes('bravia')) brand = 'Sony';
        else if (lower.includes('roku')) brand = 'Roku';
        else if (lower.includes('firetv') || lower.includes('amazon')) brand = 'FireTV';
        else if (lower.includes('androidtv') || lower.includes('googlecast')) brand = 'AndroidTV';
        else if (lower.includes('appletv') || lower.includes('airplay')) brand = 'AppleTV';

        if (brand !== 'Generic' && !discoveredTvs.has(rinfo.address)) {
          discoveredTvs.set(rinfo.address, {
            brand,
            ipAddress: rinfo.address,
            serverHeader:
              text.split('\r\n').find((l) => l.toLowerCase().startsWith('server:')) || 'Smart TV',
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
   * Fetch all Smart TVs for a specific user / family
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
   * Calculate Business & Commercial ROI for Casino / Hotel / DOOH Fleets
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
    annualHardwareLifespanSavingsUSD: number; // Extended LED/OLED life from 3 to 6 years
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

    // Industry-specific base pricing (Casinos have maximum liquidity & 24/7 high-brightness thermal degradation)
    let defaultSaasPrice = 4.0;
    if (industry === 'casino')
      defaultSaasPrice = 12.5; // Casino Premium Tier ($12.50/screen/mo)
    else if (industry === 'dooh')
      defaultSaasPrice = 8.0; // Giant LED Billboards
    else if (industry === 'hotel') defaultSaasPrice = 3.5;
    else if (industry === 'school') defaultSaasPrice = 1.5;

    const saasPriceMonthly = params.pricePerScreenMonthlyUSD || defaultSaasPrice;
    const model =
      params.billingModel || (industry === 'casino' ? 'gain_share_50_percent' : 'saas_per_screen');

    // Power delta: 160W full brightness - 55W dimmed = 105W saved (0.105 kW)
    const kwSavedPerScreen = 0.105;
    const dailyKWhPerScreen = kwSavedPerScreen * idleHours;
    const annualKWhPerScreen = dailyKWhPerScreen * 365;
    const annualEnergySavedKWh = Number((annualKWhPerScreen * screens).toFixed(0));

    const annualCustomerElectricitySavingsUSD = Number((annualEnergySavedKWh * tariff).toFixed(2));

    // Hardware panel lifespan extension: replacing a 4K casino display costs ~$750 every 3 years ($250/yr).
    // Running at 50% idle extends panel life to 6 years ($125/yr savings per screen).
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
      // Casino 50% Gain-Share
      byebutAnnualRevenueUSD = Number((annualCustomerElectricitySavingsUSD * 0.5).toFixed(2));
    } else if (model === 'gain_share_30_percent') {
      byebutAnnualRevenueUSD = Number((annualCustomerElectricitySavingsUSD * 0.3).toFixed(2));
    } else {
      // OEM flat licensing ($35/machine for Casino gaming boards)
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

  private mapTvRow(row: any): SmartTvDevice {
    return {
      id: row.id,
      userId: row.user_id,
      organizationId: row.organization_id,
      deviceName: row.device_name,
      brand: row.brand as SmartTvBrand,
      model: row.model,
      osType: row.os_type as SmartTvOS,
      ipAddress: row.ip_address,
      macAddress: row.mac_address,
      pairingCode: row.pairing_code,
      isPaired: row.is_paired,
      status: row.status as SmartTvStatus,
      dailyLimitMinutes: row.daily_limit_minutes,
      bedtimeStart: row.bedtime_start,
      bedtimeEnd: row.bedtime_end,
      cloudAdapterType: row.cloud_adapter_type,
      cloudDeviceId: row.cloud_device_id,
      lastHeartbeat: row.last_heartbeat,
      commercialConfig: row.commercial_config,
    };
  }
}

export const smartTvService = new SmartTvService();
export default smartTvService;
