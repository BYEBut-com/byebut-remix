import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

/**
 * POST /api/v1/smart-tv/commercial-roi
 * Calcula el ROI empresarial para Casino / Hotels / DOOH con el modelo ByeBut.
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

    // Inline fallback calculation (mirrors smartTvService.calculateCommercialROI)
    const SCREEN_WATTAGE_ACTIVE = 160; // W
    const SCREEN_WATTAGE_DIMMED = 55; // W
    const SAVINGS_PER_SCREEN_W = SCREEN_WATTAGE_ACTIVE - SCREEN_WATTAGE_DIMMED; // 105W

    const annualIdleHoursPerScreen = idleHoursPerDay * 365;
    const energySavedKWhPerScreen = (SAVINGS_PER_SCREEN_W / 1000) * annualIdleHoursPerScreen;
    const electricitySavingsPerScreen = energySavedKWhPerScreen * electricityTariffKWhUSD;
    const totalElectricitySavings = electricitySavingsPerScreen * screenCount;

    // Panel lifespan: eco-dimming halves burn-in degradation → extend 2x
    const hardwareSavingsPerScreen = 500 * 0.5; // $500 panel replacement / 2
    const totalHardwareSavings = hardwareSavingsPerScreen * screenCount;

    // ByeBut billing
    const annualByebutRevenue =
      billingModel === 'gain_share_30_percent'
        ? (totalElectricitySavings + totalHardwareSavings) * 0.3
        : pricePerScreenMonthlyUSD * 12 * screenCount;

    const co2TonnesAvoided = Number(
      (
        ((SAVINGS_PER_SCREEN_W / 1000) * annualIdleHoursPerScreen * screenCount * 0.42) /
        1000
      ).toFixed(2)
    );

    return NextResponse.json({
      success: true,
      data: {
        screenCount,
        idleHoursPerDay,
        billingModel,
        annualElectricitySavingsUSD: Number(totalElectricitySavings.toFixed(2)),
        annualHardwareSavingsUSD: Number(totalHardwareSavings.toFixed(2)),
        totalClientSavingsUSD: Number((totalElectricitySavings + totalHardwareSavings).toFixed(2)),
        annualByebutRevenueUSD: Number(annualByebutRevenue.toFixed(2)),
        co2TonnesAvoided,
        equivalentTreesPlanted: Math.floor((co2TonnesAvoided * 1000) / 21.77),
        paybackMonths: Math.ceil(
          (pricePerScreenMonthlyUSD * screenCount) / (totalElectricitySavings / 12)
        ),
      },
    });
  } catch (error) {
    console.error('[Commercial ROI]', error);
    return NextResponse.json({ success: false, error: 'Error calculando ROI' }, { status: 500 });
  }
}
