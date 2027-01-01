export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  from?: string;
  tags?: Array<{ name: string; value: string }>;
}

export interface SendEmailResult {
  success: boolean;
  id: string;
  mode: 'live' | 'dev';
  error?: string;
}

const RESEND_API_URL = 'https://api.resend.com/emails';

function getResendApiKey(): string | null {
  const key = process.env.RESEND_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

/**
 * Sends an email via Resend API when RESEND_API_KEY is configured.
 * In dev mode (missing API key), returns a silent mock response without making a network call.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = getResendApiKey();
  if (!apiKey) {
    return {
      success: true,
      id: 'mock-id',
      mode: 'dev',
    };
  }

  const from = input.from || process.env.EMAIL_FROM || 'ByeBut <no-reply@byebut.com>';

  const payload = {
    from,
    to: Array.isArray(input.to) ? input.to : [input.to],
    subject: input.subject,
    html: input.html,
    tags: input.tags,
  };

  try {
    const res = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => '');
      return {
        success: false,
        id: '',
        mode: 'live',
        error: `Resend API error (${res.status}): ${errorText}`,
      };
    }

    const data = (await res.json()) as { id?: string };
    return {
      success: true,
      id: data.id || '',
      mode: 'live',
    };
  } catch (err) {
    return {
      success: false,
      id: '',
      mode: 'live',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
