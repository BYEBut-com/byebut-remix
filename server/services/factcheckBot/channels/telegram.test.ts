import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import axios from 'axios';
import { telegramChannel, telegramEnabled } from './telegram.js';

vi.mock('axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

const mockedPost = vi.mocked(axios.post);

function req(body: unknown, headers: Record<string, string> = {}) {
  return { body, headers } as never;
}

describe('FactCheckBot telegram channel', () => {
  beforeEach(() => {
    mockedPost.mockReset();
    process.env.TELEGRAM_BOT_TOKEN = 'test-token';
    process.env.TELEGRAM_WEBHOOK_SECRET = 's3cr3t';
  });

  it('enabled solo con token + secret', () => {
    expect(telegramEnabled()).toBe(true);
    delete process.env.TELEGRAM_BOT_TOKEN;
    expect(telegramEnabled()).toBe(false);
  });

  it('verify exige el secret token exacto', () => {
    expect(telegramChannel.verify!(req({}, { 'x-telegram-bot-api-secret-token': 's3cr3t' }))).toBe(true);
    expect(telegramChannel.verify!(req({}, { 'x-telegram-bot-api-secret-token': 'wrong' }))).toBe(false);
    expect(telegramChannel.verify!(req({}, {}))).toBe(false);
  });

  it('match solo con message', () => {
    expect(telegramChannel.match(req({ update_id: 1 }))).toBe(false);
    expect(telegramChannel.match(req({ message: { message_id: 1 } }))).toBe(true);
  });

  it('normalize extrae senderId, text y caption', async () => {
    const msg = await telegramChannel.normalize(
      req({
        update_id: 1,
        message: {
          message_id: 5,
          from: { id: 777, username: 'pepe' },
          chat: { id: 777 },
          text: 'la inflación fue 4.9%',
        },
      })
    );
    expect(msg?.channel).toBe('telegram');
    expect(msg?.senderId).toBe('777');
    expect(msg?.text).toContain('inflación');
  });

  it('normalize con foto marca mediaKind image y resuelve file url', async () => {
    vi.mocked(axios.get).mockResolvedValueOnce({
      data: { ok: true, result: { file_path: 'photos/file_1.jpg' } },
    } as never);
    const msg = await telegramChannel.normalize(
      req({
        message: {
          message_id: 6,
          from: { id: 777 },
          chat: { id: 777 },
          caption: 'es fake?',
          photo: [{ file_id: 'small' }, { file_id: 'big' }],
        },
      })
    );
    expect(msg?.mediaKind).toBe('image');
    expect(msg?.mediaUrl).toContain('photos/file_1.jpg');
    expect(msg?.caption).toBe('es fake?');
  });

  it('send llama sendMessage con parse_mode Markdown', async () => {
    mockedPost.mockResolvedValueOnce({ data: { ok: true } } as never);
    await telegramChannel.send('777', '*Hola* veredicto');
    expect(mockedPost).toHaveBeenCalledWith(
      expect.stringContaining('/bottest-token/sendMessage'),
      expect.objectContaining({ chat_id: '777', parse_mode: 'Markdown' }),
      expect.anything()
    );
  });

  it('send reintenta sin parse_mode si Telegram rechaza Markdown', async () => {
    mockedPost
      .mockRejectedValueOnce(new Error('400 bad markdown'))
      .mockResolvedValueOnce({ data: { ok: true } } as never);
    await telegramChannel.send('777', 'texto [raro] _sub_');
    expect(mockedPost).toHaveBeenCalledTimes(2);
    const second = mockedPost.mock.calls[1][1] as Record<string, unknown>;
    expect(second.parse_mode).toBeUndefined();
  });
});
