import type { Metadata } from 'next';
import { ByeButAgentConsole } from '@/components/agent/ByeButAgentConsole';

export const metadata: Metadata = {
  title: 'Agente ByeBut · Operator Console',
  description:
    'Cockpit de operador ByeBut. Controlá toque de queda, huella de carbono, seguridad digital y monetización desde una sola interfaz conversacional.',
};

// Consola interna: el middleware exige sesión y habilitación explícita en producción.
export default function AgentPage() {
  return (
    <div className="min-h-screen" style={{ background: '#0D1117', padding: '16px' }}>
      <ByeButAgentConsole />
    </div>
  );
}
