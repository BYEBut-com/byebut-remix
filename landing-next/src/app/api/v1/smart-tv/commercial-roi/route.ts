import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';

/**
 * POST /api/v1/smart-tv/commercial-roi
 * Calcula el ROI empresarial para salas de entretenimiento / Hotels / DOOH con el modelo ByeBut.
 *
 * Body: { screenCount, idleHoursPerDay, electricityTariffKWhUSD?, billingModel?, pricePerScreenMonthlyUSD? }
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      screenCount = 100,
      idleHoursPerDay = 4,
      electricityTariffKWhUSD = 0.18,
      billingModel = 'saas_per_screen',
      pricePerScreenMonthlyUSD = 12.5,
    } = body;

    // Try to proxy to Express for the exact calculation
    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/commercial-roi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    // Inline fallback — copia EXACTA de smartTvService.calculateCommercialROI
    // (SSOT en server/services/smartTvService.ts). Si cambia el modelo,
    // cambiar ambos lados. Shape idéntico al del service.
    const industry = body.industry || 'casino';
    const tariff = electricityTariffKWhUSD || 0.18;
    const idleHours = Math.min(Math.max(idleHoursPerDay, 1), 24);
    const screens = Math.max(screenCount, 1);

    let defaultSaasPrice = 4.0;
    if (industry === 'casino') defaultSaasPrice = 12.5;
    else if (industry === 'dooh') defaultSaasPrice = 8.0;
    else if (industry === 'hotel') defaultSaasPrice = 3.5;
    else if (industry === 'school') defaultSaasPrice = 1.5;

    const saasPriceMonthly = pricePerScreenMonthlyUSD || defaultSaasPrice;
    const model =
      billingModel || (industry === 'casino' ? 'gain_share_50_percent' : 'saas_per_screen');

    const kwSavedPerScreen = 0.105;
    const annualEnergySavedKWh = Number((kwSavedPerScreen * idleHours * 365 * screens).toFixed(0));
    const annualCustomerElectricitySavingsUSD = Number((annualEnergySavedKWh * tariff).toFixed(2));
    // $125/pantalla/año de ahorro de capex por extensión de vida útil (6 vs 3 años)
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
      byebutAnnualRevenueUSD = Number((annualCustomerElectricitySavingsUSD * 0.5).toFixed(2));
    } else if (model === 'gain_share_30_percent') {
      byebutAnnualRevenueUSD = Number((annualCustomerElectricitySavingsUSD * 0.3).toFixed(2));
    } else {
      byebutAnnualRevenueUSD = Number((screens * 35).toFixed(2));
    }

    const customerNetAnnualProfitUSD = Number(
      (totalCustomerAnnualBenefitUSD - byebutAnnualRevenueUSD).toFixed(2)
    );
    const customerROI = Math.round(
      (customerNetAnnualProfitUSD / Math.max(byebutAnnualRevenueUSD, 1)) * 100
    );

    return NextResponse.json({
      success: true,
      data: {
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
      },
    });
  } catch (error) {
    console.error('[Commercial ROI]', error);
    return NextResponse.json({ success: false, error: 'Error calculando ROI' }, { status: 500 });
  }
}
