export interface AuditSnapshot {
  schema_version: string;
  generated_at: string;
  summary: {
    total_files: number;
    total_routes: number;
    dashboard_routes: number;
    api_routes: number;
    endpoint_calls_total: number;
    orphan_component_candidates: number;
    unconsumed_api_routes: number;
  };
  routes: Array<{ route: string; file: string; kind: string; is_dashboard: boolean }>;
  unconsumed_api_routes: string[];
  orphan_candidates: string[];
  nodes: Array<{
    file: string;
    bytes: number;
    imported_by_count: number;
    endpoints_consumed: string[];
  }>;
}

export interface BenchmarkCategory {
  id: string;
  label: string;
  weight: number;
  byebut_score: number;
  competitor_scores: Record<string, number>;
  status: string;
  effort_weeks: number;
  impact_score: number;
}

export interface BenchmarksConfig {
  version: string;
  updated_at: string;
  competitors: Array<{ id: string; name: string; segment: string }>;
  categories: BenchmarkCategory[];
  mergers_and_simplifications: Array<{
    id: string;
    title: string;
    targets: string[];
    effort_weeks: number;
    impact_score: number;
    quadrant: string;
  }>;
  innovation_opportunities: Array<{
    id: string;
    title: string;
    effort_weeks: number;
    impact_score: number;
    quadrant: string;
  }>;
  effort_vs_impact_matrix: Array<{
    item_id: string;
    effort_weeks: number;
    impact_score: number;
    quadrant: string;
  }>;
}

export interface CategoryParityRow {
  id: string;
  label: string;
  weight: number;
  declared_score: number;
  wiring_factor: number;
  effective_score: number;
  max_competitor_score: number;
  gap_vs_leader: number;
  competitor_deltas: Record<string, number>;
  status: string;
  effort_weeks: number;
  impact_score: number;
}

export interface CockpitReport {
  generated_at: string;
  snapshot_generated_at: string;
  repo_wiring_health: {
    wiring_ratio: number;
    api_consumption_ratio: number;
    overall_factor: number;
    orphan_candidates: number;
    unconsumed_api_routes: number;
    total_files: number;
    total_routes: number;
    api_routes: number;
    dashboard_routes: number;
  };
  totals: {
    weighted_declared_score: number;
    weighted_effective_score: number;
    parity_index_vs_leaders: number;
    categories_ahead_count: number;
    categories_behind_count: number;
  };
  categories: CategoryParityRow[];
  priority_queue: Array<{
    item_id: string;
    quadrant: string;
    effort_weeks: number;
    impact_score: number;
    roi_ratio: number;
  }>;
  top_unconsumed_apis: string[];
  top_orphan_candidates: string[];
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function buildCockpitReport(
  snapshot: AuditSnapshot,
  benchmarks: BenchmarksConfig
): CockpitReport {
  const totalFiles = Math.max(snapshot.summary.total_files, 1);
  const orphans = snapshot.summary.orphan_component_candidates;
  const wiringRatio = clamp(1 - orphans / totalFiles, 0, 1);

  const apiTotal = snapshot.summary.api_routes;
  const unconsumedApi = snapshot.summary.unconsumed_api_routes;
  const apiConsumptionRatio = apiTotal === 0 ? 1 : clamp(1 - unconsumedApi / apiTotal, 0, 1);

  const overallFactor = clamp(0.55 + 0.25 * wiringRatio + 0.2 * apiConsumptionRatio, 0.55, 1);

  const totalWeight =
    benchmarks.categories.reduce((acc, c) => acc + (c.weight > 0 ? c.weight : 0), 0) || 1;

  let weightedDeclared = 0;
  let weightedEffective = 0;
  let weightedLeader = 0;
  let aheadCount = 0;
  let behindCount = 0;

  const categories: CategoryParityRow[] = benchmarks.categories.map((cat) => {
    const normWeight = cat.weight / totalWeight;
    const declared = clamp(cat.byebut_score, 0, 100);

    let categoryFactor = overallFactor;
    if (cat.id === 'monetization_funnel' && apiTotal > 0 && unconsumedApi > 0) {
      categoryFactor = clamp(categoryFactor * 0.9, 0.5, 1);
    }

    const effective = round1(declared * categoryFactor);
    const compValues = Object.values(cat.competitor_scores ?? {});
    const maxCompetitor = compValues.length ? Math.max(...compValues) : 0;
    const gapVsLeader = round1(effective - maxCompetitor);

    if (gapVsLeader >= 0) aheadCount += 1;
    else behindCount += 1;

    const competitorDeltas: Record<string, number> = {};
    for (const [compId, score] of Object.entries(cat.competitor_scores ?? {})) {
      competitorDeltas[compId] = round1(effective - score);
    }

    weightedDeclared += declared * normWeight;
    weightedEffective += effective * normWeight;
    weightedLeader += maxCompetitor * normWeight;

    return {
      id: cat.id,
      label: cat.label,
      weight: cat.weight,
      declared_score: declared,
      wiring_factor: round1(categoryFactor * 100) / 100,
      effective_score: effective,
      max_competitor_score: maxCompetitor,
      gap_vs_leader: gapVsLeader,
      competitor_deltas: competitorDeltas,
      status: cat.status,
      effort_weeks: cat.effort_weeks,
      impact_score: cat.impact_score,
    };
  });

  const parityIndex =
    weightedLeader === 0 ? 100 : round1((weightedEffective / weightedLeader) * 100);

  const priorityQueue = [...benchmarks.effort_vs_impact_matrix]
    .map((item) => ({
      item_id: item.item_id,
      quadrant: item.quadrant,
      effort_weeks: item.effort_weeks,
      impact_score: item.impact_score,
      roi_ratio: round1(item.impact_score / Math.max(item.effort_weeks, 0.5)),
    }))
    .sort((a, b) => b.roi_ratio - a.roi_ratio);

  return {
    generated_at: new Date().toISOString(),
    snapshot_generated_at: snapshot.generated_at,
    repo_wiring_health: {
      wiring_ratio: round1(wiringRatio * 100),
      api_consumption_ratio: round1(apiConsumptionRatio * 100),
      overall_factor: round1(overallFactor * 100) / 100,
      orphan_candidates: orphans,
      unconsumed_api_routes: unconsumedApi,
      total_files: snapshot.summary.total_files,
      total_routes: snapshot.summary.total_routes,
      api_routes: snapshot.summary.api_routes,
      dashboard_routes: snapshot.summary.dashboard_routes,
    },
    totals: {
      weighted_declared_score: round1(weightedDeclared),
      weighted_effective_score: round1(weightedEffective),
      parity_index_vs_leaders: parityIndex,
      categories_ahead_count: aheadCount,
      categories_behind_count: behindCount,
    },
    categories,
    priority_queue: priorityQueue,
    top_unconsumed_apis: snapshot.unconsumed_api_routes.slice(0, 15),
    top_orphan_candidates: snapshot.orphan_candidates.slice(0, 15),
  };
}
