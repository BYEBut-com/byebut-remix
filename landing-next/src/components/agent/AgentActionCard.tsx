'use client';

interface AgentActionCardProps {
  action: {
    action_id: string;
    title: string;
    parameters?: Record<string, unknown>;
  };
  onExecute?: (actionId: string, params: Record<string, unknown>) => void;
}

const ACTION_ICONS: Record<string, string> = {
  apply_curfew_policy: '🛡️',
  generate_esg_merkle_certificate: '🌱',
  run_local_safety_audit: '🔒',
  view_habit_leaderboard: '⚡',
  sync_devices_unified: '📱',
  view_token_ledger: '💎',
};

const ACTION_COLORS: Record<string, string> = {
  apply_curfew_policy: '#10B981',
  generate_esg_merkle_certificate: '#34D399',
  run_local_safety_audit: '#F59E0B',
  view_habit_leaderboard: '#8B5CF6',
  sync_devices_unified: '#3B82F6',
  view_token_ledger: '#C9A227',
};

export function AgentActionCard({ action, onExecute }: AgentActionCardProps) {
  const icon = ACTION_ICONS[action.action_id] ?? '⚙️';
  const color = ACTION_COLORS[action.action_id] ?? '#10B981';

  return (
    <button
      id={`action-card-${action.action_id}`}
      onClick={() => onExecute?.(action.action_id, action.parameters ?? {})}
      className="group flex items-center gap-3 px-4 py-3 rounded-xl border text-left w-full transition-all duration-200"
      style={{
        borderColor: `${color}40`,
        background: `linear-gradient(135deg, ${color}10 0%, ${color}05 100%)`,
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.borderColor = `${color}99`;
        (e.currentTarget as HTMLButtonElement).style.background =
          `linear-gradient(135deg, ${color}20 0%, ${color}10 100%)`;
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.borderColor = `${color}40`;
        (e.currentTarget as HTMLButtonElement).style.background =
          `linear-gradient(135deg, ${color}10 0%, ${color}05 100%)`;
      }}
    >
      <span className="text-xl flex-shrink-0">{icon}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-200 truncate">{action.title}</p>
        <p className="text-xs text-slate-500 mt-0.5">Ejecutar acción sugerida</p>
      </div>
      <span className="text-slate-500 group-hover:text-slate-300 transition-colors text-xs">→</span>
    </button>
  );
}
