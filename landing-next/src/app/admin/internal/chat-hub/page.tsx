import type { Metadata } from 'next';
import { ChatHubPanel } from '@/components/chat-hub/ChatHubPanel';

export const metadata: Metadata = {
  title: 'Chat Hub · Notificaciones y feedback',
  description: 'Centro de notificaciones proactivas y estadísticas de feedback del chat híbrido.',
};

export default function ChatHubPage() {
  return (
    <div className="min-h-screen bg-[#080b0f]">
      <ChatHubPanel />
    </div>
  );
}
