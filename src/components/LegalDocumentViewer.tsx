/**
 * LegalDocumentViewer.tsx
 *
 * Componente para visualizar documentos legales con formato mejorado.
 * Carga y muestra archivos .md con estilo consistente.
 */

import { useState, useEffect } from 'react';
import { Loader2, AlertTriangle, ExternalLink, ArrowLeft, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import LegalLanguageSelector from './LegalLanguageSelector';

interface LegalDocumentViewerProps {
  documentPath: string;
  title?: string;
}

export default function LegalDocumentViewer({ documentPath, title }: LegalDocumentViewerProps) {
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const loadDocument = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const response = await fetch(documentPath);
        if (!response.ok) {
          throw new Error(`Error al cargar el documento: ${response.status}`);
        }
        const text = await response.text();
        setContent(text);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error desconocido';
        setError(msg);
      } finally {
        setLoading(false);
      }
    };

    loadDocument();
  }, [documentPath]);

  const renderMarkdown = (markdown: string) => {
    // Simple markdown to HTML conversion for basic formatting
    return markdown
      .replace(/^### (.*$)/gim, '<h3 class="text-xl font-bold text-slate-900 mt-6 mb-3">$1</h3>')
      .replace(/^## (.*$)/gim, '<h2 class="text-2xl font-bold text-slate-900 mt-8 mb-4">$1</h2>')
      .replace(/^# (.*$)/gim, '<h1 class="text-3xl font-bold text-slate-900 mt-8 mb-6">$1</h1>')
      .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-slate-900">$1</strong>')
      .replace(/\*(.*?)\*/g, '<em class="italic text-slate-700">$1</em>')
      .replace(/^- (.*$)/gim, '<li class="ml-4 text-slate-700 mb-1">$1</li>')
      .replace(/^\d+\. (.*$)/gim, '<li class="ml-4 text-slate-700 mb-1 list-decimal">$1</li>')
      .replace(/\n\n/g, '</p><p class="text-slate-700 mb-4 leading-relaxed">')
      .replace(/\n/g, '<br />');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-orange-500 mx-auto mb-4" />
          <p className="text-slate-600 font-medium">Cargando documento legal...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-red-200 shadow-lg p-8 max-w-md">
          <div className="flex items-center gap-3 mb-4">
            <AlertTriangle className="w-8 h-8 text-red-500" />
            <h2 className="text-xl font-bold text-slate-900">Error al cargar documento</h2>
          </div>
          <p className="text-slate-600 mb-6">{error}</p>
          <button
            onClick={() => navigate(-1)}
            className="w-full bg-orange-500 hover:bg-orange-600 text-white font-semibold py-3 px-4 rounded-xl transition-colors"
          >
            Volver
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="font-medium">Volver</span>
            </button>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-orange-500" />
                <span className="text-sm font-semibold text-slate-900">Documento Legal</span>
              </div>
              <LegalLanguageSelector compact />
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-8 md:p-12">
          {title && (
            <div className="mb-8 pb-6 border-b border-slate-200">
              <h1 className="text-3xl font-bold text-slate-900 mb-2">{title}</h1>
              <a
                href={documentPath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-orange-600 hover:text-orange-700 font-medium text-sm"
              >
                <ExternalLink className="w-4 h-4" />
                Ver archivo original
              </a>
            </div>
          )}
          
          <div className="prose prose-slate max-w-none">
            <div 
              className="text-slate-700 leading-relaxed"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
            />
          </div>
        </div>

        {/* Footer info */}
        <div className="mt-6 text-center">
          <p className="text-sm text-slate-500">
            Última actualización: {new Date().toLocaleDateString('es-UY')}
          </p>
        </div>
      </div>
    </div>
  );
}