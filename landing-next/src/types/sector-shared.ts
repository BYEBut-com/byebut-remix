/**
 * Tipos compartidos para todos los sectores de ByeBut
 * Coherencia total entre family, enterprise, school, government, healthcare, eco timing (casino), retail, office
 */

// ============================================
// SECTORS
// ============================================
export type Sector =
  'family' | 'enterprise' | 'school' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

export const SECTORS: Sector[] = [
  'family',
  'enterprise',
  'school',
  'government',
  'healthcare',
  'casino',
  'retail',
  'office',
];

export const SECTOR_LABELS: Record<Sector, string> = {
  family: 'Familia',
  enterprise: 'Empresa',
  school: 'Escuela',
  government: 'Gobierno',
  healthcare: 'Salud',
  casino: 'Eco Timing',
  retail: 'Retail',
  office: 'Oficina',
};

export const SECTOR_COLORS: Record<Sector, { primary: string; secondary: string; accent: string }> =
  {
    family: { primary: '#9333ea', secondary: '#7c3aed', accent: '#a855f7' },
    enterprise: { primary: '#2563eb', secondary: '#1d4ed8', accent: '#3b82f6' },
    school: { primary: '#0891b2', secondary: '#0e7490', accent: '#06b6d4' },
    government: { primary: '#059669', secondary: '#047857', accent: '#10b981' },
    healthcare: { primary: '#dc2626', secondary: '#b91c1c', accent: '#ef4444' },
    casino: { primary: '#a855f7', secondary: '#9333ea', accent: '#c084fc' },
    retail: { primary: '#ea580c', secondary: '#c2410c', accent: '#f97316' },
    office: { primary: '#4f46e5', secondary: '#4338ca', accent: '#6366f1' },
  };

// ============================================
// ENERGY METRICS (Presente en TODOS los sectores)
// ============================================
export interface EnergyMetrics {
  kwhSaved: number;
  co2Avoided: number;
  costSavings: number;
}

export const DEFAULT_ENERGY_METRICS: EnergyMetrics = {
  kwhSaved: 0,
  co2Avoided: 0,
  costSavings: 0,
};

// ============================================
// ESG METRICS (Presente en 7/8 sectores)
// ============================================
export interface ESGMetrics {
  score: number;
  carbonFootprint: number;
  complianceStatus: 'compliant' | 'non-compliant' | 'pending' | 'certified';
}

export const DEFAULT_ESG_METRICS: ESGMetrics = {
  score: 0,
  carbonFootprint: 0,
  complianceStatus: 'pending',
};

// ============================================
// WELLBEING METRICS (Variantes por sector)
// ============================================
export interface WellbeingMetrics {
  score: number;
  engagement?: number;
  satisfaction?: number;
  sleepQuality?: number; // family
  focusTime?: number; // enterprise, school, office
  mentalHealthTrend?: number; // government
  recoveryRate?: number; // healthcare
}

export const DEFAULT_WELLBEING_METRICS: WellbeingMetrics = {
  score: 0,
};

// ============================================
// PRODUCTIVITY METRICS (Enterprise, Retail, Office)
// ============================================
export interface ProductivityMetrics {
  productivityScore: number;
  focusTime?: number;
  topPerformers?: number;
  distractedTime?: number;
  salesPerStaffHour?: number; // retail
}

export const DEFAULT_PRODUCTIVITY_METRICS: ProductivityMetrics = {
  productivityScore: 0,
};

// ============================================
// DEVICE MANAGEMENT (Presente en 6/8 sectores)
// ============================================
export interface DeviceMetrics {
  totalDevices?: number;
  devicesOnline?: number;
  devicesOffline?: number;
  status?: 'active' | 'inactive' | 'offline';
  energyUsage?: number;
  maintenanceAlerts?: number;
}

export const DEFAULT_DEVICE_METRICS: DeviceMetrics = {};

// ============================================
// CARBON CERTIFICATE (Presente en 3/8 sectores)
// ============================================
export interface CarbonCertificate {
  eligible: boolean;
  certificateId?: string;
  downloadUrl?: string;
}

export const DEFAULT_CARBON_CERTIFICATE: CarbonCertificate = {
  eligible: false,
};

// ============================================
// SECTOR-SPECIFIC DATA STRUCTURES
// ============================================
export interface FamilyData {
  devices: Array<{
    id: number;
    name: string;
    status: 'online' | 'offline';
    screenTime: number;
    limit: number;
    curfew: string;
  }>;
  energySavings: EnergyMetrics;
  familyWellbeing: {
    sleepQuality: number;
    studyTime: number;
    digitalWellbeingScore: number;
  };
  carbonCertificate: CarbonCertificate;
}

export interface EnterpriseData {
  burnout: {
    score: number;
    wellbeingScore: number;
    turnoverRate: number;
    burnoutRiskAlerts: number;
  };
  esg: ESGMetrics;
  energy: EnergyMetrics;
  productivity: ProductivityMetrics;
  team: {
    departments: string[];
    engagement: number;
    nps: number;
  };
  carbonCertificate: CarbonCertificate;
  billing: {
    plan: string;
    seatsUsed: number;
    seatsAllocated: number;
    nextBillingDate: string;
  };
}

export interface SchoolData {
  studentWellbeing: {
    focusScore: number;
    screenTimeVsStudy: number;
    curfewCompliance: number;
  };
  classAnalytics: {
    gradeBreakdown: string[];
    topPerformers: number;
    studentsNeedingAttention: number;
  };
  parentEngagement: {
    activeUsers: number;
    messagesSent: number;
    parentSatisfaction: number;
  };
  energySavings: EnergyMetrics;
  esgReporting: ESGMetrics;
  deviceManagement: DeviceMetrics;
  teacherDashboard: {
    teacherActivity: number;
    classReports: number;
    messagesToParents: number;
  };
}

export interface GovernmentData {
  publicHealth: {
    communityWellbeing: number;
    mentalHealthTrend: number;
    interventionEffectiveness: number;
  };
  esg: ESGMetrics;
  publicDashboard: {
    communityImpact: number;
    transparencyScore: number;
    publicEngagement: number;
  };
  energy: EnergyMetrics;
  programAnalytics: {
    digitalWellbeingParticipation: number;
    mentalHealthSuccessRate: number;
    communityFeedback: number;
  };
  compliance: {
    regulatoryCompliance: number;
    auditLogs: number;
    certificationStatus: string;
  };
}

export interface HealthcareData {
  patientWellbeing: {
    patientSatisfaction: number;
    recoveryRate: number;
    digitalHygieneCompliance: number;
  };
  staffBurnout: {
    staffWellbeingScore: number;
    turnoverRate: number;
    burnoutRiskAlerts: number;
  };
  esg: ESGMetrics;
  energy: EnergyMetrics;
  deviceManagement: DeviceMetrics;
  patientAnalytics: {
    departmentBreakdown: string[];
    patientFeedback: number;
    recoveryTrends: number;
  };
}

export interface CasinoData {
  energy: EnergyMetrics;
  eco_dimming: {
    current_level: number;
    schedule_status: string;
    compliance_status: string;
  };
  regulatory: {
    compliance_score: number;
    audit_logs: number;
    certificate_status: string;
  };
  machine_analytics: {
    energy_per_machine: number;
    top_consumers: number;
    maintenance_alerts: number;
  };
  player_experience: {
    lighting_quality: number;
    player_feedback: number;
    optimization_suggestions: number;
  };
  energy_forecast: {
    predicted_usage: number;
    cost_forecast: number;
    optimization_opportunities: number;
  };
}

export interface RetailData {
  staffProductivity: ProductivityMetrics;
  energy: EnergyMetrics;
  esg: ESGMetrics;
  staffAnalytics: {
    departmentBreakdown: string[];
    employeeEngagement: number;
    turnoverRate: number;
  };
  deviceManagement: DeviceMetrics;
  performanceMetrics: {
    salesPerStaffHour: number;
    customerSatisfaction: number;
    laborCostTrends: number;
  };
}

export interface OfficeData {
  staffProductivity: ProductivityMetrics;
  burnoutReduction: {
    employeeWellbeing: number;
    turnoverRate: number;
    burnoutRiskAlerts: number;
  };
  energy: EnergyMetrics;
  esg: ESGMetrics;
  hybridWork: {
    officeVsRemote: number;
    meetingEffectiveness: number;
    collaborationScore: number;
  };
  spaceUtilization: {
    deskUsage: number;
    meetingRoomUsage: number;
    energyPerSqFt: number;
  };
}

// ============================================
// UNION TYPE FOR ALL SECTOR DATA
// ============================================
export type SectorData =
  | FamilyData
  | EnterpriseData
  | SchoolData
  | GovernmentData
  | HealthcareData
  | CasinoData
  | RetailData
  | OfficeData;

// ============================================
// DASHBOARD CONFIG BY SECTOR
// ============================================
export interface DashboardConfig {
  sector: Sector;
  title: string;
  subtitle: string;
  features: string[];
  primaryColor: string;
  secondaryColor: string;
}

export const DASHBOARD_CONFIGS: Record<Sector, DashboardConfig> = {
  family: {
    sector: 'family',
    title: 'Dashboard Familiar',
    subtitle: 'Control de dispositivos + wellbeing + energía',
    features: ['Dispositivos', 'Ahorro Energético', 'Bienestar Familiar', 'Certificado Carbono'],
    primaryColor: SECTOR_COLORS.family.primary,
    secondaryColor: SECTOR_COLORS.family.secondary,
  },
  enterprise: {
    sector: 'enterprise',
    title: 'Dashboard Enterprise',
    subtitle: 'Burnout reduction + ESG automation + energy savings',
    features: [
      'Burnout Reduction',
      'ESG Reporting',
      'Energy Savings',
      'Productivity',
      'Team Analytics',
    ],
    primaryColor: SECTOR_COLORS.enterprise.primary,
    secondaryColor: SECTOR_COLORS.enterprise.secondary,
  },
  school: {
    sector: 'school',
    title: 'Dashboard Schools',
    subtitle: 'Wellbeing estudiantil + parent engagement + ESG reporting',
    features: [
      'Student Wellbeing',
      'Class Analytics',
      'Parent Engagement',
      'Energy Savings',
      'ESG Reporting',
    ],
    primaryColor: SECTOR_COLORS.school.primary,
    secondaryColor: SECTOR_COLORS.school.secondary,
  },
  government: {
    sector: 'government',
    title: 'Dashboard Government',
    subtitle: 'Public health + ESG compliance + transparency',
    features: [
      'Public Health',
      'ESG Reporting',
      'Public Dashboard',
      'Energy Savings',
      'Program Analytics',
    ],
    primaryColor: SECTOR_COLORS.government.primary,
    secondaryColor: SECTOR_COLORS.government.secondary,
  },
  healthcare: {
    sector: 'healthcare',
    title: 'Dashboard Healthcare',
    subtitle: 'Patient wellbeing + staff burnout + ESG compliance',
    features: [
      'Patient Wellbeing',
      'Staff Burnout',
      'ESG Reporting',
      'Energy Savings',
      'Device Management',
    ],
    primaryColor: SECTOR_COLORS.healthcare.primary,
    secondaryColor: SECTOR_COLORS.healthcare.secondary,
  },
  casino: {
    sector: 'casino',
    title: 'Eco Timing Dashboard',
    subtitle: 'Energy · Eco-Dimming · Compliance · Customer Experience',
    features: [
      'Energy Savings',
      'Eco-Dimming',
      'Regulatory Compliance',
      'Display Analytics',
      'Customer Experience',
    ],
    primaryColor: SECTOR_COLORS.casino.primary,
    secondaryColor: SECTOR_COLORS.casino.secondary,
  },
  retail: {
    sector: 'retail',
    title: 'Dashboard Retail',
    subtitle: 'Staff productivity + energy efficiency + ESG compliance',
    features: [
      'Staff Productivity',
      'Energy Savings',
      'ESG Reporting',
      'Staff Analytics',
      'Device Management',
    ],
    primaryColor: SECTOR_COLORS.retail.primary,
    secondaryColor: SECTOR_COLORS.retail.secondary,
  },
  office: {
    sector: 'office',
    title: 'Dashboard Office',
    subtitle: 'Staff productivity + burnout reduction + energy efficiency',
    features: [
      'Staff Productivity',
      'Burnout Reduction',
      'Energy Savings',
      'ESG Reporting',
      'Hybrid Work',
    ],
    primaryColor: SECTOR_COLORS.office.primary,
    secondaryColor: SECTOR_COLORS.office.secondary,
  },
};
