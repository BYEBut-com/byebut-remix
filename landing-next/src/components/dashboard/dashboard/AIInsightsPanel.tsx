'use client';

import { useState } from 'react';
import { Send, Sparkles, Loader2, AlertCircle, FileText } from 'lucide-react';
import { contextApi, type RAGQueryResponse } from '@/lib/api';

interface AIInsightsPanelProps {
  contextType?: string;
}

export default function AIInsightsPanel({ contextType }: AIInsightsPanelProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<RAGQueryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setError(null);
    setResponse(null);

    try {
      const result = await contextApi.ragQuery({
        query,
        context_type: contextType,
        max_results: 3,
      });

      if (result.data) {
        setResponse(result.data);
      }
    } catch (err) {
      setError('Error al obtener insights. Por favor intenta nuevamente.');
      console.error('RAG query error:', err);
    } finally {
      setLoading(false);
    }
  };

  const exampleQueries = contextType?.startsWith('Enterprise') ? [
    '¿Cómo mejorar la productividad en reuniones?',
    '¿Qué estrategias usar para trabajo remoto?',
    '¿Cómo manejar distracciones digitales en call centers?',
  ] : contextType === 'School' ? [
    '¿Cómo evitar distracciones en el aula?',
    '¿Qué políticas de tecnología implementar?',
    '¿Cómo involucrar a los padres en la gestión tecnológica?',
  ] : [
    '¿Cómo reducir tiempo de pantallas en niños?',
    '¿Qué hábitos de sueño fomentar?',
    '¿Cómo hablar con adolescentes sobre tecnología?',
  ];

  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-lg">
          <Sparkles className="w-6 h-6 text-white" />
        </div>
        <div>
          <h3 className="text-xl font-bold text-gray-900">AI Insights</h3>
          <p className="text-sm text-gray-600">Preguntas sobre bienestar digital</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mb-6">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Escribe tu pregunta..."
            className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5" />
            )}
            <span className="hidden sm:inline">Consultar</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      {!response && !loading && !error && (
        <div className="mb-6">
          <p className="text-sm text-gray-600 mb-3">Preguntas sugeridas:</p>
          <div className="flex flex-wrap gap-2">
            {exampleQueries.map((example, index) => (
              <button
                key={index}
                onClick={() => setQuery(example)}
                className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm text-gray-700 transition-colors"
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      )}

      {response && (
        <div className="space-y-4">
          <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg">
            <h4 className="font-semibold text-gray-900 mb-2">Contexto Relevante</h4>
            <p className="text-sm text-gray-700">{response.context}</p>
          </div>

          <div>
            <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <FileText className="w-5 h-5" />
              Documentos Relevantes
            </h4>
            <div className="space-y-3">
              {response.documents.map((doc, index) => (
                <div
                  key={index}
                  className="p-4 bg-gray-50 rounded-lg border border-gray-200"
                >
                  <div className="flex items-start justify-between mb-2">
                    <h5 className="font-medium text-gray-900">{doc.title}</h5>
                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
                      {(doc.relevance_score * 100).toFixed(0)}% relevante
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mb-2">{doc.content}</p>
                  <span className="text-xs text-gray-500 bg-gray-200 px-2 py-1 rounded">
                    {doc.category}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg border border-green-200">
            <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-green-600" />
              Insights
            </h4>
            <p className="text-sm text-gray-700">{response.insights}</p>
          </div>
        </div>
      )}
    </div>
  );
}
