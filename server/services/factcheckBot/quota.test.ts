import { describe, it, expect, beforeEach } from 'vitest';
import { hashSender } from './quota.js';
import type { BotChannel } from './types.js';

describe('FactCheckBot quota — hashSender', () => {
  beforeEach(() => {
    process.env.BYEBUT_FC_BOT_HASH_SALT = 'test-salt';
  });

  it('es determinístico y no expone el remitente', () => {
    const a = hashSender('whatsapp', '+5491100000000');
    const b = hashSender('whatsapp', '+5491100000000');
    expect(a).toBe(b);
    expect(a).not.toContain('54911');
    expect(a).toHaveLength(32);
  });

  it('difiere por canal y por remitente', () => {
    const wa = hashSender('whatsapp', '12345');
    const tg = hashSender('telegram', '12345');
    const other = hashSender('whatsapp', '67890');
    expect(wa).not.toBe(tg);
    expect(wa).not.toBe(other);
  });
});
