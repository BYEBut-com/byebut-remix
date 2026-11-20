import React from 'react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-static';

function parseMarkdown(markdown: string): React.ReactNode[] {
  const lines = markdown.split('\n');
  const elements: React.ReactNode[] = [];
  let currentList: string[] = [];
  let inList = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith('# ')) {
      if (inList) {
        elements.push(
          <ul key={`list-${i}`} className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
            {currentList.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: item }} />
            ))}
          </ul>
        );
        currentList = [];
        inList = false;
      }
      elements.push(
        <h1 key={`h1-${i}`} className="text-4xl font-black text-slate-900 mb-6">
          {line.substring(2)}
        </h1>
      );
    } else if (line.startsWith('## ')) {
      if (inList) {
        elements.push(
          <ul key={`list-${i}`} className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
            {currentList.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: item }} />
            ))}
          </ul>
        );
        currentList = [];
        inList = false;
      }
      elements.push(
        <h2 key={`h2-${i}`} className="text-2xl font-bold text-slate-900 mt-8 mb-4">
          {line.substring(3)}
        </h2>
      );
    } else if (line.startsWith('### ')) {
      if (inList) {
        elements.push(
          <ul key={`list-${i}`} className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
            {currentList.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: item }} />
            ))}
          </ul>
        );
        currentList = [];
        inList = false;
      }
      elements.push(
        <h3 key={`h3-${i}`} className="text-xl font-semibold text-slate-900 mt-6 mb-3">
          {line.substring(4)}
        </h3>
      );
    } else if (line.startsWith('- ')) {
      inList = true;
      const content = line
        .substring(2)
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code class="bg-gray-100 px-1 py-0.5 rounded text-sm">$1</code>');
      currentList.push(content);
    } else if (line.startsWith('---')) {
      if (inList) {
        elements.push(
          <ul key={`list-${i}`} className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
            {currentList.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: item }} />
            ))}
          </ul>
        );
        currentList = [];
        inList = false;
      }
      elements.push(<hr key={`hr-${i}`} className="my-8 border-gray-300" />);
    } else if (line.startsWith('**') && line.endsWith('**')) {
      if (inList) {
        elements.push(
          <ul key={`list-${i}`} className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
            {currentList.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: item }} />
            ))}
          </ul>
        );
        currentList = [];
        inList = false;
      }
      elements.push(
        <p key={`p-${i}`} className="text-slate-800 font-semibold mb-4">
          {line.slice(2, -2)}
        </p>
      );
    } else if (line.trim() !== '' && !line.startsWith('*Nota:')) {
      if (inList) {
        elements.push(
          <ul key={`list-${i}`} className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
            {currentList.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: item }} />
            ))}
          </ul>
        );
        currentList = [];
        inList = false;
      }
      const content = line
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code class="bg-gray-100 px-1 py-0.5 rounded text-sm">$1</code>');
      elements.push(
        <p
          key={`p-${i}`}
          className="text-slate-600 leading-relaxed mb-4"
          dangerouslySetInnerHTML={{ __html: content }}
        />
      );
    } else if (line.startsWith('*Nota:')) {
      if (inList) {
        elements.push(
          <ul key={`list-${i}`} className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
            {currentList.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: item }} />
            ))}
          </ul>
        );
        currentList = [];
        inList = false;
      }
      elements.push(
        <p key={`p-${i}`} className="text-slate-500 italic text-sm mb-4">
          {line}
        </p>
      );
    }
  }

  if (inList && currentList.length > 0) {
    elements.push(
      <ul key="list-final" className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
        {currentList.map((item, idx) => (
          <li key={idx} dangerouslySetInnerHTML={{ __html: item }} />
        ))}
      </ul>
    );
  }

  return elements;
}

export default function RiskDisclosurePage() {
  const filePath = path.join(process.cwd(), 'RISK_DISCLOSURE.md');
  const markdownContent = fs.readFileSync(filePath, 'utf-8');
  const content = parseMarkdown(markdownContent);

  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <p className="text-sm text-slate-500 mb-8">Este documento describe los riesgos del token $BYE (utility token / cryptocurrency): volatilidad, regulación de staking y criptomonedas, riesgo tecnológico, slashing, liquidez y riesgo de proyecto. Leer antes de comprar, vender, stakear o usar $BYE.</p><div className="prose prose-slate max-w-none">{content}</div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
