import ActivityItem from './ActivityItem';
import { SwarmDecision } from '@/types/dashboard';

interface ActivityLogSectionProps {
  latestDecision: SwarmDecision | null;
}

export default function ActivityLogSection({ latestDecision }: ActivityLogSectionProps) {
  return (
    <section>
      <h2 className="text-xl font-bold text-white mb-4">Actividad reciente</h2>
      <div className="bg-slate-800/30 border border-slate-700 rounded-2xl overflow-hidden">
        {!latestDecision ? (
          <div className="p-8 text-center text-slate-500 text-sm">
            Sin actividad registrada todavía. Las acciones y decisiones del Swarm aparecerán aquí.
          </div>
        ) : (
          <ActivityItem
            activity={{
              id: latestDecision.id,
              text: `${latestDecision.decision || latestDecision.action_proposed || 'Decisión Swarm'}`,
              time: 'Reciente',
              type: latestDecision.was_executed ? 'success' : 'info',
            }}
          />
        )}
      </div>
    </section>
  );
}
