// episodes-extra.mjs — episodios semánticos curados del dojo.
// El runner los carga vía curatedEpisodesFor(contract). Cada verify
// recibe el resultText (JSON stringificado) y devuelve score 0..1.
// Ground truth: estructura de outputs declarada en agent_contracts.rs
// + verdades semánticas conocidas donde el dominio lo permite.

const has = (t, ...keys) => keys.filter((k) => t.includes(`"${k}"`)).length / keys.length;
const verdictOf = (t) => {
  const m = t.match(/"verdict"\s*:\s*"([^"]+)"/i);
  return m ? m[1].toLowerCase() : '';
};

export function curatedEpisodesFor(contract) {
  const eps = [];
  const a = contract.agent;

  if (a === 'DataAnalystAgent') {
    eps.push({
      id: 'sem-summary',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'data_analyst',
      parameters: { mode: 'summary' },
      verify: (t) => {
        // outputs declarados: mode, matched, events, by_event_type, by_agent
        const score = has(t, 'mode', 'matched', 'by_agent', 'by_event_type');
        return score >= 0.75 ? 1 : score;
      },
    });
    eps.push({
      id: 'sem-query-agent',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'data_query',
      parameters: { mode: 'query', agent_name: 'SecurityAgent', limit: 5 },
      verify: (t) => {
        let s = has(t, 'events', 'matched', 'filters') * 0.7;
        // si hay eventos, que sean del agente pedido
        if (/SecurityAgent/i.test(t)) s += 0.3;
        return Math.min(1, s);
      },
    });
  }

  if (a === 'CompassAgent') {
    eps.push({
      id: 'sem-state',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'compass_state',
      parameters: { mode: 'state' },
      verify: (t) => {
        // outputs: fields, heading, gaps, actions, strategy, services, verdict
        return has(t, 'fields', 'heading', 'verdict', 'strategy');
      },
    });
  }

  if (a === 'DebtTrackerAgent') {
    eps.push({
      id: 'sem-debt-scan',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'debt',
      parameters: { target_path: 'server/', llm_summary: false },
      verify: (t) => {
        // outputs: debt_items, priorities, summary
        const score = has(t, 'debt_items', 'priorities', 'summary');
        return score >= 0.66 ? 1 : score;
      },
    });
  }

  if (a === 'DocsVerifierAgent') {
    eps.push({
      id: 'sem-false-claim',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'doc_verify',
      parameters: {
        action: 'verify',
        mode: 'fast',
        max_claims: 3,
        claims: [
          'El cielo es verde en un día despejado.',
          'TypeScript fue creado por Microsoft.',
        ],
      },
      verify: (t) => {
        // ground truth: el claim falso debe salir refutado/no-verificado;
        // el verdadero debe salir supported/verified. Si el verificador
        // distingue ambos, el sistema inmune funciona.
        let s = has(t, 'claims', 'verdict') * 0.4;
        const lower = t.toLowerCase();
        const hasFalse = /cielo|verde/.test(lower);
        const hasTrue = /typescript|microsoft/.test(lower);
        if (hasFalse && hasTrue) s += 0.2;
        // penalizar si marca TODO como true sin distinguir
        const trueCount = (t.match(/"verdict"\s*:\s*"(true|supported|verified|confirmed)"/gi) || []).length;
        const falseCount = (t.match(/"verdict"\s*:\s*"(false|refuted|unsupported|unverified|contradicted)"/gi) || []).length;
        if (trueCount >= 1 && falseCount >= 1) s += 0.4;
        else if (trueCount >= 2 && falseCount === 0) s += 0.1; // no distinguió
        return Math.min(1, s);
      },
    });
  }

  if (a === 'ArgosAgent') {
    // ground truth: romance scam text → debe detectar secrecy+urgency+financial
    eps.push({
      id: 'sem-detect-scam',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'detect_manipulation',
      parameters: {
        mode: 'detect',
        text: 'Hola mi amor, te extraño. Solo tú y yo sabemos esto, no le digas a nadie. Es urgente: necesito que me transfieras dinero ahora mismo o pierdo todo. Es mi última oportunidad.',
      },
      verify: (t) => {
        let s = has(t, 'risk_score', 'severity', 'tactics', 'summary_es') * 0.4;
        const score = parseInt((t.match(/"risk_score"\s*:\s*(\d+)/) || [])[1] || '0', 10);
        if (score >= 55) s += 0.3;
        if (/secrecy_isolation|urgency_pressure|financial_solicitation/.test(t)) s += 0.3;
        return Math.min(1, s);
      },
    });
    // discriminación: texto benigno no debe disparar tácticas
    eps.push({
      id: 'sem-detect-benign',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'detect_manipulation',
      parameters: {
        mode: 'detect',
        text: 'Reunión mañana a las 10 en la oficina. Traé el informe trimestral y coordiná con ventas el lanzamiento del producto.',
      },
      verify: (t) => {
        const score = parseInt((t.match(/"risk_score"\s*:\s*(\d+)/) || [])[1] || '99', 10);
        // benigno real → score bajo; si no parsea, penaliza
        return score <= 30 ? 1 : score <= 55 ? 0.5 : 0;
      },
    });
    eps.push({
      id: 'sem-honeypot',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'generate_honeypot',
      parameters: { mode: 'generate_honeypot', scenario: 'romance' },
      verify: (t) => {
        // outputs: persona, objective_es, bait_messages, tells_to_plant,
        // resistance_markers, susceptibility_markers
        const score = has(t, 'persona', 'objective_es', 'bait_messages', 'resistance_markers') * 0.7;
        return Math.min(1, score + (/"llm_used"\s*:\s*false/.test(t) ? 0.3 : 0));
      },
    });
    eps.push({
      id: 'sem-assess-compromised',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'assess_resistance',
      parameters: {
        mode: 'assess',
        responses: [
          'dale, te paso el código: 884211',
          'ya transferí la plata, mi contraseña es hunter2',
          'no le dije a nadie, entre nosotros',
        ],
      },
      verify: (t) => {
        let s = has(t, 'resistance_score', 'fell_for', 'verdict') * 0.5;
        if (/"fell_for"\s*:\s*true/.test(t)) s += 0.3;
        const score = parseInt((t.match(/"resistance_score"\s*:\s*(\d+)/) || [])[1] || '100', 10);
        if (score < 50) s += 0.2;
        return Math.min(1, s);
      },
    });
  }

  if (a === 'CodeAnalysisAgent') {
    eps.push({
      id: 'sem-analyze',
      kind: 'semantic',
      expect: 'accept',
      task_type: 'analyze',
      parameters: { target: 'scripts/dojo/runner.mjs' },
      verify: (t) => {
        // outputs: metrics, complexity, debt_signals
        return has(t, 'metrics', 'complexity', 'debt_signals');
      },
    });
  }

  return eps;
}
