/**
 * Energy Discovery Lab - TypeScript Types
 * Matches Rust ApiResponse<T> shape and all request/response schemas
 */

export enum EnergyType {
  Solar = 'Solar',
  Wind = 'Wind',
  Geothermal = 'Geothermal',
  Hydrogen = 'Hydrogen',
  Fusion = 'Fusion',
  Quantum = 'Quantum',
  Biological = 'Biological',
  Gravitational = 'Gravitational',
  Vacuum = 'Vacuum',
  Kinetic = 'Kinetic',
}

export interface MaterialStructure {
  name: string;
  formula: string;
  atoms: number;
  energy_level: number;
}

export interface AnalysisResult {
  total_energy: number;
  stability: number;
  quantum_effects: number;
  feasibility: number;
  analysis_time_ms: number;
}

export interface SimulationParams {
  temperature: number;
  pressure: number;
  iterations: number;
}

export interface EnergyDiscovery {
  id: string;
  energy_type: EnergyType | string;
  efficiency: number;
  power_density: number;
  cost_per_kwh: number;
  environmental_impact: number;
  confidence: number;
  timestamp: string;
}

export interface CodeEnergyResult {
  total_energy_joules: number;
  discoveries: EnergyDiscovery[];
  conversion_efficiency: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: string | null;
  timestamp: string;
}

// Request types
export interface AnalyzeMolecularRequest {
  name: string;
  formula: string;
  atoms: number;
  energy_level: number;
}

export interface SimulatePhysicsRequest {
  temperature: number;
  pressure: number;
  iterations: number;
  material_count: number;
}

export interface CodeToEnergyRequest {
  code: string;
}

export interface BatchSimulateRequest {
  materials: MaterialStructure[];
  params: SimulationParams;
}

export interface BatchSimulationResult {
  material_name: string;
  result: AnalysisResult;
  execution_time_ms: number;
}

export interface BatchSimulateResponse {
  results: BatchSimulationResult[];
  total_execution_time_ms: number;
}

export interface ListDiscoveriesResponse {
  discoveries: EnergyDiscovery[];
  total: number;
}

export interface EsgCertificate {
  certificate_id: string;
  discoveries: EnergyDiscovery[];
  total_carbon_offset_kg: number;
  verification_hash: string;
  issued_at: string;
}

export interface ExportEsgRequest {
  discovery_ids: string[];
  format: 'json' | 'certificate' | 'merkle';
}

export interface ExportEsgResponse {
  certificate: EsgCertificate;
  merkle_root: string;
  exported_at: string;
}
