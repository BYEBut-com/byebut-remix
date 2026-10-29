'use client';

import { useState, useEffect } from 'react';
import { FileText, Download, Eye, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui';
import { useAuthStore } from '@/contexts/auth-store';

interface Invoice {
  id: string;
  payment_id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'generated' | 'failed';
  generated_at?: string;
  pdf_url?: string;
  metadata: {
    payment_method: string;
    date_created: string;
    payer_email: string;
  };
}

interface InvoiceGeneratorProps {
  userId?: string;
}

export default function InvoiceGenerator({ userId }: InvoiceGeneratorProps) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState<string | null>(null);
  const { session } = useAuthStore();

  useEffect(() => {
    loadInvoices();
  }, [userId]);

  const loadInvoices = async () => {
    if (!userId) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/payments/invoices?user_id=${userId}`, {
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || 'Error al cargar facturas');
      }

      setInvoices(data.invoices || []);
    } catch (err) {
      console.error('[InvoiceGenerator] Error loading invoices:', err);
      setError(err instanceof Error ? err.message : 'Error al cargar facturas');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateInvoice = async (paymentId: string) => {
    setGenerating(paymentId);
    setError(null);

    try {
      const response = await fetch('/api/payments/invoices/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ payment_id: paymentId, user_id: userId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || 'Error al generar factura');
      }

      // Reload invoices
      await loadInvoices();
    } catch (err) {
      console.error('[InvoiceGenerator] Error generating invoice:', err);
      setError(err instanceof Error ? err.message : 'Error al generar factura');
    } finally {
      setGenerating(null);
    }
  };

  const handleDownloadInvoice = (pdfUrl: string) => {
    window.open(pdfUrl, '_blank');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
        <span className="ml-2 text-gray-600">Cargando facturas...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="text-sm text-red-800">{error}</p>
        </div>
      </div>
    );
  }

  if (invoices.length === 0) {
    return (
      <div className="text-center py-8">
        <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p className="text-gray-600">No hay facturas disponibles</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {invoices.map((invoice) => (
        <div
          key={invoice.id}
          className="bg-white border border-gray-200 rounded-lg p-4 flex items-center justify-between"
        >
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <FileText className="w-5 h-5 text-gray-600" />
              <div>
                <p className="font-medium text-gray-900">Factura #{invoice.payment_id.slice(-8)}</p>
                <p className="text-sm text-gray-500">
                  {invoice.generated_at
                    ? new Date(invoice.generated_at).toLocaleDateString('es-ES')
                    : 'Pendiente'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <span className="text-gray-600">
                {invoice.currency === 'USD' ? '$' : 'U$'}
                {invoice.amount.toFixed(2)}
              </span>
              <span className="text-gray-500">{invoice.metadata.payment_method}</span>
              <span
                className={`px-2 py-1 rounded-full text-xs ${
                  invoice.status === 'generated'
                    ? 'bg-green-100 text-green-800'
                    : invoice.status === 'pending'
                      ? 'bg-yellow-100 text-yellow-800'
                      : 'bg-red-100 text-red-800'
                }`}
              >
                {invoice.status === 'generated'
                  ? 'Generada'
                  : invoice.status === 'pending'
                    ? 'Pendiente'
                    : 'Fallida'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {invoice.status === 'generated' && invoice.pdf_url ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDownloadInvoice(invoice.pdf_url!)}
              >
                <Download className="w-4 h-4 mr-2" />
                Descargar
              </Button>
            ) : invoice.status === 'pending' ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleGenerateInvoice(invoice.payment_id)}
                disabled={generating === invoice.payment_id}
              >
                {generating === invoice.payment_id ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Generando...
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4 mr-2" />
                    Generar
                  </>
                )}
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>
                Error
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
