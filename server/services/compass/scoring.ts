/**
 * Scoring determinista del ByeBut Compass — 4 campos, 0-100 c/u.
 *
 * Cada campo se compone de FieldSignal con peso; el score es un
 * promedio ponderado de contribuciones 0-100. TODO es auditable:
 * cada signal lleva fuente y estado. Sin LLM — el razonamiento
 * narrativo queda para una iteración futura.
 *
 * Umbrales de status:
 *   healthy  ≥ 80 · degraded 40-79 · critical < 40 · unknown sin datos
 */

import type {
  CompassField,
  FieldId,
  FieldSignal,
  Gap,
  NetworkSnapshot,
  ServiceNode,
} from './types.js';

// ─── Helpers ───────────────────────────────────────────────────────────

const FIELD_META: Record<FieldId, { label: string }> = {
  connect: { label: 'Conectar actores y escalas' },
  community: { label: 'Comunidad de la red' },
  coproduce: { label: 'Co-producción' },
  innovate: { label: 'Innovación en la red' },
};

function sig(
  key: string,
  label: string,
  value: FieldSignal['value'],
  status: FieldSignal['status'],
  source: string,
  weight = 1
): FieldSignal {
  return { key, label, value, status, source, weight };
}

function scoreField(id: FieldId, signals: FieldSignal[]): CompassField {
  const usable = signals.filter((s) => s.status !== 'unknown');
  if (usable.length === 0) {
    return { id, label: FIELD_META[id].label, score: 0, status: 'unknown', signals };
  }
  let wsum = 0;
  let acc = 0;
  for (const s of usable) {
    const w = s.weight ?? 1;
    const contrib =
      s.status === 'ok'
        ? 100
        : s.status === 'degraded'
          ? 55
          : s.status === 'asleep'
            ? 70 // dormido no es falla — penalización leve
            : s.status === 'down'
              ? 0
              : 50;
    acc += contrib * w;
    wsum += w;
  }
  const score = Math.round(acc / wsum);
  const status =
    score >= 80 ? 'healthy' : score >= 40 ? 'degraded' : score > 0 ? 'critical' : 'unknown';
  return { id, label: FIELD_META[id].label, score, status, signals };
}

function isErr(v: unknown): boolean {
  return (
    typeof v === 'object' &&
    v !== null &&
    'error' in (v as Record<string, unknown>) &&
    !(v as Record<string, unknown>).ok
  );
}

function errMsg(v: unknown): string {
  return isErr(v) ? String((v as Record<string, unknown>).error) : '';
}

// ─── Connect (Conectar actores y escalas) ─────────────────────────────

function scoreConnect(snap: NetworkSnapshot): CompassField {
  const signals: FieldSignal[] = [];
  const dev = snap.swarm_dev as Record<string, any>;

  // Servicios: cada uno aporta por estado.
  const down = snap.services.filter((s) => s.state === 'down');
  const asleep = snap.services.filter((s) => s.state === 'asleep');
  const waking = snap.services.filter((s) => s.state === 'waking');
  const edge = snap.services.filter((s) => s.role === 'edge' || s.role === 'brain');
  const edgeDown = edge.filter((s) => s.state === 'down');

  signals.push(
    sig(
      'services_up_ratio',
      'Servicios arriba (excluye dormidos)',
      `${snap.services.length - down.length - asleep.length}/${snap.services.length}`,
      down.length === 0 ? 'ok' : edgeDown.length > 0 ? 'down' : 'degraded',
      'power/status + /health probes',
      3
    ),
    sig(
      'edge_alive',
      'Borde+cerebro nunca duermen (express/landing/:8084/ws)',
      edgeDown.length === 0 ? 'all up' : edgeDown.map((s) => s.service).join(','),
      edgeDown.length === 0 ? 'ok' : 'down',
      'health probes :3100/:3102/:8084/:8085',
      3
    ),
    sig(
      'asleep_expected',
      'Servicios dormidos por governor (no es falla)',
      asleep.map((s) => s.service).join(', ') || 'ninguno',
      asleep.length > 0 ? 'asleep' : 'ok',
      'power/status?probe=0',
      1
    ),
    sig(
      'waking',
      'Servicios despertando',
      waking.length,
      waking.length > 0 ? 'degraded' : 'ok',
      'power/status',
      1
    )
  );

  // Infra
  for (const n of snap.infra) {
    signals.push(
      sig(
        `infra_${n.name}`,
        `Infra ${n.name}`,
        n.latency_ms ? `${n.latency_ms}ms` : n.status,
        n.status,
        'probe directo',
        1
      )
    );
  }

  // Swarm dev reachability
  const devOk = !isErr(dev.verdict) && !isErr(dev.capacity);
  signals.push(
    sig(
      'swarm_dev_reachable',
      'Swarm dev :8084 alcanzable',
      isErr(dev.verdict) ? errMsg(dev.verdict) : 'ok',
      devOk ? 'ok' : 'down',
      ':8084 /verdict + /capacity',
      3
    )
  );

  // Swarm producto
  const prod = snap.swarm_product as Record<string, any>;
  const prodOk = !isErr(prod.status);
  signals.push(
    sig(
      'swarm_product_reachable',
      'Swarm producto :8080 alcanzable',
      isErr(prod.status) ? errMsg(prod.status) : 'ok',
      prodOk ? 'ok' : prod.status?.error ? 'down' : 'unknown',
      ':8080 /api/swarm/status',
      1
    )
  );

  // Prediction
  const pred = snap.prediction as Record<string, any>;
  signals.push(
    sig(
      'prediction_reachable',
      'Prediction :8087 alcanzable',
      isErr(pred.live) ? errMsg(pred.live) : 'ok',
      isErr(pred.live) ? 'down' : 'ok',
      ':8087 /live',
      1
    )
  );

  // Wiring audit gaps (solo si hay reporte fresco)
  const wiring = snap.wiring as Record<string, any>;
  if (wiring && !wiring.deferred && !wiring.error && wiring.summary) {
    const s = wiring.summary as Record<string, number>;
    const orphans = (s.orphan_routes ?? s.orphans ?? 0) as number;
    const unproxied = (s.unproxied ?? 0) as number;
    const gapTotal = orphans + unproxied;
    signals.push(
      sig(
        'wiring_gaps',
        'Gaps de wiring estático (huérfanos+sin proxy)',
        gapTotal,
        gapTotal === 0 ? 'ok' : gapTotal < 10 ? 'degraded' : 'down',
        'wiring-audit summary',
        2
      )
    );
  }

  // La Aduana (:4040) — sensor del tráfico proxied. Métricas vivas del
  // gateway (Fase 0+): si el tráfico real pasa por ahí, esto es la señal
  // más rica del sistema. blocked_by_guardian > 0 = filtro actuando.
  const gw = snap.gateway as Record<string, any> | undefined;
  const gwMetrics = gw?.metrics as Record<string, any> | undefined;
  if (gwMetrics && !gwMetrics.error && typeof gwMetrics.total_requests === 'number') {
    const total = gwMetrics.total_requests as number;
    const blocked = (gwMetrics.blocked_by_guardian ?? 0) as number;
    const unmapped = (gwMetrics.unmapped_requests ?? 0) as number;
    signals.push(
      sig(
        'aduana_traffic',
        'Aduana: requests observados en ventana',
        total,
        total > 0 ? 'ok' : 'unknown',
        ':4040 /api/v1/gateway/metrics',
        2
      ),
      sig(
        'aduana_guardian',
        'Aduana: bloqueos GUARDIAN + rutas sin mapear',
        `blocked=${blocked} unmapped=${unmapped} enforce=${gwMetrics.enforce_mode ?? '?'}`,
        blocked > 0 ? 'degraded' : 'ok',
        ':4040 metrics (blocked_by_guardian/unmapped)',
        1
      )
    );
  } else {
    signals.push(
      sig(
        'aduana_traffic',
        'Aduana: métricas de tráfico',
        gw?.error ? String(gw.error) : 'sin datos',
        'unknown',
        ':4040 /api/v1/gateway/metrics',
        1
      )
    );
  }

  // Escuadra (square): conformidad estructural — docs↔código↔contratos↔config.
  const square = snap.square as Record<string, any> | undefined;
  if (square && !square.error && !square.missing && typeof square.squareness === 'number') {
    const sq = square.squareness as number;
    signals.push(
      sig(
        'square_score',
        'Escuadra: conformidad estructural (squareness)',
        `${sq}/100 (${square.status ?? '?'})`,
        sq >= 80 ? 'ok' : sq >= 50 ? 'degraded' : 'down',
        '.agents/data/square/state-latest.json',
        2
      )
    );

    // Tendencia de la escuadra: squareness cayendo es peor que uno
    // estático — el forecast de la Escuadra lo hace visible.
    const fStatus = square.forecast_status as string | undefined;
    const fDelta = square.squareness_delta as number | null | undefined;
    if (fStatus && fStatus !== 'insufficient_data') {
      signals.push(
        sig(
          'square_trend',
          'Escuadra: tendencia de squareness (forecast)',
          fDelta !== null && fDelta !== undefined
            ? `delta ${fDelta > 0 ? '+' : ''}${fDelta} en 24 sweeps`
            : fStatus,
          fStatus === 'degrading' ? 'degraded' : fStatus === 'improving' ? 'ok' : 'unknown',
          '.agents/data/square/history.jsonl',
          1
        )
      );
    }
  }

  return scoreField('connect', signals);
}

// ─── Community (Comunidad de la red) ──────────────────────────────────

function scoreCommunity(snap: NetworkSnapshot): CompassField {
  const signals: FieldSignal[] = [];
  const dev = snap.swarm_dev as Record<string, any>;
  const repo = snap.repo as Record<string, any>;

  const battery = repo.battery as Record<string, unknown> | undefined;
  const events = repo.events_today as Record<string, unknown> | undefined;
  const missions = repo.missions as Record<string, unknown> | undefined;
  const duoTraces = repo.duo_traces as Record<string, unknown> | undefined;

  // Battery: records no se cuentan en sweep (caro) — usamos files+bytes
  // y el mtime más nuevo como señal de actividad.
  if (battery && !battery.error) {
    const newest = battery.newest_mtime ? Date.parse(String(battery.newest_mtime)) : 0;
    const ageH = newest ? (Date.now() - newest) / 3_600_000 : Infinity;
    signals.push(
      sig(
        'battery_files',
        'Archivos battery canónica',
        battery.total_files as number,
        (battery.total_files as number) > 0 ? 'ok' : 'down',
        '.agents/training/**/*.jsonl',
        2
      ),
      sig(
        'battery_freshness',
        'Battery — horas desde último write',
        Number.isFinite(ageH) ? `${Math.round(ageH)}h` : 'nunca',
        ageH < 24 ? 'ok' : ageH < 72 ? 'degraded' : 'down',
        'mtime más reciente',
        2
      )
    );
  } else {
    signals.push(sig('battery', 'Battery canónica', 'error', 'unknown', 'batteryStats', 2));
  }

  // Event stream de hoy — actividad del observer. La frescura
  // (mtime del archivo) distingue "observer caído" de "día sin eventos":
  // si el archivo existe pero lleva >10min sin writes, el observer
  // probablemente murió (solo escribe cuando hay hooks).
  if (events && !events.error) {
    const lines = (events.lines as number) ?? 0;
    const exists = events.exists === true;
    const ageSeconds = typeof events.age_seconds === 'number' ? events.age_seconds : null;
    const stale = events.stale === true;
    const ageLabel =
      ageSeconds === null
        ? 'n/a'
        : ageSeconds < 90
          ? `${ageSeconds}s`
          : ageSeconds < 5400
            ? `${Math.round(ageSeconds / 60)}min`
            : `${Math.round(ageSeconds / 3600)}h`;

    signals.push(
      sig(
        'events_today',
        'Eventos observer hoy',
        exists ? lines : 'sin archivo hoy',
        lines > 0 ? 'ok' : exists ? 'degraded' : 'unknown',
        '.agents/data/event_stream',
        1
      ),
      sig(
        'observer_freshness',
        'Frescura event stream (último write)',
        exists ? ageLabel : 'sin archivo de hoy',
        !exists ? 'unknown' : stale ? 'degraded' : 'ok',
        'mtime events-<hoy>.jsonl',
        1
      )
    );
  }

  // Missions disponibles
  if (missions && !missions.error) {
    const count = (missions.count as number) ?? 0;
    signals.push(
      sig(
        'missions',
        'Misiones versionadas',
        count,
        count > 0 ? 'ok' : 'down',
        '.agents/missions/*.json',
        1
      )
    );
  }

  // Dataset canónico + contratos
  const dataset = dev.dataset as Record<string, unknown> | undefined;
  const contracts = dev.contracts as Record<string, unknown> | undefined;
  const capacity = dev.capacity as Record<string, unknown> | undefined;

  if (dataset && !isErr(dataset)) {
    const examples =
      (dataset as any).examples ?? (dataset as any).dataset_examples ?? (dataset as any).len;
    signals.push(
      sig(
        'dataset_examples',
        'Dataset canónico (self_generated)',
        examples ?? 'n/a',
        typeof examples === 'number' && examples > 0 ? 'ok' : 'degraded',
        ':8084 /dataset',
        2
      )
    );
  } else {
    signals.push(
      sig(
        'dataset',
        'Dataset canónico',
        errMsg(dataset) || 'sin datos',
        'unknown',
        ':8084 /dataset',
        2
      )
    );
  }

  if (capacity && !isErr(capacity)) {
    const agentsReg = (capacity as any).agents_registered ?? 0;
    const agentsData = (capacity as any).agents_with_data ?? 0;
    const coverage = agentsReg > 0 ? agentsData / agentsReg : 0;
    signals.push(
      sig(
        'agent_coverage',
        'Agentes con datos de ejecución',
        `${agentsData}/${agentsReg}`,
        coverage >= 0.5 ? 'ok' : coverage > 0 ? 'degraded' : 'down',
        ':8084 /capacity',
        2
      )
    );
  }

  if (contracts && !isErr(contracts)) {
    const list = Array.isArray(contracts)
      ? contracts
      : ((contracts as any).contracts ?? (contracts as any).agents ?? []);
    signals.push(
      sig(
        'contracts',
        'Contratos declarativos de agentes',
        Array.isArray(list) ? list.length : 'n/a',
        Array.isArray(list) && list.length > 0 ? 'ok' : 'down',
        ':8084 /contracts',
        1
      )
    );
  }

  // Duo traces recientes (comunidad = evidencia de co-producción real)
  if (duoTraces && !duoTraces.error) {
    const sampled = (duoTraces.sampled as number) ?? 0;
    signals.push(
      sig(
        'duo_traces',
        'Trazas duo recientes (muestra)',
        sampled,
        sampled > 0 ? 'ok' : 'degraded',
        '.agents/data/duo_traces.jsonl',
        1
      )
    );
  }

  return scoreField('community', signals);
}

// ─── Co-produce (Co-producción) ───────────────────────────────────────

function scoreCoproduce(snap: NetworkSnapshot): CompassField {
  const signals: FieldSignal[] = [];
  const dev = snap.swarm_dev as Record<string, any>;
  const repo = snap.repo as Record<string, any>;

  // Duo stats agregado
  const duo = dev.duo as Record<string, unknown> | undefined;
  if (duo && !isErr(duo)) {
    const d = duo as any;
    const total = d.total ?? d.runs ?? d.total_runs ?? 0;
    const approved = d.by_verdict?.approve ?? d.approved ?? 0;
    const approveRate = total > 0 ? approved / total : null;
    signals.push(
      sig(
        'duo_runs',
        'Corridas duo totales',
        total,
        total > 0 ? 'ok' : 'degraded',
        ':8084 /duo/stats',
        2
      ),
      sig(
        'duo_approve_rate',
        'Convergencia duo (approve rate)',
        approveRate !== null ? `${Math.round(approveRate * 100)}%` : 'n/a',
        approveRate === null ? 'unknown' : approveRate >= 0.5 ? 'ok' : 'degraded',
        ':8084 /duo/stats',
        3
      )
    );
  } else {
    signals.push(
      sig('duo', 'Duo Engine stats', errMsg(duo) || 'sin datos', 'unknown', ':8084 /duo/stats', 3)
    );
  }

  // Tasks async recientes
  const tasks = dev.tasks as Record<string, unknown> | undefined;
  if (tasks && !isErr(tasks)) {
    const list = Array.isArray(tasks) ? tasks : ((tasks as any).tasks ?? []);
    const running = Array.isArray(list)
      ? list.filter((t: any) => t.status === 'running').length
      : 0;
    const completed = Array.isArray(list)
      ? list.filter((t: any) => t.status === 'completed').length
      : 0;
    const failed = Array.isArray(list) ? list.filter((t: any) => t.status === 'failed').length : 0;
    signals.push(
      sig(
        'tasks_recent',
        'Tasks async (running/completed/failed)',
        `${running}/${completed}/${failed}`,
        failed > completed ? 'down' : completed > 0 || running > 0 ? 'ok' : 'degraded',
        ':8084 /tasks',
        2
      )
    );
  }

  // Missions (capacidad de co-producción planificada)
  const missions = repo.missions as Record<string, unknown> | undefined;
  if (missions && !missions.error) {
    const count = (missions.count as number) ?? 0;
    const duoMissions = Array.isArray(missions.names)
      ? (missions.names as string[]).filter((n) => n.startsWith('duo-')).length
      : 0;
    signals.push(
      sig(
        'missions_duo',
        'Misiones duo disponibles',
        duoMissions,
        duoMissions > 0 ? 'ok' : 'degraded',
        '.agents/missions/duo-*.json',
        1
      )
    );
  }

  // Capacity: ejecuciones reales por agente (el termómetro de co-producción)
  const capacity = dev.capacity as Record<string, unknown> | undefined;
  if (capacity && !isErr(capacity)) {
    const agents = (capacity as any).agents ?? [];
    const withExec = Array.isArray(agents)
      ? agents.filter((a: any) => (a.executions ?? 0) > 0).length
      : 0;
    const totalExec = Array.isArray(agents)
      ? agents.reduce((s: number, a: any) => s + (a.executions ?? 0), 0)
      : 0;
    signals.push(
      sig(
        'agent_executions',
        'Agentes con ejecuciones / total execs',
        `${withExec} agentes · ${totalExec} execs`,
        totalExec > 0 ? 'ok' : 'down',
        ':8084 /capacity',
        3
      )
    );
  }

  return scoreField('coproduce', signals);
}

// ─── Innovate (Innovación en la red) ──────────────────────────────────

function scoreInnovate(snap: NetworkSnapshot): CompassField {
  const signals: FieldSignal[] = [];
  const dev = snap.swarm_dev as Record<string, any>;

  // Evolution ledger
  const evo = dev.evolution as Record<string, unknown> | undefined;
  if (evo && !isErr(evo)) {
    const e = evo as any;
    const proposals = e.proposals ?? e.pending ?? e.total ?? null;
    const debated = e.debated ?? e.approved ?? null;
    signals.push(
      sig(
        'evolution_proposals',
        'Propuestas evolution ledger',
        proposals ?? 'n/a',
        typeof proposals === 'number' && proposals > 0 ? 'ok' : 'degraded',
        ':8084 /evolution/status',
        2
      )
    );
    if (debated !== null) {
      signals.push(
        sig(
          'evolution_debated',
          'Propuestas debatadas (duo)',
          debated,
          (debated as number) > 0 ? 'ok' : 'degraded',
          ':8084 /evolution/status',
          1
        )
      );
    }
  } else {
    signals.push(
      sig('evolution', 'Evolution ledger', errMsg(evo) || 'sin datos', 'unknown', ':8084', 2)
    );
  }

  // Smoke + maintenance (salud del mecanismo de auto-mejora)
  const smoke = dev.smoke as Record<string, unknown> | undefined;
  if (smoke && !isErr(smoke)) {
    const s = smoke as any;
    const passed = s.passed ?? 0;
    const failed = s.failed ?? 0;
    const total = s.total ?? passed + failed;
    signals.push(
      sig(
        'smoke',
        'Smoke probes',
        `${passed}/${total} OK${failed > 0 ? ` · ${failed} FAIL` : ''}`,
        failed > 0 ? 'down' : passed > 0 ? 'ok' : 'degraded',
        ':8084 /smoke/last',
        2
      )
    );
  }

  // Prediction accuracy (MAE) desde capacity
  const capacity = dev.capacity as Record<string, unknown> | undefined;
  if (capacity && !isErr(capacity)) {
    const agents = (capacity as any).agents ?? [];
    const withPred = Array.isArray(agents)
      ? agents.filter((a: any) => a.prediction?.mae !== undefined)
      : [];
    if (withPred.length > 0) {
      const avgMae =
        withPred.reduce((s: number, a: any) => s + (a.prediction.mae ?? 0), 0) / withPred.length;
      signals.push(
        sig(
          'prediction_mae',
          'MAE predicción (agentes con samples)',
          avgMae.toFixed(3),
          avgMae < 0.3 ? 'ok' : avgMae < 0.6 ? 'degraded' : 'down',
          ':8084 /capacity prediction.mae',
          2
        )
      );
    }
  }

  // Prediction sidecar vivo
  const pred = snap.prediction as Record<string, any>;
  signals.push(
    sig(
      'prediction_sidecar',
      'Prediction sidecar :8087',
      isErr(pred.live) ? errMsg(pred.live) : 'ok',
      isErr(pred.live) ? 'down' : 'ok',
      ':8087 /live',
      1
    )
  );

  // Swarm producto metrics (Nervio/harness innovation)
  const prod = snap.swarm_product as Record<string, any>;
  if (!isErr(prod.metrics)) {
    const m = prod.metrics as any;
    const keys = m ? Object.keys(m).length : 0;
    signals.push(
      sig(
        'swarm_product_metrics',
        'Métricas swarm producto (:8080)',
        keys > 0 ? `${keys} secciones` : 'vacío',
        keys > 0 ? 'ok' : 'degraded',
        ':8080 /api/swarm/metrics',
        1
      )
    );
  }

  // Learning metrics
  const learning = dev.learning as Record<string, unknown> | undefined;
  if (learning && !isErr(learning)) {
    const l = learning as any;
    const events = l.events ?? l.total ?? l.records ?? null;
    signals.push(
      sig(
        'learning_events',
        'Learning metrics events',
        events ?? 'n/a',
        events !== null && (events as number) > 0 ? 'ok' : 'degraded',
        ':8084 /learning/metrics',
        1
      )
    );
  }

  return scoreField('innovate', signals);
}

// ─── Gaps determinísticos ──────────────────────────────────────────────

export function detectGaps(snap: NetworkSnapshot, fields: CompassField[]): Gap[] {
  const gaps: Gap[] = [];
  const dev = snap.swarm_dev as Record<string, any>;
  const verdict = dev.verdict as Record<string, unknown> | undefined;

  // Servicios down que NO son dormibles → critical
  for (const s of snap.services) {
    if (s.state === 'down' && !s.dormible) {
      gaps.push({
        id: `svc-down-${s.service}`,
        severity: 'critical',
        area: 'infra',
        title: `${s.service} caído (nunca duerme)`,
        detail: `Puerto ${s.port} no responde /health y el governor no lo tiene asleep.`,
        evidence: `probe :${s.port}/health → down`,
      });
    } else if (s.state === 'down' && s.dormible) {
      gaps.push({
        id: `svc-down-${s.service}`,
        severity: 'warning',
        area: 'infra',
        title: `${s.service} dormido pero governor no lo registró`,
        detail: `Estado down con dormible=true — posible sleep externo o proceso muerto.`,
        evidence: `governor=${s.governor_state ?? 'sin registro'} probe=down`,
      });
    }
  }

  // Verdict amarillo/rojo
  if (verdict && !isErr(verdict)) {
    const v = verdict.verdict as string | undefined;
    const pending = verdict.pending_approvals as number | undefined;
    if (v === 'red') {
      gaps.push({
        id: 'verdict-red',
        severity: 'critical',
        area: 'agents',
        title: 'Veredicto del sistema: ROJO',
        detail: (verdict.reasons as string[] | undefined)?.join('; ') ?? 'sin razones',
        evidence: ':8084 /verdict',
      });
    } else if (v === 'yellow') {
      gaps.push({
        id: 'verdict-yellow',
        severity: 'warning',
        area: 'agents',
        title: 'Veredicto del sistema: amarillo',
        detail: (verdict.reasons as string[] | undefined)?.join('; ') ?? 'sin razones',
        evidence: ':8084 /verdict',
      });
    }
    if (pending && pending > 0) {
      gaps.push({
        id: 'pending-approvals',
        severity: 'warning',
        area: 'agents',
        title: `${pending} aprobaciones pendientes`,
        detail: 'Acciones de agentes esperando decisión humana (repair_policy).',
        evidence: ':8084 repair-approvals?status=pending',
      });
    }
  }

  // Smoke falló
  const smoke = dev.smoke as Record<string, unknown> | undefined;
  if (smoke && !isErr(smoke)) {
    const failed = (smoke as any).failed ?? 0;
    if (failed > 0) {
      gaps.push({
        id: 'smoke-failed',
        severity: 'critical',
        area: 'agents',
        title: `Smoke: ${failed} sondas fallaron`,
        detail: 'Agentes delegates_http con wiring roto o sidecar caído.',
        evidence: ':8084 /smoke/last',
      });
    }
  }

  // Wiring audit — secciones de detalle del reporte completo
  // (proxy/orphans/env/uncalled), no solo el summary.
  const wiringDetail = (snap.wiring as Record<string, any>)?.detail as
    | {
        rust_orphans_by_sidecar?: Record<string, number>;
        proxy_never_proxied_by_sidecar?: Record<string, number>;
        env_missing_names?: string[];
        env_missing_total?: number;
        uncalled_sample?: string[];
      }
    | undefined;
  if (wiringDetail) {
    const orphans = wiringDetail.rust_orphans_by_sidecar ?? {};
    const worstOrphan = Object.entries(orphans).sort((a, b) => b[1] - a[1])[0];
    if (worstOrphan && worstOrphan[1] > 1000) {
      gaps.push({
        id: 'wiring-rust-orphans',
        severity: 'warning',
        area: 'repo',
        title: `Rust orphans concentrados: ${worstOrphan[0]} (${worstOrphan[1]})`,
        detail: `Items públicos sin consumidor en el sidecar más huérfano. Total por sidecar: ${JSON.stringify(orphans)}`,
        evidence: 'reports/wiring-audit-*.json → rust_orphans',
      });
    }
    const proxyGaps = wiringDetail.proxy_never_proxied_by_sidecar ?? {};
    const worstProxy = Object.entries(proxyGaps).sort((a, b) => b[1] - a[1])[0];
    if (worstProxy && worstProxy[1] > 50) {
      gaps.push({
        id: 'wiring-proxy-gaps',
        severity: 'warning',
        area: 'repo',
        title: `Rutas Rust nunca proxied: ${worstProxy[0]} (${worstProxy[1]})`,
        detail: `El sidecar expone rutas que ningún proxy del Express alcanza.`,
        evidence: 'reports/wiring-audit-*.json → proxy_report',
      });
    }
    const envMissingTotal = wiringDetail.env_missing_total ?? 0;
    if (envMissingTotal > 0) {
      const names = (wiringDetail.env_missing_names ?? []).slice(0, 8).join(', ');
      gaps.push({
        id: 'wiring-env-missing',
        severity: envMissingTotal > 100 ? 'warning' : 'info',
        area: 'repo',
        title: `${envMissingTotal} env vars referenciadas sin definir`,
        detail: names ? `Top: ${names}${envMissingTotal > 8 ? '…' : ''}` : 'Ver envmesh-*.json',
        evidence: 'reports/wiring-audit-*.json → env_vars.missing',
      });
    }
  }

  // Escuadra: checks de conformidad degradados/caídos → gaps area 'repo'.
  const square = snap.square as Record<string, any> | undefined;
  if (square && !square.error && !square.missing) {
    const sq = square.squareness as number | undefined;
    if (typeof sq === 'number' && sq < 70) {
      gaps.push({
        id: 'square-crooked',
        severity: sq < 40 ? 'critical' : 'warning',
        area: 'repo',
        title: `Escuadra: sistema fuera de escuadra (${sq}/100)`,
        detail: `Estado ${square.status ?? 'unknown'} — ${(square.failing_checks as any[] | undefined)?.length ?? 0} checks con findings.`,
        evidence: '.agents/data/square/state-latest.json',
      });
    }
    for (const c of (square.failing_checks as
      { id: string; label: string; status: string; source: string }[] | undefined) ?? []) {
      gaps.push({
        id: `square-${c.id}`,
        severity: c.status === 'down' ? 'critical' : 'warning',
        area: 'repo',
        title: `Escuadra ${c.label}: ${c.status}`,
        detail: `Check de conformidad ${c.status} — ver /api/v1/square/checks/${c.id}`,
        evidence: c.source,
      });
    }
  }

  // Event stream stale o ausente → el tab Eventos mentiría "sin eventos"
  // cuando en realidad el observer está caído/inactivo.
  const events = (snap.repo as Record<string, any>).events_today as
    Record<string, unknown> | undefined;
  if (events && !events.error) {
    const exists = events.exists === true;
    const stale = events.stale === true;
    const ageSeconds = typeof events.age_seconds === 'number' ? events.age_seconds : null;
    const ageLabel =
      ageSeconds === null
        ? 'n/a'
        : ageSeconds < 90
          ? `${ageSeconds}s`
          : ageSeconds < 5400
            ? `${Math.round(ageSeconds / 60)}min`
            : `${Math.round(ageSeconds / 3600)}h`;
    if (exists && stale) {
      gaps.push({
        id: 'observer-stale',
        severity: 'warning',
        area: 'repo',
        title: 'Agent observer sin writes recientes',
        detail:
          'events-<hoy>.jsonl existe pero lleva >10min sin writes — el observer (hooks) probablemente está caído o inactivo. La consola de Eventos no distingue "observer muerto" de "sin actividad" sin este dato.',
        evidence: `mtime hace ${ageLabel} · ${events.lines ?? 0} líneas hoy`,
      });
    } else if (!exists) {
      gaps.push({
        id: 'observer-no-file',
        severity: 'info',
        area: 'repo',
        title: 'Sin events-<hoy>.jsonl — observer sin actividad hoy',
        detail:
          'El archivo del día no existe: o no hubo hooks hoy, o el observer nunca corrió. No se puede distinguir sin más evidencia.',
        evidence: '.agents/data/event_stream/',
      });
    }
  }

  // Battery stale
  const repo = snap.repo as Record<string, any>;
  const battery = repo.battery as Record<string, unknown> | undefined;
  if (battery && !battery.error && battery.newest_mtime) {
    const ageH = (Date.now() - Date.parse(String(battery.newest_mtime))) / 3_600_000;
    if (ageH > 72) {
      gaps.push({
        id: 'battery-stale',
        severity: 'warning',
        area: 'community',
        title: `Battery sin writes en ${Math.round(ageH)}h`,
        detail: 'La batería canónica de aprendizaje no recibe records nuevos.',
        evidence: `newest_mtime=${battery.newest_mtime}`,
      });
    }
  }

  // Fields degraded/critical → gap por campo
  for (const f of fields) {
    if (f.status === 'critical') {
      gaps.push({
        id: `field-${f.id}-critical`,
        severity: 'critical',
        area: f.id,
        title: `Campo ${f.label}: CRÍTICO (${f.score}/100)`,
        detail:
          f.signals
            .filter((s) => s.status === 'down')
            .map((s) => `${s.label}: ${s.value}`)
            .join(' · ') || 'sin señales down específicas',
        evidence: 'scoring.ts',
      });
    } else if (f.status === 'degraded') {
      gaps.push({
        id: `field-${f.id}-degraded`,
        severity: 'warning',
        area: f.id,
        title: `Campo ${f.label}: degradado (${f.score}/100)`,
        detail:
          f.signals
            .filter((s) => s.status === 'degraded' || s.status === 'down')
            .map((s) => `${s.label}: ${s.value}`)
            .join(' · ') || 'score por debajo de 80',
        evidence: 'scoring.ts',
      });
    }
  }

  // Dedup por id
  const seen = new Set<string>();
  return gaps.filter((g) => (seen.has(g.id) ? false : (seen.add(g.id), true)));
}

// ─── API pública ───────────────────────────────────────────────────────

export function scoreSnapshot(snap: NetworkSnapshot): { fields: CompassField[]; gaps: Gap[] } {
  const fields = [
    scoreConnect(snap),
    scoreCommunity(snap),
    scoreCoproduce(snap),
    scoreInnovate(snap),
  ];
  const gaps = detectGaps(snap, fields);
  return { fields, gaps };
}
