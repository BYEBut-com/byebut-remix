import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { whatsappChannel, whatsappEnabled } from './twilioWhatsApp.js';

vi.mock('twilio', () => ({
  default: Object.assign(
    vi.fn(() => ({ messages: { create: vi.fn() } })),
    { validateRequest: vi.fn(() => true) }
  ),
}));

import twilio from 'twilio';
const mockedValidate = vi.mocked((twilio as any).validateRequest);

function req(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return { body, headers, originalUrl: '/api/v1/bots/whatsapp' } as never;
}

describe('FactCheckBot whatsapp channel (Twilio)', () => {
  beforeEach(() => {
    mockedValidate.mockReset().mockReturnValue(true);
    process.env.TWILIO_ACCOUNT_SID = 'ACtest';
    process.env.TWILIO_AUTH_TOKEN = 'token';
    process.env.TWILIO_FROM_NUMBER = '+15550001111';
    delete process.env.TWILIO_WHATSAPP_FROM;
  });

  it('enabled con credenciales', () => {
    expect(whatsappEnabled()).toBe(true);
    delete process.env.TWILIO_ACCOUNT_SID;
    expect(whatsappEnabled()).toBe(false);
  });

  it('match exige From y Body', () => {
    expect(whatsappChannel.match(req({ From: 'whatsapp:+1', Body: 'hola' }))).toBe(true);
    expect(whatsappChannel.match(req({ From: 'whatsapp:+1' }))).toBe(false);
    expect(whatsappChannel.match(req({}))).toBe(false);
  });

  it('normalize limpia prefijo whatsapp: del sender', async () => {
    const msg = await whatsappChannel.normalize(
      req({ From: 'whatsapp:+5491100000000', Body: 'la inflación fue 4.9%' })
    );
    expect(msg?.channel).toBe('whatsapp');
    expect(msg?.senderId).toBe('+5491100000000');
    expect(msg?.text).toContain('inflación');
  });

  it('normalize marca imagen cuando hay media', async () => {
    const msg = await whatsappChannel.normalize(
      req({
        From: 'whatsapp:+1',
        Body: '',
        NumMedia: '1',
        MediaUrl0: 'https://api.twilio.com/media/ME1',
        MediaContentType0: 'image/jpeg',
      })
    );
    expect(msg?.mediaKind).toBe('image');
    expect(msg?.mediaUrl).toContain('ME1');
  });

  it('verify usa validateRequest con la URL configurada', () => {
    process.env.TWILIO_WEBHOOK_URL = 'https://byebut.com/api/v1/bots/whatsapp';
    const ok = whatsappChannel.verify!(
      req({ From: 'x', Body: 'y' }, { 'x-twilio-signature': 'sig' })
    );
    expect(ok).toBe(true);
    expect(mockedValidate).toHaveBeenCalledWith(
      'token',
      'sig',
      'https://byebut.com/api/v1/bots/whatsapp',
      expect.any(Object)
    );
  });

  it('verify rechaza sin firma', () => {
    const ok = whatsappChannel.verify!(req({ From: 'x', Body: 'y' }));
    expect(ok).toBe(false);
  });
});
