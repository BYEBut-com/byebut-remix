'use client';

import { useState } from 'react';
import { GeneratorForm } from '@/components/generator/GeneratorForm';
import { TemplateSelector } from '@/components/generator/TemplateSelector';
import { GenerationProgress } from '@/components/generator/GenerationProgress';
import { GenerationComplete } from '@/components/generator/GenerationComplete';

type Step = 'select' | 'customize' | 'progress' | 'complete';

export default function GeneratorPage() {
  const [step, setStep] = useState<Step>('select');
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [generatedAppId, setGeneratedAppId] = useState<string | null>(null);

  const handleTemplateSelect = (template: string) => {
    setSelectedTemplate(template);
    setStep('customize');
  };

  const handleGenerate = async (config: any) => {
    setStep('progress');
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const response = await fetch(`${apiUrl}/api/v1/generator/create-app`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('auth_token') || ''}`,
        },
        body: JSON.stringify({ template: selectedTemplate, ...config }),
      });

      if (!response.ok) {
        throw new Error('Generation failed');
      }

      const { id } = await response.json();
      setGeneratedAppId(id);
      setStep('complete');
    } catch (error) {
      console.error('Generation error:', error);
      setStep('select');
    }
  };

  const handleNewApp = () => {
    setStep('select');
    setSelectedTemplate(null);
    setGeneratedAppId(null);
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-12">
      <div className="container mx-auto px-4">
        <h1 className="text-4xl font-bold text-center mb-2">App Generator</h1>
        <p className="text-center text-gray-600 mb-12">
          Create professional Next.js + Express apps in minutes
        </p>

        {step === 'select' && <TemplateSelector onSelect={handleTemplateSelect} />}
        {step === 'customize' && (
          <GeneratorForm
            template={selectedTemplate!}
            onGenerate={handleGenerate}
            onBack={() => setStep('select')}
          />
        )}
        {step === 'progress' && <GenerationProgress appId={generatedAppId} />}
        {step === 'complete' && (
          <GenerationComplete appId={generatedAppId!} onNewApp={handleNewApp} />
        )}
      </div>
    </main>
  );
}
