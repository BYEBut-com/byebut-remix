import {
  CHASSIS_MATERIALS,
  computeCenterOfMassM,
  computeEffectiveWeightKg,
  computeWalkTest,
  type RobotConfig,
  type SimulationAction,
} from './physics';

export type TestableActionId =
  'jump' | 'walk' | 'dance' | 'climb' | 'fall' | 'standup' | 'balance' | 'recover';

export const TESTABLE_ACTIONS: TestableActionId[] = [
  'jump',
  'walk',
  'dance',
  'climb',
  'fall',
  'standup',
  'balance',
  'recover',
];

export interface ActionVariantSpec {
  id: string;
  label: string;
  shortLabel: string;
  metricHint: string;
  intensity: number; // harmonic / animation energy multiplier
}

export interface ActionVariantMetrics {
  action: TestableActionId;
  variantId: string;
  variantLabel: string;
  fullLabel: string;
  verdict: 'PASS' | 'WARN' | 'ABORT';
  peakTorqueNm: number;
  powerW: number;
  energyWh: number;
  durationS: number;
  primaryMetric: string;
  secondaryMetric: string;
  summary: string;
  detail: string;
  predictedProb: number;
  outcome: 0 | 1;
  motionParams: {
    strideHz?: number;
    bpm?: number;
    jumpApexM?: number;
    climbSpeedMs?: number;
    overhangDeg?: number;
    intensity: number;
  };
}

export const ACTION_LABELS: Record<TestableActionId, string> = {
  jump: 'Salto',
  walk: 'Marcha',
  dance: 'Bailar',
  climb: 'Escalar',
  fall: 'Caer',
  standup: 'Levantarse',
  balance: 'Equilibrio',
  recover: 'Recuperación',
};

export const ACTION_VARIANTS: Record<TestableActionId, ActionVariantSpec[]> = {
  jump: [
    {
      id: 'standard',
      label: 'Vertical 0.42 m',
      shortLabel: '0.42 m',
      metricHint: 'Impulso estándar',
      intensity: 1.0,
    },
    {
      id: 'high',
      label: 'Salto alto 0.65 m',
      shortLabel: '0.65 m',
      metricHint: 'Pico de potencia',
      intensity: 1.28,
    },
    {
      id: 'drop1m',
      label: 'Caída 1 m (Drop)',
      shortLabel: 'Drop 1m',
      metricHint: 'Impacto severo',
      intensity: 1.56,
    },
  ],
  walk: [
    {
      id: 'normal',
      label: 'Normal 1.2 m/s',
      shortLabel: '1.2 m/s',
      metricHint: 'Paseo eficiente',
      intensity: 0.72,
    },
    {
      id: 'fast',
      label: 'Rápida 1.95 m/s',
      shortLabel: '1.95 m/s',
      metricHint: 'Paso sostenido',
      intensity: 1.0,
    },
    {
      id: 'jog',
      label: 'Trote 2.9 m/s',
      shortLabel: '2.9 m/s',
      metricHint: 'Fase aérea corta',
      intensity: 1.38,
    },
  ],
  dance: [
    {
      id: 'soft',
      label: 'Suave 96 BPM',
      shortLabel: '96 BPM',
      metricHint: 'Cadencia calma',
      intensity: 0.78,
    },
    {
      id: 'pop',
      label: 'Pop 122 BPM',
      shortLabel: '122 BPM',
      metricHint: 'Ritmo medio',
      intensity: 1.0,
    },
    {
      id: 'energy',
      label: 'Enérgico 148 BPM',
      shortLabel: '148 BPM',
      metricHint: 'Alta agilidad',
      intensity: 1.34,
    },
  ],
  climb: [
    {
      id: 'vertical',
      label: 'Vertical 0.45 m/s',
      shortLabel: 'Vertical',
      metricHint: 'Muro 90°',
      intensity: 1.0,
    },
    {
      id: 'fast',
      label: 'Rápida 0.72 m/s',
      shortLabel: 'Rápida',
      metricHint: 'Alta tracción',
      intensity: 1.32,
    },
    {
      id: 'overhang',
      label: 'Extraplomo +25°',
      shortLabel: '+25°',
      metricHint: 'Carga superior',
      intensity: 1.52,
    },
  ],
  fall: [
    {
      id: 'forward_roll',
      label: 'Frontal controlada',
      shortLabel: 'Frontal',
      metricHint: 'Rodamiento anterior',
      intensity: 1.0,
    },
    {
      id: 'lateral',
      label: 'Lateral derecha',
      shortLabel: 'Lateral',
      metricHint: 'Impacto hombro/cadera',
      intensity: 1.24,
    },
    {
      id: 'back_tuck',
      label: 'Espalda tuck',
      shortLabel: 'Espalda',
      metricHint: 'Disipación dorsal',
      intensity: 1.12,
    },
  ],
  standup: [
    {
      id: 'supine',
      label: 'Supino → de pie',
      shortLabel: 'Supino',
      metricHint: 'Desde espalda',
      intensity: 1.0,
    },
    {
      id: 'prone',
      label: 'Prono → de pie',
      shortLabel: 'Prono',
      metricHint: 'Empuje frontal',
      intensity: 1.16,
    },
    {
      id: 'assisted',
      label: 'Asistido rápido',
      shortLabel: 'Rápido',
      metricHint: 'Impulso explosivo',
      intensity: 1.36,
    },
  ],
  balance: [
    {
      id: 'squat',
      label: 'Sentadilla profunda',
      shortLabel: 'Sentadilla',
      metricHint: 'Apoyo bipodal',
      intensity: 1.0,
    },
    {
      id: 'unipodal',
      label: 'Unipodal · 1 pie',
      shortLabel: 'Unipodal',
      metricHint: 'Base estrecha',
      intensity: 1.26,
    },
    {
      id: 'perturbation',
      label: 'Perturbación ±18 N',
      shortLabel: '±18 N',
      metricHint: 'Sway compensado',
      intensity: 1.42,
    },
  ],
  recover: [
    {
      id: 'push_front',
      label: 'Empujón frontal +80 N',
      shortLabel: '+80 N F',
      metricHint: 'Paso de frenado',
      intensity: 1.0,
    },
    {
      id: 'push_side',
      label: 'Empujón lateral +110 N',
      shortLabel: '+110 N L',
      metricHint: 'Cruce lateral',
      intensity: 1.26,
    },
    {
      id: 'trip',
      label: 'Tropiezo marcha +140 N',
      shortLabel: '+140 N T',
      metricHint: 'Reflejo rápido',
      intensity: 1.48,
    },
  ],
};

export const DEFAULT_ACTION_VARIANTS: Record<TestableActionId, string> = {
  jump: 'standard',
  walk: 'fast',
  dance: 'pop',
  climb: 'vertical',
  fall: 'forward_roll',
  standup: 'supine',
  balance: 'squat',
  recover: 'push_front',
};

export function isTestableAction(action: SimulationAction): action is TestableActionId {
  return action !== 'idle' && action !== 'fault';
}

export function resolveVariantId(action: TestableActionId, candidate?: string): string {
  const list = ACTION_VARIANTS[action];
  if (candidate && list.some((v) => v.id === candidate)) {
    return candidate;
  }
  return DEFAULT_ACTION_VARIANTS[action];
}

export function getVariantSpec(action: TestableActionId, variantId?: string): ActionVariantSpec {
  const list = ACTION_VARIANTS[action];
  const resolved = resolveVariantId(action, variantId);
  return list.find((v) => v.id === resolved) ?? list[0];
}

const GRAVITY = 9.81;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/** Computes real deterministic biomechanics metrics for any of the 8 actions and 24 measurable variants. */
export function computeActionVariantMetrics(
  action: TestableActionId,
  variantId: string | undefined,
  config: RobotConfig,
  faults: string[] = [],
  maxJointTempC = 32
): ActionVariantMetrics {
  const spec = getVariantSpec(action, variantId);
  const mat = CHASSIS_MATERIALS[config.chassisMaterial];
  const massKg = computeEffectiveWeightKg(config);
  const comM = computeCenterOfMassM(config);
  const thighLeverM = config.heightM * 0.245;
  const shinLeverM = config.heightM * 0.235;
  const ankleLeverM = config.heightM * 0.088;
  const focW = (config.focFrequencyHz / 1000) * 10;

  if (faults.length > 0) {
    return {
      action,
      variantId: spec.id,
      variantLabel: spec.label,
      fullLabel: `${ACTION_LABELS[action]} · ${spec.label}`,
      verdict: 'ABORT',
      peakTorqueNm: 0,
      powerW: 37,
      energyWh: 0.01,
      durationS: 0.1,
      primaryMetric: '0 Nm · Parada segura',
      secondaryMetric: faults[0] ?? 'Health-Gate DEGRADED',
      summary: 'Acción abortada · Actuadores detenidos',
      detail: `${spec.label} · ${maxJointTempC.toFixed(1)} °C`,
      predictedProb: 0.18,
      outcome: 0,
      motionParams: { intensity: 0.2 },
    };
  }

  if (action === 'jump') {
    const targetH = spec.id === 'drop1m' ? 1.0 : spec.id === 'high' ? 0.65 : 0.42;
    const apexM =
      spec.id === 'drop1m'
        ? 1.0
        : round2(clamp(targetH * (config.qddPeakTorqueNm / 145) * (62 / massKg), 0.2, 0.85));
    const impactVel = Math.sqrt(2 * GRAVITY * apexM);
    const decelTravelM =
      (spec.id === 'drop1m' ? 0.29 : 0.24) * (1.06 - (mat.stiffnessGPa - 70) / 1400);
    const decelMs2 = (impactVel * impactVel) / (2 * decelTravelM);
    const impactG = round2(1 + decelMs2 / GRAVITY);
    const perLegN = (massKg * GRAVITY * impactG) / 2;
    const kneeTorqueNm = round1(perLegN * Math.sin(0.44) * thighLeverM * 0.56);
    const ankleTorqueNm = round1(perLegN * ankleLeverM * 0.72 + shinLeverM * 12);
    const minSf = round2(
      Math.min(
        config.qddPeakTorqueNm / Math.max(1, kneeTorqueNm),
        config.qddPeakTorqueNm / Math.max(1, ankleTorqueNm)
      )
    );
    const durationS = round2(spec.id === 'drop1m' ? 1.65 : spec.id === 'high' ? 1.55 : 1.35);
    const powerW = round1((massKg * GRAVITY * apexM * 1.45) / 0.74 + 62 + focW);
    const energyWh = round3((powerW * durationS) / 3600);
    const verdict = minSf >= 1.2 ? 'PASS' : minSf >= 0.92 ? 'WARN' : 'ABORT';
    return {
      action,
      variantId: spec.id,
      variantLabel: spec.label,
      fullLabel: `Salto · ${spec.label}`,
      verdict,
      peakTorqueNm: kneeTorqueNm,
      powerW,
      energyWh,
      durationS,
      primaryMetric: `${impactG.toFixed(2)} G · ${kneeTorqueNm.toFixed(0)} Nm`,
      secondaryMetric: `Factor ${minSf.toFixed(2)}x · ${apexM.toFixed(2)} m`,
      summary: `${impactG.toFixed(2)} G · Rodilla ${kneeTorqueNm.toFixed(0)} Nm`,
      detail: `${spec.shortLabel} · Factor ${minSf.toFixed(2)}x · ${energyWh.toFixed(3)} Wh`,
      predictedProb: verdict === 'PASS' ? 0.94 : verdict === 'WARN' ? 0.71 : 0.34,
      outcome: verdict === 'ABORT' ? 0 : 1,
      motionParams: {
        jumpApexM: spec.id === 'drop1m' ? 0.52 : Math.min(0.68, apexM),
        intensity: spec.intensity,
      },
    };
  }

  if (action === 'walk') {
    const speedMs = spec.id === 'jog' ? 2.9 : spec.id === 'normal' ? 1.2 : 1.95;
    const w = computeWalkTest(config, speedMs);
    const peakTorqueNm = round1(
      clamp(
        massKg * 0.95 * (speedMs / 1.95) * (config.heightM / 1.78),
        18,
        config.qddPeakTorqueNm * 1.15
      )
    );
    const durationS = 4.0;
    const energyWh = round3((w.powerW * durationS) / 3600);
    const sf = round2(config.qddPeakTorqueNm / Math.max(1, peakTorqueNm));
    const verdict = sf >= 1.2 && w.powerW < 620 ? 'PASS' : sf >= 0.95 ? 'WARN' : 'ABORT';
    return {
      action,
      variantId: spec.id,
      variantLabel: spec.label,
      fullLabel: `Marcha · ${spec.label}`,
      verdict,
      peakTorqueNm,
      powerW: w.powerW,
      energyWh,
      durationS,
      primaryMetric: `${w.powerW.toFixed(0)} W · ${w.strideHz.toFixed(2)} Hz`,
      secondaryMetric: `Autonomía ${w.autonomyMin.toFixed(0)} min`,
      summary: `${w.powerW.toFixed(0)} W · ${w.strideHz.toFixed(2)} Hz (${speedMs.toFixed(2)} m/s)`,
      detail: `Auton. ${w.autonomyMin.toFixed(0)} min · Torque ${peakTorqueNm.toFixed(0)} Nm`,
      predictedProb: verdict === 'PASS' ? 0.93 : 0.72,
      outcome: verdict === 'ABORT' ? 0 : 1,
      motionParams: { strideHz: w.strideHz, intensity: spec.intensity },
    };
  }

  if (action === 'dance') {
    const bpm = spec.id === 'energy' ? 148 : spec.id === 'soft' ? 96 : 122;
    const beatHz = bpm / 60;
    const powerW = round1(massKg * 2.25 * beatHz * (config.ecoMode ? 0.8 : 1.0) + 62 + focW * 0.9);
    const peakTorqueNm = round1(massKg * (0.58 + (bpm / 122) * 0.24) * (config.heightM / 1.78));
    const zmpMarginCm = round1(
      Math.max(1.8, 12.2 - Math.abs(config.comOffsetM) * 42 - (bpm - 96) * 0.038)
    );
    const durationS = 5.0;
    const energyWh = round3((powerW * durationS) / 3600);
    const verdict = zmpMarginCm >= 6.0 ? 'PASS' : zmpMarginCm >= 3.8 ? 'WARN' : 'ABORT';
    return {
      action,
      variantId: spec.id,
      variantLabel: spec.label,
      fullLabel: `Bailar · ${spec.label}`,
      verdict,
      peakTorqueNm,
      powerW,
      energyWh,
      durationS,
      primaryMetric: `${bpm} BPM · ZMP ±${zmpMarginCm.toFixed(1)} cm`,
      secondaryMetric: `${powerW.toFixed(0)} W · Cadera ${peakTorqueNm.toFixed(0)} Nm`,
      summary: `${bpm} BPM · ZMP ±${zmpMarginCm.toFixed(1)} cm`,
      detail: `${powerW.toFixed(0)} W · ${energyWh.toFixed(3)} Wh`,
      predictedProb: verdict === 'PASS' ? 0.9 : 0.72,
      outcome: verdict === 'ABORT' ? 0 : 1,
      motionParams: { bpm, intensity: spec.intensity },
    };
  }

  if (action === 'climb') {
    const verticalSpeedMs = spec.id === 'fast' ? 0.72 : spec.id === 'overhang' ? 0.42 : 0.45;
    const overhangDeg = spec.id === 'overhang' ? 25 : 0;
    const overhangFactor =
      overhangDeg > 0 ? 1 / Math.cos((overhangDeg * Math.PI) / 180) + 0.26 : 1.0;
    const mechanicalW = round1(massKg * GRAVITY * verticalSpeedMs * overhangFactor);
    const driveEff = 0.68 + (config.gearRatio >= 7.5 ? 0.06 : 0);
    const powerW = round1(mechanicalW / driveEff + 68 + focW);
    const gripForceN = round1(massKg * GRAVITY * (overhangDeg > 0 ? 0.78 : 0.56));
    const peakTorqueNm = round1(
      massKg *
        GRAVITY *
        0.56 *
        (config.heightM * 0.165) *
        overhangFactor *
        (spec.id === 'fast' ? 1.18 : 1.0)
    );
    const sf = round2(config.qddPeakTorqueNm / Math.max(1, peakTorqueNm));
    const durationS = round2(2.4 / Math.max(0.2, verticalSpeedMs));
    const energyWh = round3((powerW * durationS) / 3600);
    const verdict = sf >= 1.18 ? 'PASS' : sf >= 0.92 ? 'WARN' : 'ABORT';
    return {
      action,
      variantId: spec.id,
      variantLabel: spec.label,
      fullLabel: `Escalar · ${spec.label}`,
      verdict,
      peakTorqueNm,
      powerW,
      energyWh,
      durationS,
      primaryMetric: `Agarre ${gripForceN.toFixed(0)} N · ${peakTorqueNm.toFixed(0)} Nm`,
      secondaryMetric: `Factor ${sf.toFixed(2)}x · ${powerW.toFixed(0)} W`,
      summary: `Agarre ${gripForceN.toFixed(0)} N · Rodilla ${peakTorqueNm.toFixed(0)} Nm`,
      detail: `${overhangDeg > 0 ? '+25° · ' : ''}${verticalSpeedMs.toFixed(2)} m/s · Factor ${sf.toFixed(2)}x`,
      predictedProb: verdict === 'PASS' ? 0.91 : verdict === 'WARN' ? 0.68 : 0.4,
      outcome: verdict === 'ABORT' ? 0 : 1,
      motionParams: { climbSpeedMs: verticalSpeedMs, overhangDeg, intensity: spec.intensity },
    };
  }

  if (action === 'fall') {
    const modeFactor = spec.id === 'lateral' ? 1.24 : spec.id === 'back_tuck' ? 1.08 : 0.92;
    const contactHeightM = spec.id === 'lateral' ? config.heightM * 0.52 : config.heightM * 0.44;
    const impactSpeedMs = Math.sqrt(2 * GRAVITY * contactHeightM * 0.62);
    const padStrokeM = spec.id === 'forward_roll' ? 0.28 : spec.id === 'back_tuck' ? 0.22 : 0.16;
    const peakG = round2(
      1 + ((impactSpeedMs * impactSpeedMs) / (2 * padStrokeM) / GRAVITY) * (modeFactor * 0.62)
    );
    const impactForceN = round1(massKg * GRAVITY * peakG);
    const peakTorqueNm = round1(
      clamp((impactForceN * 0.068) / 1.4, 24, config.qddPeakTorqueNm * 1.12)
    );
    const durationS = spec.id === 'forward_roll' ? 1.35 : spec.id === 'back_tuck' ? 1.1 : 0.95;
    const powerW = round1(massKg * 2.1 * modeFactor + 58 + focW * 0.6);
    const energyWh = round3((powerW * durationS) / 3600);
    const safeLimitG = spec.id === 'lateral' ? 4.4 : 4.8;
    const verdict = peakG <= safeLimitG * 0.8 ? 'PASS' : peakG <= safeLimitG ? 'WARN' : 'ABORT';
    return {
      action,
      variantId: spec.id,
      variantLabel: spec.label,
      fullLabel: `Caer · ${spec.label}`,
      verdict,
      peakTorqueNm,
      powerW,
      energyWh,
      durationS,
      primaryMetric: `Impacto ${peakG.toFixed(2)} G · ${impactForceN.toFixed(0)} N`,
      secondaryMetric: `Disipación ${durationS.toFixed(2)} s`,
      summary: `${peakG.toFixed(2)} G · Amortig. ${peakTorqueNm.toFixed(0)} Nm`,
      detail: `${spec.shortLabel} · ${impactForceN.toFixed(0)} N · ${durationS.toFixed(2)} s`,
      predictedProb: verdict === 'PASS' ? 0.88 : verdict === 'WARN' ? 0.66 : 0.36,
      outcome: verdict === 'ABORT' ? 0 : 1,
      motionParams: { intensity: spec.intensity },
    };
  }

  if (action === 'standup') {
    const modeFactor = spec.id === 'assisted' ? 0.86 : spec.id === 'prone' ? 1.14 : 1.0;
    const riseTimeS = round2(
      clamp(
        (spec.id === 'assisted' ? 1.45 : spec.id === 'prone' ? 2.45 : 2.15) *
          (massKg / 62) *
          (145 / config.qddPeakTorqueNm),
        1.05,
        3.8
      )
    );
    const peakTorqueNm = round1(
      massKg *
        GRAVITY *
        (config.heightM * 0.162) *
        (spec.id === 'assisted' ? 0.78 : spec.id === 'prone' ? 0.68 : 0.61)
    );
    const powerW = round1(
      (massKg * GRAVITY * (config.heightM * 0.42)) / Math.max(0.8, riseTimeS * 0.68) + 64 + focW
    );
    const energyWh = round3((powerW * riseTimeS) / 3600);
    const sf = round2(config.qddPeakTorqueNm / Math.max(1, peakTorqueNm));
    const verdict = sf >= 1.18 && riseTimeS <= 3.1 ? 'PASS' : sf >= 0.92 ? 'WARN' : 'ABORT';
    return {
      action,
      variantId: spec.id,
      variantLabel: spec.label,
      fullLabel: `Levantarse · ${spec.label}`,
      verdict,
      peakTorqueNm,
      powerW,
      energyWh,
      durationS: riseTimeS,
      primaryMetric: `${riseTimeS.toFixed(2)} s · ${peakTorqueNm.toFixed(0)} Nm`,
      secondaryMetric: `Factor ${sf.toFixed(2)}x · ${powerW.toFixed(0)} W`,
      summary: `Tiempo ${riseTimeS.toFixed(2)} s · Cadera ${peakTorqueNm.toFixed(0)} Nm`,
      detail: `${spec.shortLabel} · ${(modeFactor * 100).toFixed(0)}% demanda · Factor ${sf.toFixed(2)}x`,
      predictedProb: verdict === 'PASS' ? 0.92 : verdict === 'WARN' ? 0.7 : 0.38,
      outcome: verdict === 'ABORT' ? 0 : 1,
      motionParams: { intensity: spec.intensity },
    };
  }

  if (action === 'balance') {
    const baseMargin = spec.id === 'unipodal' ? 6.8 : spec.id === 'perturbation' ? 9.4 : 13.5;
    const comPenalty = Math.abs(config.comOffsetM) * (spec.id === 'unipodal' ? 64 : 58);
    const zmpMarginCm = round1(Math.max(1.1, baseMargin - comPenalty));
    const ankleTorqueNm = round1(
      massKg *
        GRAVITY *
        Math.max(
          0.04,
          (spec.id === 'unipodal' ? 0.095 : spec.id === 'perturbation' ? 0.088 : 0.068) +
            Math.abs(config.comOffsetM) * 0.55
        )
    );
    const kneeTorqueNm = round1(
      massKg *
        GRAVITY *
        (config.heightM * 0.165) *
        (spec.id === 'unipodal' ? 0.92 : spec.id === 'perturbation' ? 0.84 : 0.78)
    );
    const powerW = round1(
      massKg * (spec.id === 'unipodal' ? 2.25 : spec.id === 'perturbation' ? 2.45 : 1.65) +
        58 +
        focW * 0.9
    );
    const durationS = 4.0;
    const energyWh = round3((powerW * durationS) / 3600);
    const verdict = zmpMarginCm >= 4.8 ? 'PASS' : zmpMarginCm >= 2.6 ? 'WARN' : 'ABORT';
    return {
      action,
      variantId: spec.id,
      variantLabel: spec.label,
      fullLabel: `Equilibrio · ${spec.label}`,
      verdict,
      peakTorqueNm: kneeTorqueNm,
      powerW,
      energyWh,
      durationS,
      primaryMetric: `ZMP ±${zmpMarginCm.toFixed(1)} cm · ${ankleTorqueNm.toFixed(0)} Nm`,
      secondaryMetric: `CoM ${comM.toFixed(2)} m`,
      summary: `ZMP ±${zmpMarginCm.toFixed(1)} cm · Tobillo ${ankleTorqueNm.toFixed(0)} Nm`,
      detail: `${spec.shortLabel} · CoM ${comM.toFixed(2)} m`,
      predictedProb: verdict === 'PASS' ? 0.94 : verdict === 'WARN' ? 0.72 : 0.4,
      outcome: verdict === 'ABORT' ? 0 : 1,
      motionParams: { intensity: spec.intensity },
    };
  }

  // recover (Empujón / Tropiezo)
  const impulseN = spec.id === 'trip' ? 140 : spec.id === 'push_side' ? 110 : 80;
  const durationS = round2(
    clamp(
      (spec.id === 'trip' ? 0.92 : spec.id === 'push_side' ? 0.76 : 0.62) *
        (massKg / 62) *
        (145 / config.qddPeakTorqueNm),
      0.38,
      1.6
    )
  );
  const stepLengthCm = round1(
    clamp(
      (impulseN / (massKg * GRAVITY)) * config.heightM * 92 + Math.abs(config.comOffsetM) * 90,
      14,
      68
    )
  );
  const peakTorqueNm = round1(impulseN * (config.heightM * 0.48) * 1.18);
  const powerW = round1(peakTorqueNm * 3.1 + 66 + focW);
  const energyWh = round3((powerW * durationS) / 3600);
  const sf = round2(config.qddPeakTorqueNm / Math.max(1, peakTorqueNm));
  const verdict = sf >= 1.08 && stepLengthCm <= 54 ? 'PASS' : sf >= 0.85 ? 'WARN' : 'ABORT';
  return {
    action,
    variantId: spec.id,
    variantLabel: spec.label,
    fullLabel: `Recuperación · ${spec.label}`,
    verdict,
    peakTorqueNm,
    powerW,
    energyWh,
    durationS,
    primaryMetric: `${durationS.toFixed(2)} s · Paso ${stepLengthCm.toFixed(0)} cm`,
    secondaryMetric: `${impulseN} N · ${peakTorqueNm.toFixed(0)} Nm`,
    summary: `Recup. ${durationS.toFixed(2)} s · Paso ${stepLengthCm.toFixed(0)} cm`,
    detail: `${impulseN} N · Factor ${sf.toFixed(2)}x · ${peakTorqueNm.toFixed(0)} Nm`,
    predictedProb: verdict === 'PASS' ? 0.91 : verdict === 'WARN' ? 0.68 : 0.35,
    outcome: verdict === 'ABORT' ? 0 : 1,
    motionParams: { intensity: spec.intensity },
  };
}
