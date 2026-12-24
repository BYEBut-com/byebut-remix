import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'ByeBut Chat',
  description: 'Chat híbrido ByeBut: consultas respondidas por los agentes del enjambre.',
  manifest: '/manifest-chat.json',
};

export default function ChatHybridLayout({ children }: { children: ReactNode }) {
  return children;
}
