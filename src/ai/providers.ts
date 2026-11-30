import type { AiFile, ChatMsg } from '../store';

/** Every AI service Mimar can talk to. All but Claude have a free tier. */
export type ProviderId = 'gemini' | 'openrouter' | 'groq' | 'pollinations' | 'claude';
export type ProviderPick = 'auto' | ProviderId;

export type ProviderInfo = {
  id: ProviderId;
  name: string;
  free: boolean;
  /** false: works without any key */
  needsKey: boolean;
  keyUrl?: string;
  placeholder?: string;
  /** Tried in order: when one is busy, the next one answers. */
  models: string[];
  /** Reads PDF files natively (others get the rendered pages as images). */
  pdf: boolean;
};

export const PROVIDERS: ProviderInfo[] = [
  { id: 'gemini', name: 'Google Gemini', free: true, needsKey: true, keyUrl: 'https://aistudio.google.com/app/apikey', placeholder: 'AIza…', pdf: true,
    models: ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'] },
  { id: 'openrouter', name: 'OpenRouter', free: true, needsKey: true, keyUrl: 'https://openrouter.ai/keys', placeholder: 'sk-or-…', pdf: false,
    models: ['openrouter/free'] },
  { id: 'groq', name: 'Groq', free: true, needsKey: true, keyUrl: 'https://console.groq.com/keys', placeholder: 'gsk_…', pdf: false,
    models: ['meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct'] },
  { id: 'claude', name: 'Anthropic Claude', free: false, needsKey: true, keyUrl: 'https://console.anthropic.com/settings/keys', placeholder: 'sk-ant-…', pdf: true,
    models: ['claude-sonnet-5-5', 'claude-haiku-5-5'] },
  { id: 'pollinations', name: 'Pollinations', free: true, needsKey: false, pdf: false, models: ['openai'] },
];
export const PROVIDER = Object.fromEntries(PROVIDERS.map((p) => [p.id, p])) as Record<ProviderId, ProviderInfo>;

/** Which services to try, best first: the chosen one, then every other one that has a key, then the no-key one. */
export function chain(pick: ProviderPick, keys: Partial<Record<ProviderId, string>>): ProviderId[] {
  const usable = PROVIDERS.filter((p) => !p.needsKey || keys[p.id]).map((p) => p.id);
  if (pick !== 'auto' && usable.includes(pick)) return [pick, ...usable.filter((x) => x !== pick)];
  return usable;
}

export type CallOpts = { system: string; messages: ChatMsg[]; maxTokens?: number };
export class AiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}
/** Busy or out of quota: worth trying another model or service. */
const transient = (st?: number) => st === undefined || st === 0 || st === 404 || st === 408 || st === 429 || st >= 500;

async function post(url: string, headers: Record<string, string>, body: unknown, timeoutMs = 120_000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctl.signal });
  } catch (e) {
    throw new AiError(ctl.signal.aborted ? 'timeout' : `network: ${e instanceof Error ? e.message : e}`, 0);
  } finally {
    clearTimeout(timer);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = json?.error?.message ?? json?.message ?? (typeof json?.error === 'string' ? json.error : `HTTP ${res.status}`);
    throw new AiError(String(msg), res.status);
  }
  return json;
}

/** Images every model can see: photos as they are, PDFs as their rendered pages. */
function imagesOf(f: AiFile): { mime: string; data: string }[] {
  if (f.kind === 'image') return [{ mime: f.mime, data: f.data }];
  return (f.pages ?? []).map((data) => ({ mime: 'image/jpeg', data }));
}
/** The PDF's own text (dimension labels, room names) with positions, appended to the message. */
function withText(m: ChatMsg): string {
  const layers = (m.files ?? []).map((f) => f.textLayer).filter(Boolean);
  const text = m.text || '.';
  return layers.length ? `${text}\n\n---\nTEXT EXTRACTED FROM THE ATTACHED PLAN (exact, use it for dimensions):\n${layers.join('\n')}` : text;
}

async function gemini(model: string, key: string, o: CallOpts): Promise<string> {
  const contents = o.messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [
      ...(m.files ?? []).flatMap((f) => (f.kind === 'pdf' ? [{ inline_data: { mime_type: 'application/pdf', data: f.data } }] : [{ inline_data: { mime_type: f.mime, data: f.data } }])),
      { text: withText(m) },
    ],
  }));
  const json = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { 'x-goog-api-key': key }, {
    systemInstruction: { parts: [{ text: o.system }] },
    contents,
    generationConfig: { maxOutputTokens: o.maxTokens ?? 8192, temperature: 0.3 },
  });
  const parts = (json?.candidates?.[0]?.content?.parts ?? []) as { text?: string; thought?: boolean }[];
  const text = parts.filter((x) => !x.thought).map((x) => x.text ?? '').join('');
  if (!text) throw new AiError(json?.candidates?.[0]?.finishReason ?? json?.promptFeedback?.blockReason ?? 'empty reply', 0);
  return text;
}

async function claude(model: string, key: string, o: CallOpts): Promise<string> {
  const messages = o.messages.map((m) => ({
    role: m.role,
    content: [
      ...(m.files ?? []).map((f) =>
        f.kind === 'pdf'
          ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: f.data } }
          : { type: 'image', source: { type: 'base64', media_type: f.mime, data: f.data } },
      ),
      { type: 'text', text: withText(m) },
    ],
  }));
  const json = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, {
    model, max_tokens: o.maxTokens ?? 8192, system: o.system, messages,
  });
  const text = ((json?.content ?? []) as { type: string; text?: string }[]).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  if (!text) throw new AiError('empty reply', 0);
  return text;
}

const OPENAI_URL: Partial<Record<ProviderId, string>> = {
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  pollinations: 'https://text.pollinations.ai/openai',
};

async function openaiStyle(id: ProviderId, model: string, key: string | undefined, o: CallOpts): Promise<string> {
  const maxImages = id === 'groq' ? 5 : 8;
  let budget = maxImages;
  const messages = [
    { role: 'system', content: o.system },
    ...o.messages.map((m) => {
      const imgs = (m.files ?? []).flatMap(imagesOf).slice(0, budget);
      budget -= imgs.length;
      return {
        role: m.role,
        content: imgs.length
          ? [{ type: 'text', text: withText(m) }, ...imgs.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mime};base64,${i.data}` } }))]
          : withText(m),
      };
    }),
  ];
  const headers: Record<string, string> = key ? { authorization: `Bearer ${key}` } : {};
  if (id === 'openrouter') Object.assign(headers, { 'x-title': 'Mimar AI', 'http-referer': 'https://github.com/aboyonismohamed7-sketch/mimar' });
  const json = await post(OPENAI_URL[id]!, headers, {
    model, messages, temperature: 0.3, max_tokens: Math.min(o.maxTokens ?? 8192, id === 'groq' ? 8192 : 16000),
  });
  const c = json?.choices?.[0]?.message?.content;
  const text = Array.isArray(c) ? c.map((x: { text?: string }) => x.text ?? '').join('') : String(c ?? '');
  if (!text.trim()) throw new AiError('empty reply', 0);
  return text;
}

function once(id: ProviderId, model: string, key: string | undefined, o: CallOpts) {
  if (id === 'gemini') return gemini(model, key!, o);
  if (id === 'claude') return claude(model, key!, o);
  return openaiStyle(id, model, key, o);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type AiResult = { text: string; provider: ProviderId; model: string };

/**
 * Asks the chosen service; when a model is busy, out of quota or gone it tries the next model,
 * then the next service. Only a wrong key or a bad request stops early (for that service).
 */
export async function callAI(
  pick: ProviderPick,
  keys: Partial<Record<ProviderId, string>>,
  o: CallOpts,
  opts: { pause?: (ms: number) => Promise<unknown>; onTry?: (p: ProviderId, model: string) => void } = {},
): Promise<AiResult> {
  const pause = opts.pause ?? sleep;
  const order = chain(pick, keys);
  const failures: { provider: ProviderId; model: string; message: string; status?: number }[] = [];
  for (const id of order) {
    const info = PROVIDER[id];
    service: for (const [mi, model] of info.models.entries()) {
      for (let attempt = 0; attempt < 2; attempt++) {
        opts.onTry?.(id, model);
        try {
          return { text: await once(id, model, keys[id], o), provider: id, model };
        } catch (e) {
          const st = e instanceof AiError ? e.status : 0;
          failures.push({ provider: id, model, message: e instanceof Error ? e.message : String(e), status: st });
          if (!transient(st)) break service; // wrong key / bad request: skip this service
          if (st === 503 && attempt === 0 && mi === 0) {
            await pause(1200);
            continue;
          }
          break; // next model
        }
      }
    }
  }
  throw new AllFailed(failures);
}

type Failure = { provider: ProviderId; model: string; message: string; status?: number };
export class AllFailed extends Error {
  failures: Failure[];
  constructor(failures: Failure[]) {
    super(failures.map((f) => `${PROVIDER[f.provider].name}: ${f.message}`).join(' | ') || 'no AI service');
    this.failures = failures;
  }
  /** Why it failed, for a friendly message. */
  get kind(): 'nokey' | 'badkey' | 'busy' {
    if (!this.failures.length) return 'nokey';
    if (this.failures.every((f) => f.status === 400 || f.status === 401 || f.status === 403)) return 'badkey';
    return 'busy';
  }
}
