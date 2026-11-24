/**
 * Invoice Service
 *
 * Genera facturas para pagos realizados:
 * - Factura en formato PDF
 * - Metadata del pago
 * - Información del cliente
 * - Detalles de la suscripción
 */

import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { getPaymentById } from './mercadoPago.js';

interface InvoiceData {
  id: string;
  user_id: string;
  payment_id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'generated' | 'failed';
  generated_at?: string;
  pdf_url?: string;
  metadata: Record<string, any>;
}

interface PaymentDetails {
  id: string;
  status: string;
  transaction_amount: number;
  currency_id: string;
  date_created: string;
  date_approved?: string;
  payment_method_id: string;
  payer: {
    email: string;
    identification?: {
      type: string;
      number: string;
    };
  };
  external_reference?: string;
}

/**
 * Genera una factura para un pago
 */
export async function generateInvoice(paymentId: string, userId: string): Promise<InvoiceData> {
  try {
    // Obtener detalles del pago desde Mercado Pago
    const payment = (await getPaymentById(paymentId)) as PaymentDetails;

    if (!payment) {
      throw new Error('Payment not found');
    }

    if (payment.status !== 'approved') {
      throw new Error(`Cannot generate invoice for payment with status ${payment.status}`);
    }

    // Verificar si ya existe una factura para este pago
    const { data: existingInvoice } = await supabaseAdmin
      .from('payment_invoices')
      .select('*')
      .eq('payment_id', paymentId)
      .single();

    if (existingInvoice) {
      logger.info('[InvoiceService] Invoice already exists:', { invoiceId: existingInvoice.id });
      return existingInvoice;
    }

    // Crear registro de factura en DB
    const invoiceData: Partial<InvoiceData> = {
      user_id: userId,
      payment_id: paymentId,
      amount: payment.transaction_amount,
      currency: payment.currency_id,
      status: 'pending',
      metadata: {
        payment_method: payment.payment_method_id,
        date_created: payment.date_created,
        date_approved: payment.date_approved,
        payer_email: payment.payer.email,
        external_reference: payment.external_reference,
      },
    };

    const { data: invoice, error: insertError } = await supabaseAdmin
      .from('payment_invoices')
      .insert(invoiceData)
      .select()
      .single();

    if (insertError) {
      logger.error('[InvoiceService] Error creating invoice record:', insertError);
      throw insertError;
    }

    // Generar PDF (placeholder - implementar con jsPDF o similar)
    const pdfUrl = await generateInvoicePDF(invoice.id, payment);

    // Actualizar factura con URL del PDF
    const { data: updatedInvoice, error: updateError } = await supabaseAdmin
      .from('payment_invoices')
      .update({
        status: 'generated',
        generated_at: new Date().toISOString(),
        pdf_url: pdfUrl,
      })
      .eq('id', invoice.id)
      .select()
      .single();

    if (updateError) {
      logger.error('[InvoiceService] Error updating invoice:', updateError);
      throw updateError;
    }

    logger.info('[InvoiceService] Invoice generated successfully:', { invoiceId: invoice.id });
    return updatedInvoice;
  } catch (error) {
    logger.error('[InvoiceService] Error generating invoice:', {
      paymentId,
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/**
 * Genera un PDF real de factura (PDF 1.4 minimo, sin dependencias externas)
 * y lo sube a Supabase Storage (bucket `invoices`). Devuelve la URL publica.
 * Lanza error si la generacion o el upload fallan — nunca devuelve URLs falsas.
 */
function buildInvoicePdf(invoiceId: string, payment: PaymentDetails): Buffer {
  const escapePdf = (t: string) =>
    t.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const lines: string[] = [
    'BYEBUT - INVOICE / FACTURA',
    `Invoice ID: ${invoiceId}`,
    `Payment ID: ${payment.id}`,
    `Date: ${payment.date_approved || payment.date_created}`,
    `Amount: ${payment.transaction_amount} ${payment.currency_id}`,
    `Payment method: ${payment.payment_method_id}`,
    `Status: ${payment.status}`,
    `Payer: ${payment.payer?.email ?? 'N/A'}`,
    payment.external_reference ? `Reference: ${payment.external_reference}` : '',
    '',
    'Thank you for your payment.',
  ].filter(Boolean);

  // Content stream: una linea por Td/Tj
  let stream = 'BT /F1 12 Tf 50 750 Td 16 TL\n';
  for (const line of lines) {
    stream += `(${escapePdf(line)}) Tj T*\n`;
  }
  stream += 'ET';

  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return Buffer.from(pdf, 'latin1');
}

async function generateInvoicePDF(invoiceId: string, payment: PaymentDetails): Promise<string> {
  const pdfBytes = buildInvoicePdf(invoiceId, payment);
  const path = `${invoiceId}.pdf`;

  // Asegurar bucket publico `invoices` (idempotente).
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  if (!buckets?.some((b) => b.name === 'invoices')) {
    const { error: bucketError } = await supabaseAdmin.storage.createBucket('invoices', {
      public: true,
      fileSizeLimit: 5 * 1024 * 1024,
    });
    if (bucketError) {
      throw new Error(`Failed to create invoices bucket: ${bucketError.message}`);
    }
  }

  const { error: uploadError } = await supabaseAdmin.storage
    .from('invoices')
    .upload(path, pdfBytes, { contentType: 'application/pdf', upsert: true });

  if (uploadError) {
    throw new Error(`Failed to upload invoice PDF: ${uploadError.message}`);
  }

  const {
    data: { publicUrl },
  } = supabaseAdmin.storage.from('invoices').getPublicUrl(path);

  logger.info('[InvoiceService] PDF generated and uploaded:', { invoiceId, pdfUrl: publicUrl });
  return publicUrl;
}

/**
 * Obtiene todas las facturas de un usuario
 */
export async function getUserInvoices(userId: string): Promise<InvoiceData[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from('payment_invoices')
      .select('*')
      .eq('user_id', userId)
      .order('generated_at', { ascending: false });

    if (error) {
      logger.error('[InvoiceService] Error fetching user invoices:', error);
      throw error;
    }

    return data || [];
  } catch (error) {
    logger.error('[InvoiceService] Error fetching user invoices:', {
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/**
 * Obtiene una factura por ID
 */
export async function getInvoiceById(invoiceId: string): Promise<InvoiceData> {
  try {
    const { data, error } = await supabaseAdmin
      .from('payment_invoices')
      .select('*')
      .eq('id', invoiceId)
      .single();

    if (error) {
      logger.error('[InvoiceService] Error fetching invoice:', error);
      throw error;
    }

    if (!data) {
      throw new Error('Invoice not found');
    }

    return data;
  } catch (error) {
    logger.error('[InvoiceService] Error fetching invoice:', {
      invoiceId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/**
 * Regenera una factura existente
 */
export async function regenerateInvoice(invoiceId: string): Promise<InvoiceData> {
  try {
    const invoice = await getInvoiceById(invoiceId);

    if (!invoice.payment_id) {
      throw new Error('Invoice has no associated payment');
    }

    // Obtener detalles del pago
    const payment = (await getPaymentById(invoice.payment_id)) as PaymentDetails;

    // Regenerar PDF
    const pdfUrl = await generateInvoicePDF(invoice.id, payment);

    // Actualizar factura
    const { data: updatedInvoice, error: updateError } = await supabaseAdmin
      .from('payment_invoices')
      .update({
        status: 'generated',
        generated_at: new Date().toISOString(),
        pdf_url: pdfUrl,
      })
      .eq('id', invoice.id)
      .select()
      .single();

    if (updateError) {
      logger.error('[InvoiceService] Error regenerating invoice:', updateError);
      throw updateError;
    }

    logger.info('[InvoiceService] Invoice regenerated successfully:', { invoiceId });
    return updatedInvoice;
  } catch (error) {
    logger.error('[InvoiceService] Error regenerating invoice:', {
      invoiceId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export default {
  generateInvoice,
  getUserInvoices,
  getInvoiceById,
  regenerateInvoice,
};
