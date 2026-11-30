import { describe, it, expect, vi, afterEach } from 'vitest';
import { callGemini } from './claude';

const ok = (text: string) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
const fail = (status: number, message: string) => ({ ok: false, status, json: async () => ({ error: { message } }) });
const opts = { key: 'k', model: 'gemini-flash-latest', system: 's', messages: [{ role: 'user' as const, text: 'hi' }] };

afterEach(() => vi.unstubAllGlobals());

describe('callGemini fallback', () => {
  it('retries and falls back to another model when busy', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(fail(503, 'high demand'))
      .mockResolvedValueOnce(fail(503, 'high demand'))
      .mockResolvedValueOnce(ok('done'));
    vi.stubGlobal('fetch', f);
    expect(await callGemini(opts, async () => {})).toBe('done');
    expect(f.mock.calls[2][0]).toContain('gemini-2.5-flash:');
  });
  it('does not retry a bad key', async () => {
    const f = vi.fn().mockResolvedValue(fail(400, 'API key not valid'));
    vi.stubGlobal('fetch', f);
    await expect(callGemini(opts, async () => {})).rejects.toThrow('API key not valid');
    expect(f).toHaveBeenCalledTimes(1);
  });
});
