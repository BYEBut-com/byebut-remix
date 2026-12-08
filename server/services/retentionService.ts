/**
 * Retention Service - Customer Retention Campaigns
 *
 * Purpose:
 * - Manage automated email sequences for user retention
 * - Segment users by churn risk
 * - Provide personalized retention offers
 * - Track campaign effectiveness and user engagement
 *
 * Requirements: FASE 4 - Reduce churn through targeted retention campaigns
 */

import { supabaseAdmin } from './supabaseClient.js';
import { sendEmail } from './emailService.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface RetentionSequence {
  id: string;
  name: string;
  description: string;
  trigger: 'signup' | 'trial_start' | 'trial_end' | 'payment_failure' | 'inactivity' | 'churn_risk';
  targetSegment: 'new_users' | 'trial_users' | 'active_users' | 'at_risk' | 'churned';
  schedule: RetentionEmail[];
  enabled: boolean;
  priority: number;
}

export interface RetentionEmail {
  dayOffset: number; // Days from trigger
  subject: string;
  template: string;
  offer?: RetentionOffer;
}

export interface RetentionOffer {
  type: 'discount' | 'free_months' | 'feature_upgrade' | 'plan_downgrade';
  value: number;
  expiryDays: number;
  promoCode?: string;
}

export interface ChurnRiskProfile {
  userId: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  riskScore: number; // 0-100
  factors: {
    engagementDrop: number;
    paymentIssues: number;
    supportTickets: number;
    competitorActivity: number;
    usageDecline: number;
  };
  lastCalculated: string;
  predictedChurnDate?: string;
}

export interface RetentionCampaignEvent {
  id: string;
  userId: string;
  sequenceId: string;
  emailId: string;
  sentAt: string;
  openedAt?: string;
  clickedAt?: string;
  convertedAt?: string;
  offerUsed?: string;
}

// ─── Retention Sequences ─────────────────────────────────────────────────────

const RETENTION_SEQUENCES: RetentionSequence[] = [
  {
    id: 'new_user_onboarding',
    name: 'New User Onboarding',
    description: 'Welcome sequence for new signups',
    trigger: 'signup',
    targetSegment: 'new_users',
    enabled: true,
    priority: 8,
    schedule: [
      {
        dayOffset: 0,
        subject: '¡Bienvenido a ByeBut! 🎉',
        template: 'welcome_email',
      },
      {
        dayOffset: 1,
        subject: 'Consejos para empezar con ByeBut',
        template: 'onboarding_tips',
      },
      {
        dayOffset: 3,
        subject: '¿Cómo te está yendo con ByeBut?',
        template: 'check_in',
        offer: {
          type: 'feature_upgrade',
          value: 0,
          expiryDays: 7,
        },
      },
      {
        dayOffset: 7,
        subject: 'Descubre funciones avanzadas',
        template: 'feature_discovery',
      },
      {
        dayOffset: 14,
        subject: 'Tu progreso esta semana',
        template: 'progress_report',
      },
    ],
  },
  {
    id: 'trial_conversion',
    name: 'Trial Conversion',
    description: 'Convert trial users to paid',
    trigger: 'trial_end',
    targetSegment: 'trial_users',
    enabled: true,
    priority: 9,
    schedule: [
      {
        dayOffset: -3,
        subject: '¡Tu prueba termina en 3 días!',
        template: 'trial_ending_soon',
        offer: {
          type: 'discount',
          value: 20,
          expiryDays: 7,
          promoCode: 'TRIAL20',
        },
      },
      {
        dayOffset: -1,
        subject: 'Último día de tu prueba 🔔',
        template: 'trial_last_day',
        offer: {
          type: 'discount',
          value: 30,
          expiryDays: 3,
          promoCode: 'LASTCHANCE30',
        },
      },
      {
        dayOffset: 0,
        subject: '¡Tu prueba ha terminado',
        template: 'trial_ended',
        offer: {
          type: 'discount',
          value: 25,
          expiryDays: 5,
          promoCode: 'WELCOME25',
        },
      },
      {
        dayOffset: 3,
        subject: 'Te extrañamos... ¿te gustaría volver?',
        template: 'we_miss_you',
        offer: {
          type: 'free_months',
          value: 1,
          expiryDays: 10,
          promoCode: 'COMEBACK1',
        },
      },
    ],
  },
  {
    id: 'at_risk_retention',
    name: 'At-Risk User Retention',
    description: 'Re-engage users showing churn signals',
    trigger: 'churn_risk',
    targetSegment: 'at_risk',
    enabled: true,
    priority: 10,
    schedule: [
      {
        dayOffset: 0,
        subject: 'Notamos que no has estado activo últimamente',
        template: 'inactivity_notice',
        offer: {
          type: 'discount',
          value: 15,
          expiryDays: 7,
          promoCode: 'STAY15',
        },
      },
      {
        dayOffset: 3,
        subject: 'Novedades en ByeBut que te podrían interesar',
        template: 'product_updates',
      },
      {
        dayOffset: 7,
        subject: 'Oferta especial exclusiva para ti',
        template: 'exclusive_offer',
        offer: {
          type: 'discount',
          value: 25,
          expiryDays: 5,
          promoCode: 'EXCLUSIVE25',
        },
      },
      {
        dayOffset: 14,
        subject: '¿Podemos ayudarte a mejorar tu experiencia?',
        template: 'feedback_request',
      },
    ],
  },
  {
    id: 'payment_recovery',
    name: 'Payment Failure Recovery',
    description: 'Recover users after payment issues',
    trigger: 'payment_failure',
    targetSegment: 'active_users',
    enabled: true,
    priority: 9,
    schedule: [
      {
        dayOffset: 0,
        subject: 'Problema con tu pago - Solución rápida',
        template: 'payment_issue',
        offer: {
          type: 'discount',
          value: 10,
          expiryDays: 3,
          promoCode: 'PAYMENTFIX10',
        },
      },
      {
        dayOffset: 2,
        subject: '¿Necesitas ayuda con tu pago?',
        template: 'payment_support',
      },
    ],
  },
];

// ─── Churn Risk Calculation ─────────────────────────────────────────────────

/**
 * Calculate churn risk for a user based on multiple factors
 */
export async function calculateChurnRisk(userId: string): Promise<ChurnRiskProfile> {
  try {
    // Get user data and engagement metrics
    const { data: userData, error: userError } = await supabaseAdmin
      .from('profiles')
      .select('*, subscriptions(*), devices(*)')
      .eq('id', userId)
      .single();

    if (userError || !userData) {
      console.error('[Retention] Error fetching user data:', userError);
      return createDefaultRiskProfile(userId);
    }

    // Calculate individual risk factors
    const engagementDrop = await calculateEngagementDrop(userId);
    const paymentIssues = await calculatePaymentIssues(userId);
    const supportTickets = await calculateSupportTickets(userId);
    const usageDecline = await calculateUsageDecline(userId);
    const competitorActivity = await calculateCompetitorActivity(userId);

    // Calculate overall risk score (weighted average)
    const riskScore =
      engagementDrop * 0.3 +
      paymentIssues * 0.25 +
      supportTickets * 0.2 +
      usageDecline * 0.15 +
      competitorActivity * 0.1;

    // Determine risk level
    let riskLevel: 'low' | 'medium' | 'high' | 'critical';
    if (riskScore >= 80) riskLevel = 'critical';
    else if (riskScore >= 60) riskLevel = 'high';
    else if (riskScore >= 40) riskLevel = 'medium';
    else riskLevel = 'low';

    // Predict churn date if risk is high
    let predictedChurnDate: string | undefined;
    if (riskLevel === 'high' || riskLevel === 'critical') {
      const daysToChurn = Math.max(7, 30 - riskScore / 3); // Higher score = sooner churn
      predictedChurnDate = new Date(Date.now() + daysToChurn * 24 * 60 * 60 * 1000).toISOString();
    }

    const profile: ChurnRiskProfile = {
      userId,
      riskLevel,
      riskScore: Math.round(riskScore),
      factors: {
        engagementDrop: Math.round(engagementDrop),
        paymentIssues: Math.round(paymentIssues),
        supportTickets: Math.round(supportTickets),
        competitorActivity: Math.round(competitorActivity),
        usageDecline: Math.round(usageDecline),
      },
      lastCalculated: new Date().toISOString(),
      predictedChurnDate,
    };

    // Save profile to database
    await saveChurnRiskProfile(profile);

    return profile;
  } catch (error) {
    console.error('[Retention] Error calculating churn risk:', error);
    return createDefaultRiskProfile(userId);
  }
}

/**
 * Calculate engagement drop (0-100)
 */
async function calculateEngagementDrop(userId: string): Promise<number> {
  try {
    // Get engagement data for last 30 days vs previous 30 days
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();

    const { data: recentEngagement } = await supabaseAdmin
      .from('engagement_logs')
      .select('minutes')
      .eq('user_id', userId)
      .gte('date', thirtyDaysAgo);

    const { data: previousEngagement } = await supabaseAdmin
      .from('engagement_logs')
      .select('minutes')
      .eq('user_id', userId)
      .gte('date', sixtyDaysAgo)
      .lt('date', thirtyDaysAgo);

    const recentTotal = recentEngagement?.reduce((sum, log) => sum + (log.minutes || 0), 0) || 0;
    const previousTotal =
      previousEngagement?.reduce((sum, log) => sum + (log.minutes || 0), 0) || 0;

    if (previousTotal === 0) return 0;

    const dropPercentage = ((previousTotal - recentTotal) / previousTotal) * 100;
    return Math.min(100, Math.max(0, dropPercentage));
  } catch (error) {
    console.error('[Retention] Error calculating engagement drop:', error);
    return 0;
  }
}

/**
 * Calculate payment issues score (0-100)
 */
async function calculatePaymentIssues(userId: string): Promise<number> {
  try {
    const { data: dunningState } = await supabaseAdmin
      .from('dunning_states')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (!dunningState) return 0;

    const failedPaymentCount = dunningState.failed_payment_count || 0;
    const score = Math.min(100, failedPaymentCount * 25); // Each failed payment = 25 points
    return score;
  } catch (error) {
    console.error('[Retention] Error calculating payment issues:', error);
    return 0;
  }
}

/**
 * Calculate support tickets impact (0-100)
 */
async function calculateSupportTickets(userId: string): Promise<number> {
  try {
    const { data: tickets } = await supabaseAdmin
      .from('support_tickets')
      .select('id, sentiment')
      .eq('user_id', userId)
      .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());

    if (!tickets || tickets.length === 0) return 0;

    const negativeTickets = tickets.filter((t) => t.sentiment === 'negative').length;
    const score = Math.min(100, (negativeTickets / Math.max(1, tickets.length)) * 100);
    return score;
  } catch (error) {
    console.error('[Retention] Error calculating support tickets:', error);
    return 0;
  }
}

/**
 * Calculate usage decline (0-100)
 */
async function calculateUsageDecline(userId: string): Promise<number> {
  try {
    const { data: devices } = await supabaseAdmin
      .from('devices_unified')
      .select('last_heartbeat')
      .eq('owner_id', userId);

    if (!devices || devices.length === 0) return 50; // No devices = medium risk

    const now = Date.now();
    const inactiveDevices = devices.filter(
      (d) =>
        !d.last_heartbeat || new Date(d.last_heartbeat).getTime() < now - 7 * 24 * 60 * 60 * 1000
    ).length;

    const score = (inactiveDevices / devices.length) * 100;
    return score;
  } catch (error) {
    console.error('[Retention] Error calculating usage decline:', error);
    return 0;
  }
}

/**
 * Calculate competitor activity
 *
 * No existe fuente de señal real de actividad de competidores — antes
 // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
 * devolvía Math.random()*20, lo que metía ruido aleatorio en el risk score
 * persistido. Se devuelve 0 hasta tener una señal real.
 */
async function calculateCompetitorActivity(_userId: string): Promise<number> {
  return 0;
}

/**
 * Save churn risk profile to database
 */
async function saveChurnRiskProfile(profile: ChurnRiskProfile): Promise<void> {
  try {
    const { error } = await supabaseAdmin.from('churn_risk_profiles').upsert({
      user_id: profile.userId,
      risk_level: profile.riskLevel,
      risk_score: profile.riskScore,
      factors: profile.factors,
      last_calculated: profile.lastCalculated,
      predicted_churn_date: profile.predictedChurnDate,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      console.error('[Retention] Error saving churn risk profile:', error);
    }
  } catch (error) {
    console.error('[Retention] Error saving churn risk profile:', error);
  }
}

function createDefaultRiskProfile(userId: string): ChurnRiskProfile {
  return {
    userId,
    riskLevel: 'low',
    riskScore: 0,
    factors: {
      engagementDrop: 0,
      paymentIssues: 0,
      supportTickets: 0,
      competitorActivity: 0,
      usageDecline: 0,
    },
    lastCalculated: new Date().toISOString(),
  };
}

// ─── User Segmentation ───────────────────────────────────────────────────────

/**
 * Segment users by churn risk
 */
export async function segmentUsersByRisk(): Promise<{
  low: string[];
  medium: string[];
  high: string[];
  critical: string[];
}> {
  try {
    const { data, error } = await supabaseAdmin
      .from('churn_risk_profiles')
      .select('user_id, risk_level')
      .gte('last_calculated', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString());

    if (error || !data) {
      console.error('[Retention] Error fetching risk profiles:', error);
      return { low: [], medium: [], high: [], critical: [] };
    }

    const segments = {
      low: data.filter((p) => p.risk_level === 'low').map((p) => p.user_id),
      medium: data.filter((p) => p.risk_level === 'medium').map((p) => p.user_id),
      high: data.filter((p) => p.risk_level === 'high').map((p) => p.user_id),
      critical: data.filter((p) => p.risk_level === 'critical').map((p) => p.user_id),
    };

    return segments;
  } catch (error) {
    console.error('[Retention] Error segmenting users:', error);
    return { low: [], medium: [], high: [], critical: [] };
  }
}

/**
 * Get users eligible for a specific retention sequence
 */
export async function getUsersForSequence(sequenceId: string): Promise<string[]> {
  const sequence = RETENTION_SEQUENCES.find((s) => s.id === sequenceId);
  if (!sequence) return [];

  try {
    let query = supabaseAdmin.from('profiles').select('id');

    // Apply segment filters
    switch (sequence.targetSegment) {
      case 'new_users':
        query = query.gte(
          'created_at',
          new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
        );
        break;
      case 'trial_users':
        query = query.in('subscriptions.plan_type', ['trial']);
        break;
      case 'at_risk':
        const highRiskUsers = await segmentUsersByRisk();
        return [...highRiskUsers.high, ...highRiskUsers.critical];
      case 'churned':
        query = query.eq('subscriptions.status', 'cancelled');
        break;
    }

    const { data, error } = await query;
    if (error || !data) return [];

    return data.map((u) => u.id);
  } catch (error) {
    console.error('[Retention] Error getting users for sequence:', error);
    return [];
  }
}

// ─── Email Campaign Management ───────────────────────────────────────────────

/**
 * Send retention email to user
 */
export async function sendRetentionEmail(
  userId: string,
  emailTemplate: RetentionEmail,
  sequenceId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // Get user email
    const { data: userData, error: userError } = await supabaseAdmin
      .from('profiles')
      .select('email, display_name')
      .eq('id', userId)
      .single();

    if (userError || !userData) {
      return { success: false, error: 'User not found' };
    }

    // Generate email content based on template
    const { htmlContent, textContent } = generateRetentionEmailContent(
      emailTemplate.template,
      userData.display_name || userData.email.split('@')[0],
      emailTemplate.offer
    );

    // Send email
    const result = await sendEmail({
      to: userData.email,
      subject: emailTemplate.subject,
      htmlContent: htmlContent,
      textContent: textContent,
    });

    if (result) {
      // Track email sent
      await trackRetentionEvent(userId, sequenceId, emailTemplate.dayOffset.toString(), 'sent');
      return { success: true };
    }

    return { success: false, error: 'Failed to send email' };
  } catch (error: any) {
    console.error('[Retention] Error sending retention email:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Generate email content for retention templates
 */
function generateRetentionEmailContent(
  template: string,
  recipientName: string,
  offer?: RetentionOffer
): { htmlContent: string; textContent: string } {
  const greeting = `Hola ${recipientName},`;

  // Generate content based on template type
  const templates: Record<string, { html: string; text: string }> = {
    welcome_email: {
      html: generateWelcomeEmailHTML(greeting),
      text: generateWelcomeEmailText(greeting),
    },
    trial_ending_soon: {
      html: generateTrialEndingHTML(greeting, offer),
      text: generateTrialEndingText(greeting, offer),
    },
    inactivity_notice: {
      html: generateInactivityHTML(greeting, offer),
      text: generateInactivityText(greeting, offer),
    },
    // Add more templates as needed
  };

  const templateContent = templates[template] || {
    html: `<p>${greeting}</p><p>Este es un mensaje de ByeBut.</p>`,
    text: `${greeting}\n\nEste es un mensaje de ByeBut.`,
  };

  return {
    htmlContent: templateContent.html,
    textContent: templateContent.text,
  };
}

// Email template generators
function generateWelcomeEmailHTML(greeting: string): string {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Bienvenido a ByeBut</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { text-align: center; padding: 20px 0; border-bottom: 2px solid #4F46E5; }
        .logo { font-size: 32px; font-weight: bold; color: #4F46E5; }
        .content { padding: 30px 0; }
        .cta { background: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block; }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="logo">🛡️ ByeBut</div>
      </div>
      <div class="content">
        <h2>${greeting}</h2>
        <p>¡Bienvenido a ByeBut! Estamos emocionados de tenerte con nosotros.</p>
        <p>ByeBut te ayudará a proteger a tu familia en el mundo digital con herramientas avanzadas de control parental y monitoreo.</p>
        <h3>Próximos pasos:</h3>
        <ul>
          <li>Configura tu primer dispositivo</li>
          <li>Añade miembros de tu familia</li>
          <li>Explora nuestras funciones de monitoreo</li>
        </ul>
        <div style="text-align: center; margin: 30px 0;">
          <a href="https://byebut.com/dashboard" class="cta">Comenzar a usar ByeBut</a>
        </div>
        <p>Si tienes alguna pregunta, estamos aquí para ayudarte.</p>
        <p>¡Bienvenido a la familia ByeBut!</p>
      </div>
    </body>
    </html>
  `;
}

function generateWelcomeEmailText(greeting: string): string {
  return `
ByeBut - ¡Bienvenido!
======================

${greeting}

¡Bienvenido a ByeBut! Estamos emocionados de tenerte con nosotros.

ByeBut te ayudará a proteger a tu familia en el mundo digital con herramientas avanzadas de control parental y monitoreo.

Próximos pasos:
• Configura tu primer dispositivo
• Añade miembros de tu familia
• Explora nuestras funciones de monitoreo

Comienza a usar ByeBut: https://byebut.com/dashboard

Si tienes alguna pregunta, estamos aquí para ayudarte.

¡Bienvenido a la familia ByeBut!
  `.trim();
}

function generateTrialEndingHTML(greeting: string, offer?: RetentionOffer): string {
  const offerText = offer
    ? `<div style="background: #D1FAE5; border-left: 4px solid #10B981; padding: 12px; margin: 20px 0;">
        <strong>🎁 Oferta especial:</strong> Usa el código <strong>${offer.promoCode}</strong> para obtener un ${offer.value}% de descuento.
       </div>`
    : '';

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Tu prueba está terminando</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { text-align: center; padding: 20px 0; border-bottom: 2px solid #4F46E5; }
        .logo { font-size: 32px; font-weight: bold; color: #4F46E5; }
        .warning { background: #FEF3C7; border-left: 4px solid #F59E0B; padding: 12px; margin: 20px 0; }
        .cta { background: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block; }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="logo">🛡️ ByeBut</div>
      </div>
      <div class="content">
        <h2>${greeting}</h2>
        <div class="warning">
          <strong>⚠️ Tu prueba gratuita está terminando</strong><br>
          Tienes solo 3 días restantes de tu prueba de ByeBut.
        </div>
        <p>No pierdas acceso a todas las funciones que has estado usando:</p>
        <ul>
          <li>Monitoreo de dispositivos ilimitado</li>
          <li>Control parental avanzado</li>
          <li>Reportes detallados de actividad</li>
          <li>Soporte prioritario</li>
        </ul>
        ${offerText}
        <div style="text-align: center; margin: 30px 0;">
          <a href="https://byebut.com/pricing?trial=ending" class="cta">Actualizar mi plan ahora</a>
        </div>
        <p>¡No queremos que te pierdas!</p>
      </div>
    </body>
    </html>
  `;
}

function generateTrialEndingText(greeting: string, offer?: RetentionOffer): string {
  const offerText = offer
    ? `\n🎁 OFERTA ESPECIAL: Usa el código ${offer.promoCode} para obtener un ${offer.value}% de descuento.`
    : '';

  return `
ByeBut - Tu prueba está terminando
===================================

${greeting}

⚠️ TU PRUEBA GRATUITA ESTÁ TERMINANDO

Tienes solo 3 días restantes de tu prueba de ByeBut.

No pierdas acceso a todas las funciones que has estado usando:

• Monitoreo de dispositivos ilimitado
• Control parental avanzado
• Reportes detallados de actividad
• Soporte prioritario
${offerText}

Actualiza tu plan ahora: https://byebut.com/pricing?trial=ending

¡No queremos que te pierdas!
  `.trim();
}

function generateInactivityHTML(greeting: string, offer?: RetentionOffer): string {
  const offerText = offer
    ? `<div style="background: #DBEAFE; border-left: 4px solid #3B82F6; padding: 12px; margin: 20px 0;">
        <strong>💙 Oferta de regreso:</strong> ${offer.value}% de descuento con código ${offer.promoCode}
       </div>`
    : '';

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Te extrañamos</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { text-align: center; padding: 20px 0; border-bottom: 2px solid #4F46E5; }
        .logo { font-size: 32px; font-weight: bold; color: #4F46E5; }
        .cta { background: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block; }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="logo">🛡️ ByeBut</div>
      </div>
      <div class="content">
        <h2>${greeting}</h2>
        <p>Notamos que no has estado activo en ByeBut últimamente.</p>
        <p>¿Hay algo en lo que podamos ayudarte? Queremos asegurarnos de que estás sacando el máximo provecho de ByeBut para proteger a tu familia.</p>
        ${offerText}
        <p>Algunas cosas que podrías estar perdiendo:</p>
        <ul>
          <li>Nuevas funciones de monitoreo</li>
          <li>Mejoras en el control parental</li>
          <li>Reportes más detallados</li>
        </ul>
        <div style="text-align: center; margin: 30px 0;">
          <a href="https://byebut.com/dashboard" class="cta">Volver a ByeBut</a>
        </div>
        <p>Estamos aquí para ayudarte a sacar el máximo provecho de ByeBut.</p>
      </div>
    </body>
    </html>
  `;
}

function generateInactivityText(greeting: string, offer?: RetentionOffer): string {
  const offerText = offer
    ? `\n💙 OFERTA DE REGRESO: ${offer.value}% de descuento con código ${offer.promoCode}`
    : '';

  return `
ByeBut - Te extrañamos
======================

${greeting}

Notamos que no has estado activo en ByeBut últimamente.

¿Hay algo en lo que podamos ayudarte? Queremos asegurarnos de que estás sacando el máximo provecho de ByeBut para proteger a tu familia.
${offerText}

Algunas cosas que podrías estar perdiendo:
• Nuevas funciones de monitoreo
• Mejoras en el control parental
• Reportes más detallados

Volver a ByeBut: https://byebut.com/dashboard

Estamos aquí para ayudarte a sacar el máximo provecho de ByeBut.
  `.trim();
}

/**
 * Track retention campaign event
 */
async function trackRetentionEvent(
  userId: string,
  sequenceId: string,
  emailId: string,
  action: 'sent' | 'opened' | 'clicked' | 'converted'
): Promise<void> {
  try {
    const { error } = await supabaseAdmin.from('retention_campaign_events').insert({
      user_id: userId,
      sequence_id: sequenceId,
      email_id: emailId,
      sent_at: new Date().toISOString(),
      [`${action}_at`]: new Date().toISOString(),
    });

    if (error) {
      console.error('[Retention] Error tracking event:', error);
    }
  } catch (error) {
    console.error('[Retention] Error tracking event:', error);
  }
}

// ─── Batch Processing ───────────────────────────────────────────────────────

/**
 * Process all pending retention emails (cron job)
 */
export async function processRetentionCampaigns(): Promise<{
  processed: number;
  successful: number;
  failed: number;
}> {
  let processed = 0;
  let successful = 0;
  let failed = 0;

  for (const sequence of RETENTION_SEQUENCES) {
    if (!sequence.enabled) continue;

    try {
      const users = await getUsersForSequence(sequence.id);

      for (const userId of users) {
        processed++;

        // Find which emails in the sequence are due
        for (const email of sequence.schedule) {
          const shouldSend = await shouldSendRetentionEmail(userId, sequence.id, email.dayOffset);

          if (shouldSend) {
            const result = await sendRetentionEmail(userId, email, sequence.id);

            if (result.success) {
              successful++;
            } else {
              failed++;
            }
          }
        }
      }
    } catch (error) {
      console.error(`[Retention] Error processing sequence ${sequence.id}:`, error);
    }
  }

  console.log(
    `[Retention] Processed ${processed} retention emails: ${successful} successful, ${failed} failed`
  );

  return { processed, successful, failed };
}

/**
 * Check if retention email should be sent to user
 */
async function shouldSendRetentionEmail(
  userId: string,
  sequenceId: string,
  dayOffset: number
): Promise<boolean> {
  try {
    // Check if this email was already sent
    const { data, error } = await supabaseAdmin
      .from('retention_campaign_events')
      .select('*')
      .eq('user_id', userId)
      .eq('sequence_id', sequenceId)
      .eq('email_id', dayOffset.toString())
      .single();

    if (data) return false; // Already sent

    // Check if trigger condition is met
    // This would need to be implemented based on sequence trigger type
    // For now, return true
    return true;
  } catch (error) {
    console.error('[Retention] Error checking if email should be sent:', error);
    return false;
  }
}

export default {
  calculateChurnRisk,
  segmentUsersByRisk,
  getUsersForSequence,
  sendRetentionEmail,
  processRetentionCampaigns,
  RETENTION_SEQUENCES,
};
