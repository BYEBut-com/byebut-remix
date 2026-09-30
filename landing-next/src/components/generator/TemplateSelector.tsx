'use client';

import { useState, useEffect } from 'react';

interface Template {
  id: string;
  name: string;
  description: string;
  features: string[];
  icon: string;
  color: string;
  region_aware: boolean;
}

interface TemplateSelectorProps {
  onSelect: (templateId: string) => void;
}

export function TemplateSelector({ onSelect }: TemplateSelectorProps) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    async function fetchTemplates() {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
        const response = await fetch(`${apiUrl}/api/v1/generator/templates`);
        if (!response.ok) throw new Error('Failed to fetch templates');
        const data = await response.json();
        setTemplates(data);
      } catch (error) {
        console.error('Error fetching templates:', error);
      } finally {
        setLoading(false);
      }
    }

    fetchTemplates();
  }, []);

  const handleSelect = (templateId: string) => {
    setSelectedId(templateId);
    setTimeout(() => {
      onSelect(templateId);
    }, 200);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {templates.map((template) => (
          <div
            key={template.id}
            onClick={() => handleSelect(template.id)}
            className={`
              p-6 rounded-lg shadow-lg cursor-pointer transition-all transform hover:scale-105
              ${selectedId === template.id
                ? 'ring-2 ring-blue-600 shadow-xl'
                : 'hover:shadow-xl'
              }
              bg-white
            `}
          >
            <div className="text-5xl mb-4">{template.icon}</div>
            <h3 className="text-xl font-bold mb-2">{template.name}</h3>
            <p className="text-gray-600 text-sm mb-4">{template.description}</p>

            <div className="mb-4">
              <p className="text-xs font-semibold text-gray-500 mb-2">Features:</p>
              <ul className="space-y-1">
                {template.features.slice(0, 3).map((feature) => (
                  <li key={feature} className="text-xs text-gray-700">
                    ✓ {feature.replace(/_/g, ' ')}
                  </li>
                ))}
              </ul>
            </div>

            {template.region_aware && (
              <div className="mt-4 pt-4 border-t border-gray-200">
                <span className="inline-block bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded">
                  Region-aware
                </span>
              </div>
            )}

            <button
              className="mt-4 w-full bg-blue-600 text-white py-2 rounded font-semibold hover:bg-blue-700 transition"
              onClick={(e) => {
                e.stopPropagation();
                handleSelect(template.id);
              }}
            >
              Choose Template
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
