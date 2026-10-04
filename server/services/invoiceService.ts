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
    const payment = await getPaymentById(paymentId) as PaymentDetails;

    if (!payment) {
      throw new Error('Payment not found');
    }

    if (payment.status !== 'approved') {
      throw new Error(`Cannot generate invoice for payment with status ${payment.status}`);
    }

    // Verificar si ya existe una factura para este pago
    const { data: existingInvoice } = await supabaseAdmin
      .from('invoices')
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
      .from('invoices')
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
      .from('invoices')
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
 * Genera PDF de factura (placeholder)
 * TODO: Implementar con jsPDF o similar
 */
async function generateInvoicePDF(invoiceId: string, payment: PaymentDetails): Promise<string> {
  // Placeholder: Retornar URL ficticia
  // En producción, esto generaría un PDF real y lo subiría a storage
  const pdfUrl = `https://storage.byebut.com/invoices/${invoiceId}.pdf`;
  
  logger.info('[InvoiceService] PDF generation placeholder:', { invoiceId, pdfUrl });
  
  return pdfUrl;
}

/**
 * Obtiene todas las facturas de un usuario
 */
export async function getUserInvoices(userId: string): Promise<InvoiceData[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from('invoices')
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
      .from('invoices')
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
    const payment = await getPaymentById(invoice.payment_id) as PaymentDetails;

    // Regenerar PDF
    const pdfUrl = await generateInvoicePDF(invoice.id, payment);

    // Actualizar factura
    const { data: updatedInvoice, error: updateError } = await supabaseAdmin
      .from('invoices')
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
