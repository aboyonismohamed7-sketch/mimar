import { afterEach, describe, expect, it, vi } from 'vitest';
import { AllFailed, callAI, chain } from './providers';

const ok = (text: string) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
const okOpenAI = (text: string) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: text } }] }) });
const fail = (status: number, message: string) => ({ ok: false, status, json: async () => ({ error: { message } }) });
const o = { system: 's', messages: [{ role: 'user' as const, text: 'hi' }] };
const pause = async () => {};

afterEach(() => vi.unstubAllGlobals());

describe('AI services', () => {
  it('orders services: chosen first, keyed ones, then the no-key one', () => {
    expect(chain('auto', { gemini: 'a', groq: 'b' })).toEqual(['gemini', 'groq', 'pollinations']);
    expect(chain('groq', { gemini: 'a', groq: 'b' })).toEqual(['groq', 'gemini', 'pollinations']);
    expect(chain('auto', {})).toEqual(['pollinations']);
  });

  it('retries and falls back to another Gemini model when busy', async () => {
    const f = vi.fn().mockResolvedValueOnce(fail(503, 'high demand')).mockResolvedValueOnce(fail(503, 'high demand')).mockResolvedValueOnce(ok('done'));
    vi.stubGlobal('fetch', f);
    const r = await callAI('auto', { gemini: 'k' }, o, { pause });
    expect(r.text).toBe('done');
    expect(f.mock.calls[2][0]).toContain('gemini-2.5-flash:');
  });

  it('moves to the next service when a key is wrong', async () => {
    const f = vi.fn((url: string) => Promise.resolve(url.includes('googleapis') ? fail(400, 'API key not valid') : okOpenAI('from groq')));
    vi.stubGlobal('fetch', f);
    const r = await callAI('auto', { gemini: 'bad', groq: 'g' }, o, { pause });
    expect(r).toMatchObject({ text: 'from groq', provider: 'groq' });
    expect(f.mock.calls.filter((c) => String(c[0]).includes('googleapis'))).toHaveLength(1);
  });

  it('sends PDF pages as images and the text layer to OpenAI-style services', async () => {
    const f = vi.fn().mockResolvedValue(okOpenAI('ok'));
    vi.stubGlobal('fetch', f);
    const file = { name: 'p.pdf', kind: 'pdf' as const, mime: 'application/pdf', data: 'PDF', pages: ['IMG1', 'IMG2'], textLayer: '[10,20] 420' };
    await callAI('groq', { groq: 'g' }, { system: 's', messages: [{ role: 'user', text: 'read', files: [file] }] }, { pause });
    const body = JSON.parse(f.mock.calls[0][1].body);
    const content = body.messages[1].content;
    expect(content[0].text).toContain('[10,20] 420');
    expect(content.filter((c: { type: string }) => c.type === 'image_url')).toHaveLength(2);
  });

  it('reports a friendly kind when everything fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(fail(503, 'busy')));
    const e = await callAI('auto', { gemini: 'k' }, o, { pause }).catch((x) => x);
    expect(e).toBeInstanceOf(AllFailed);
    expect(e.kind).toBe('busy');
  });
});
