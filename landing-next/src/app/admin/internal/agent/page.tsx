import type { Metadata } from 'next';
import { AgentWorkspace } from '@/components/agent/AgentWorkspace';

export const metadata: Metadata = {
  title: 'Agente ByeBut · Operator Console',
  description:
    'Cockpit de operador ByeBut. Controlá toque de queda, huella de carbono, seguridad digital y monetización desde una sola interfaz conversacional.',
};

// Consola interna: el middleware exige sesión y habilitación explícita en producción.
export default function AgentPage() {
  return (
    <div className="min-h-screen bg-[#080b0f] p-4">
      <AgentWorkspace />
    </div>
  );
}
