import type { Metadata } from 'next';
import { AgentTasksPanel } from '@/components/agent/AgentTasksPanel';

export const metadata: Metadata = {
  title: 'Agent Tasks · Delegación en tiempo real',
  description:
    'Delegá tareas a los subagentes ByeBut (engines y agentes registrados) con seguimiento en tiempo real por SSE.',
};

// Consola interna: el middleware exige sesión.
export default function AgentTasksPage() {
  return (
    <div className="min-h-screen bg-[#080b0f]">
      <AgentTasksPanel />
    </div>
  );
}
