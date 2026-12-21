export type ChassisMaterialId = 'aluminum7075' | 'titanium' | 'carbon';

export type AvatarAppearance = 'human' | 'mechanical';

export type CameraPreset = 'closeup' | 'full' | 'xray';

export type SimulationAction =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'dance'
  | 'climb'
  | 'fall'
  | 'standup'
  | 'balance'
  | 'recover'
  | 'fault';

export type HealthGateState = 'HEALTHY' | 'DEGRADED';

export interface ChassisMaterialSpec {
  id: ChassisMaterialId;
  label: string;
  shortLabel: string;
  densityFactor: number;
  stiffnessGPa: number;
  thermalDissipation: number;
  armorHex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export const CHASSIS_MATERIALS: Record<ChassisMaterialId, ChassisMaterialSpec> = {
  aluminum7075: {
    id: 'aluminum7075',
    label: 'Aluminio 7075-T6',
    shortLabel: 'Al 7075',
    densityFactor: 0.94,
    stiffnessGPa: 71.7,
    thermalDissipation: 1.18,
    armorHex: '#94a3b8',
    metalness: 0.88,
    roughness: 0.28,
    clearcoat: 0.15,
  },
  titanium: {
    id: 'titanium',
    label: 'Titanio Ti-6Al-4V',
    shortLabel: 'Titanio',
    densityFactor: 1.0,
    stiffnessGPa: 113.8,
    thermalDissipation: 0.96,
    armorHex: '#cbd5e1',
    metalness: 0.94,
    roughness: 0.22,
    clearcoat: 0.25,
  },
  carbon: {
    id: 'carbon',
    label: 'Fibra de Carbono CFRP',
    shortLabel: 'Carbono',
    densityFactor: 0.78,
    stiffnessGPa: 165.0,
    thermalDissipation: 0.86,
    armorHex: '#2c3442',
    metalness: 0.35,
    roughness: 0.34,
    clearcoat: 0.65,
  },
};

export interface RobotConfig {
  heightM: number; // 1.45 - 2.05
  baseWeightKg: number; // 42 - 95 (at titanium baseline)
  comOffsetM: number; // -0.10 to +0.10 relative to nominal center of mass
  chassisMaterial: ChassisMaterialId;
  qddPeakTorqueNm: number; // 80 - 240
  gearRatio: number; // 6 - 9 (e.g. 6:1 to 9:1)
  focFrequencyHz: number; // 1000 - 4000
  batteryCapacityWh: number; // 1200 - 4000
  batteryChargePct: number; // 5 - 100
  ecoMode: boolean;
}

export const DEFAULT_ROBOT_CONFIG: RobotConfig = {
  heightM: 1.78,
  baseWeightKg: 62,
  comOffsetM: 0,
  chassisMaterial: 'titanium',
  qddPeakTorqueNm: 145,
  gearRatio: 7.5,
  focFrequencyHz: 2000,
  batteryCapacityWh: 2200,
  batteryChargePct: 86,
  ecoMode: false,
};

export interface JointThermal {
  id: string;
  label: string;
  tempC: number;
  torqueNm: number;
  loadPct: number;
}

export interface JumpTestResult {
  apexHeightM: number;
  impactG: number;
  kneeTorqueNm: number;
  ankleTorqueNm: number;
  kneeSafetyFactor: number;
  ankleSafetyFactor: number;
  status: 'OPTIMAL' | 'CAUTION' | 'OVERLOAD';
  timestamp: string;
}

export interface WalkTestResult {
  speedMs: number;
  strideHz: number;
  powerW: number;
  mechanicalW: number;
  autonomyMin: number;
  thermalDeltaC: number;
  timestamp: string;
}

export interface EntropyPulse {
  round: number;
  commitHash: string;
  revealValue: string;
  normalized: number;
  timestamp: string;
}

export interface OracleMetrics {
  brierScore: number;
  ece: number;
  samples: number;
  driftStatus: 'STABLE' | 'WATCH' | 'DRIFT';
}

export interface ByeButStackMetrics {
  sidecarP50Ms: number;
  sidecarSweepMs: number;
  sidecarSweepPassed: number;
  sidecarSweepTotal: number;
  sidecarSkewMs: number;
  healthGate: HealthGateState;
  activeFaults: string[];
  oracle: OracleMetrics;
}

export interface ComputedTelemetry {
  effectiveWeightKg: number;
  comHeightM: number;
  comPctHeight: number;
  rotorTorqueNm: number;
  torqueDensityNmKg: number;
  instantPowerW: number;
  idlePowerW: number;
  availableEnergyWh: number;
  autonomyMin: number;
  systemLoadPct: number;
  joints: JointThermal[];
  maxJointTempC: number;
  byeBut: ByeButStackMetrics;
}

const GRAVITY = 9.81;

/** Computes deterministic effective weight factoring chassis material and battery mass. */
export function computeEffectiveWeightKg(config: RobotConfig): number {
  const mat = CHASSIS_MATERIALS[config.chassisMaterial];
  const structuralShare = 0.44;
  const batteryDeltaKg = (config.batteryCapacityWh - 2200) * 0.0042;
  const heightScaleFactor = 0.85 + (config.heightM / 1.78) * 0.15;
  const raw =
    config.baseWeightKg *
      (1 - structuralShare + structuralShare * mat.densityFactor) *
      heightScaleFactor +
    batteryDeltaKg;
  return round2(Math.max(28, raw));
}

/** Computes center of mass height (meters) clamped to anatomically plausible range. */
export function computeCenterOfMassM(config: RobotConfig): number {
  const nominal = config.heightM * 0.545;
  return round2(clamp(nominal + config.comOffsetM, config.heightM * 0.42, config.heightM * 0.68));
}

/** Evaluates ByeBut Health-Gate state based on active critical faults. */
export function evaluateHealthGate(faults: string[]): HealthGateState {
  return faults.length > 0 ? 'DEGRADED' : 'HEALTHY';
}

/** Computes Oracle calibration metrics (Brier Score, ECE, drift). */
export function computeOracleMetrics(
  faults: string[],
  systemLoadPct: number,
  sampleOffset = 0
): OracleMetrics {
  const degraded = faults.length > 0;
  const loadFactor = clamp(systemLoadPct / 100, 0, 1);
  const brierScore = round4(degraded ? 0.148 + loadFactor * 0.042 : 0.041 + loadFactor * 0.018);
  const ece = round4(degraded ? 0.092 + loadFactor * 0.031 : 0.017 + loadFactor * 0.009);
  const driftStatus: OracleMetrics['driftStatus'] = degraded
    ? 'DRIFT'
    : loadFactor > 0.78
      ? 'WATCH'
      : 'STABLE';

  return {
    brierScore,
    ece,
    samples: 14820 + Math.max(0, Math.floor(sampleOffset)),
    driftStatus,
  };
}

/** Computes full live robotics telemetry from config, simulation mode, and active faults. */
export function computeTelemetry(
  config: RobotConfig,
  action: SimulationAction,
  faults: string[] = [],
  sampleOffset = 0
): ComputedTelemetry {
  const mat = CHASSIS_MATERIALS[config.chassisMaterial];
  const effectiveWeightKg = computeEffectiveWeightKg(config);
  const comHeightM = computeCenterOfMassM(config);
  const comPctHeight = round1((comHeightM / config.heightM) * 100);
  const rotorTorqueNm = round2(config.qddPeakTorqueNm / config.gearRatio);
  const torqueDensityNmKg = round2((config.qddPeakTorqueNm * 12) / effectiveWeightKg);

  // Power model (electronics baseline + FOC switching overhead + actuator mechanical demand)
  const focOverheadW = (config.focFrequencyHz / 1000) * 11.5;
  const idleBaseW = 46 + focOverheadW + effectiveWeightKg * 0.34;
  const ecoMultiplier = config.ecoMode ? 0.74 : 1.0;

  let actionMultiplier = 1.0;
  let loadBasePct = 18;
  if (action === 'walk') {
    actionMultiplier = 3.1 + (config.gearRatio < 7 ? 0.25 : 0);
    loadBasePct = 62;
  } else if (action === 'jump') {
    actionMultiplier = 6.2;
    loadBasePct = 92;
  } else if (action === 'dance') {
    actionMultiplier = 2.65;
    loadBasePct = 54;
  } else if (action === 'climb') {
    actionMultiplier = 4.55 + (config.gearRatio < 7 ? 0.35 : 0);
    loadBasePct = 82;
  } else if (action === 'fall') {
    actionMultiplier = 1.85;
    loadBasePct = 68;
  } else if (action === 'standup') {
    actionMultiplier = 4.2;
    loadBasePct = 79;
  } else if (action === 'balance') {
    actionMultiplier = 2.15;
    loadBasePct = 44;
  } else if (action === 'recover') {
    actionMultiplier = 4.85;
    loadBasePct = 86;
  } else if (action === 'fault') {
    actionMultiplier = 0.42; // Safe-stop hold / standby sensors only
    loadBasePct = 8;
  }

  const instantPowerW = round1(Math.max(24, idleBaseW * actionMultiplier * ecoMultiplier));
  const availableEnergyWh = round1(
    config.batteryCapacityWh * (clamp(config.batteryChargePct, 0, 100) / 100)
  );
  const autonomyMin = round1((availableEnergyWh / instantPowerW) * 60);

  const systemLoadPct = Math.round(
    clamp(
      loadBasePct *
        (effectiveWeightKg / 62) *
        (config.ecoMode ? 0.85 : 1.0) *
        (1 + (config.focFrequencyHz - 2000) / 14000),
      5,
      100
    )
  );

  // Joint thermal & torque distribution
  const ambientC = 24;
  const dissipationFactor = 1 / mat.thermalDissipation;
  const loadRatio = systemLoadPct / 100;
  const focHeat = (config.focFrequencyHz - 1000) * 0.0022;
  const jointProfiles: Array<{ id: string; label: string; factor: number; torqueShare: number }> = [
    { id: 'hip', label: 'Cadera (QDD)', factor: 1.02, torqueShare: 0.78 },
    { id: 'knee', label: 'Rodilla (QDD)', factor: 1.18, torqueShare: 0.96 },
    { id: 'ankle', label: 'Tobillo (QDD)', factor: 0.88, torqueShare: 0.62 },
    { id: 'shoulder', label: 'Hombro', factor: 0.64, torqueShare: 0.36 },
    { id: 'elbow', label: 'Codo', factor: 0.52, torqueShare: 0.24 },
    { id: 'neck', label: 'Cuello / Visor', factor: 0.46, torqueShare: 0.12 },
  ];

  const joints: JointThermal[] = jointProfiles.map((p) => {
    const tempRise =
      (loadRatio * 29 * p.factor + focHeat) * dissipationFactor * (action === 'fault' ? 0.45 : 1);
    const torqueNm = round1(
      action === 'fault' ? 0 : config.qddPeakTorqueNm * loadRatio * p.torqueShare
    );
    return {
      id: p.id,
      label: p.label,
      tempC: round1(ambientC + tempRise),
      torqueNm,
      loadPct: Math.round(clamp(loadRatio * p.factor * 100, action === 'fault' ? 0 : 6, 100)),
    };
  });

  const maxJointTempC = round1(Math.max(...joints.map((j) => j.tempC)));
  const healthGate = evaluateHealthGate(faults);
  const oracle = computeOracleMetrics(faults, systemLoadPct, sampleOffset);

  const byeBut: ByeButStackMetrics = {
    sidecarP50Ms:
      healthGate === 'DEGRADED' ? 9 : round1(1.4 + (config.focFrequencyHz > 2800 ? 0.6 : 0)),
    sidecarSweepMs: healthGate === 'DEGRADED' ? 84 : 31,
    sidecarSweepPassed: healthGate === 'DEGRADED' ? 7 : 10,
    sidecarSweepTotal: 10,
    sidecarSkewMs: healthGate === 'DEGRADED' ? 19 : 4,
    healthGate,
    activeFaults: [...faults],
    oracle,
  };

  return {
    effectiveWeightKg,
    comHeightM,
    comPctHeight,
    rotorTorqueNm,
    torqueDensityNmKg,
    instantPowerW,
    idlePowerW: round1(idleBaseW * ecoMultiplier),
    availableEnergyWh,
    autonomyMin,
    systemLoadPct,
    joints,
    maxJointTempC,
    byeBut,
  };
}

/** Runs the jump/impact structural & actuator torque calculation. */
export function computeJumpTest(config: RobotConfig): JumpTestResult {
  const mat = CHASSIS_MATERIALS[config.chassisMaterial];
  const massKg = computeEffectiveWeightKg(config);
  const apexHeightM = round2(
    clamp(0.46 * (config.qddPeakTorqueNm / 145) * (62 / massKg), 0.18, 0.72)
  );
  const impactVelocityMs = Math.sqrt(2 * GRAVITY * apexHeightM);
  // Stiffer chassis absorbs slightly sharper peak deceleration if suspension travel is constant
  const decelTravelM = 0.24 * (1.06 - (mat.stiffnessGPa - 70) / 1400);
  const impactDecelMs2 = (impactVelocityMs * impactVelocityMs) / (2 * decelTravelM);
  const impactG = round2(1 + impactDecelMs2 / GRAVITY);

  // Dynamic peak torque split between 2 legs with moment arms proportional to height
  const perLegForceN = (massKg * GRAVITY * impactG) / 2;
  const thighLeverM = config.heightM * 0.245;
  const shinLeverM = config.heightM * 0.235;
  const ankleLeverM = config.heightM * 0.088;

  const kneeTorqueNm = round1(perLegForceN * Math.sin(0.44) * thighLeverM * 0.56);
  const ankleTorqueNm = round1(perLegForceN * ankleLeverM * 0.72 + shinLeverM * 12);

  const kneeSafetyFactor = round2(config.qddPeakTorqueNm / Math.max(1, kneeTorqueNm));
  const ankleSafetyFactor = round2(config.qddPeakTorqueNm / Math.max(1, ankleTorqueNm));

  const minFactor = Math.min(kneeSafetyFactor, ankleSafetyFactor);
  const status: JumpTestResult['status'] =
    minFactor >= 1.25 ? 'OPTIMAL' : minFactor >= 0.95 ? 'CAUTION' : 'OVERLOAD';

  return {
    apexHeightM,
    impactG,
    kneeTorqueNm,
    ankleTorqueNm,
    kneeSafetyFactor,
    ankleSafetyFactor,
    status,
    timestamp: new Date().toLocaleTimeString('es-AR', { hour12: false }),
  };
}

/** Runs the brisk walk cycle power and kinematics calculation. */
export function computeWalkTest(config: RobotConfig, speedMs = 1.95): WalkTestResult {
  const massKg = computeEffectiveWeightKg(config);
  const legLengthM = config.heightM * 0.52;
  const strideHz = round2(clamp(speedMs / (legLengthM * 1.15), 0.9, 3.2));
  const costOfTransport = config.ecoMode ? 0.48 : 0.62;
  const mechanicalW = round1(massKg * GRAVITY * speedMs * costOfTransport * 0.42);
  const driveEfficiency = 0.72 + (config.gearRatio >= 7 && config.gearRatio <= 8.5 ? 0.05 : 0);
  const electronicsW = 54 + (config.focFrequencyHz / 1000) * 10;
  const powerW = round1(mechanicalW / driveEfficiency + electronicsW);
  const availableWh = config.batteryCapacityWh * (config.batteryChargePct / 100);
  const autonomyMin = round1((availableWh / powerW) * 60);
  const thermalDeltaC = round1(
    (powerW / (massKg * 2.3)) * (1 / CHASSIS_MATERIALS[config.chassisMaterial].thermalDissipation)
  );

  return {
    speedMs,
    strideHz,
    powerW,
    mechanicalW,
    autonomyMin,
    thermalDeltaC,
    timestamp: new Date().toLocaleTimeString('es-AR', { hour12: false }),
  };
}

/** Pure deterministic hex hash helper (commit-reveal Entropy Beacon pulse). */
function fnvHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((h1 << 5) >>> 0);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const a = (h1 >>> 0).toString(16).padStart(8, '0');
  const b = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${a}${b}`;
}

export function generateEntropyBeaconPulse(round: number, salt = 'byebut-beacon'): EntropyPulse {
  const revealSeed = `${salt}:${round}:${Math.sin(round * 12.9898).toFixed(6)}`;
  const revealValue = fnvHex(revealSeed);
  const commitHash = fnvHex(`commit:${revealValue}`);
  const intVal = parseInt(revealValue.slice(0, 6), 16);
  const normalized = round4(intVal / 0xffffff);

  return {
    round,
    commitHash: `${commitHash.slice(0, 8)}…${commitHash.slice(-4)}`,
    revealValue: revealValue.slice(0, 8),
    normalized,
    timestamp: new Date().toLocaleTimeString('es-AR', { hour12: false }),
  };
}

/** Calculates a smooth speech lip-sync amplitude envelope for a given elapsed time and text. */
export function computeLipSyncAmplitude(text: string, progress01: number): number {
  if (!text || progress01 <= 0 || progress01 >= 1) return 0;
  const idx = Math.min(text.length - 1, Math.floor(progress01 * text.length));
  const ch = text[idx].toLowerCase();
  if (' ,.;:!?'.includes(ch)) return 0.08;
  const isOpenVowel = 'aeoáéó'.includes(ch);
  const isMidVowel = 'iuíú'.includes(ch);
  const carrier = Math.abs(Math.sin(progress01 * text.length * 1.9));
  const base = isOpenVowel ? 0.92 : isMidVowel ? 0.62 : 0.36;
  return round2(clamp(base * (0.55 + 0.45 * carrier), 0, 1));
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
