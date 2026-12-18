import React from 'react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import fs from 'fs';
import path from 'path';
import { escapeHtml } from '@/lib/security';

export const dynamic = 'force-static';

function parseMarkdown(markdown: string): React.ReactNode[] {
  const lines = markdown.split('\n');
  const elements: React.ReactNode[] = [];
  let currentList: string[] = [];
  let inList = false;

  const flushList = (key: string) => {
    if (!inList) return;
    elements.push(
      <ul key={key} className="list-disc pl-6 text-zinc-600 space-y-2 mb-6">
        {currentList.map((item, idx) => (
          <li key={idx} dangerouslySetInnerHTML={{ __html: item }} />
        ))}
      </ul>
    );
    currentList = [];
    inList = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith('# ')) {
      flushList(`list-${i}`);
      elements.push(
        <h1 key={`h1-${i}`} className="text-4xl font-bold text-zinc-100 mb-6">
          {line.substring(2)}
        </h1>
      );
    } else if (line.startsWith('## ')) {
      flushList(`list-${i}`);
      elements.push(
        <h2 key={`h2-${i}`} className="text-2xl font-bold text-zinc-100 mt-8 mb-4">
          {line.substring(3)}
        </h2>
      );
    } else if (line.startsWith('### ')) {
      flushList(`list-${i}`);
      elements.push(
        <h3 key={`h3-${i}`} className="text-xl font-semibold text-zinc-100 mt-6 mb-3">
          {line.substring(4)}
        </h3>
      );
    } else if (line.startsWith('- ')) {
      inList = true;
      const content = escapeHtml(line.substring(2))
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code class="bg-zinc-900 px-1 py-0.5 rounded text-sm">$1</code>');
      currentList.push(content);
    } else if (line.startsWith('---')) {
      flushList(`list-${i}`);
      elements.push(<hr key={`hr-${i}`} className="my-8 border-zinc-700" />);
    } else if (line.startsWith('**') && line.endsWith('**')) {
      flushList(`list-${i}`);
      elements.push(
        <p key={`p-${i}`} className="text-zinc-800 font-semibold mb-4">
          {line.slice(2, -2)}
        </p>
      );
    } else if (line.trim() !== '' && !line.startsWith('*Nota:') && !line.startsWith('>')) {
      flushList(`list-${i}`);
      const content = escapeHtml(line)
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code class="bg-zinc-900 px-1 py-0.5 rounded text-sm">$1</code>');
      elements.push(
        <p
          key={`p-${i}`}
          className="text-zinc-600 leading-relaxed mb-4"
          dangerouslySetInnerHTML={{ __html: content }}
        />
      );
    } else if (line.startsWith('>')) {
      flushList(`list-${i}`);
      elements.push(
        <p
          key={`quote-${i}`}
          className="text-amber-400/90 text-sm mb-4 border-l-2 border-amber-500/40 pl-3"
        >
          {line.replace(/^>\s?/, '')}
        </p>
      );
    } else if (line.startsWith('*Nota:')) {
      flushList(`list-${i}`);
      elements.push(
        <p key={`p-${i}`} className="text-zinc-500 italic text-sm mb-4">
          {line}
        </p>
      );
    }
  }

  flushList('list-final');

  return elements;
}

export default function CryptoRiskDisclosurePage() {
  const filePath = path.join(process.cwd(), 'CRYPTO_RISK_DISCLOSURE.md');
  const markdownContent = fs.readFileSync(filePath, 'utf-8');
  const content = parseMarkdown(markdownContent);

  return (
    <main>
      <Header />
      <div className="min-h-screen bg-zinc-900 py-20">
        <div className="max-w-4xl mx-auto px-5">
          <div className="mb-8 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            <strong>Documento experimental.</strong> Cubre exclusivamente el token $BYE y ByeBut
            Chain. Los servicios SaaS de la plataforma tienen su propio descargo en{' '}
            <a href="/legal/risk-disclosure" className="underline">
              /legal/risk-disclosure
            </a>
            .
          </div>
          <div className="prose prose-slate max-w-none">{content}</div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
