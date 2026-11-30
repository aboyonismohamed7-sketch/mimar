import type { Lang } from '../i18n';
import { takeoff, type Settings } from '../model/quantities';
import { STYLE_IDS } from '../model/styles';
import { type Opening, type Project, type Room, type RoomType, type StyleId, uid } from '../model/types';
import type { AiFile, ChatMsg } from '../store';

const API = 'https://api.anthropic.com/v1/messages';

type Block =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
  | { type: 'document'; source: { type: 'base64'; media_type: 'application/pdf'; data: string } };

const fileBlock = (f: AiFile): Block =>
  f.kind === 'pdf'
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: f.data } }
    : { type: 'image', source: { type: 'base64', media_type: f.mime, data: f.data } };

export async function callClaude(opts: { key: string; model: string; system: string; messages: ChatMsg[]; maxTokens?: number }): Promise<string> {
  const messages = opts.messages.map((m) => ({
    role: m.role,
    content: [...(m.files ?? []).map(fileBlock), { type: 'text', text: m.text || '.' }] as Block[],
  }));
  const res = await fetch(API, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': opts.key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({ model: opts.model, max_tokens: opts.maxTokens ?? 4096, system: opts.system, messages }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
  return (json.content as { type: string; text?: string }[]).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
}

/** Google Gemini (has a free tier with an AI Studio key, no card). Same messages, different wire format. */
async function geminiOnce(model: string, opts: { key: string; system: string; messages: ChatMsg[]; maxTokens?: number }): Promise<string> {
  const contents = opts.messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [...(m.files ?? []).map((f) => ({ inline_data: { mime_type: f.mime, data: f.data } })), { text: m.text || '.' }],
  }));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': opts.key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: opts.system }] },
      contents,
      generationConfig: { maxOutputTokens: opts.maxTokens ?? 4096, temperature: 0.4 },
    }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(json?.error?.message ?? `HTTP ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  const parts = (json?.candidates?.[0]?.content?.parts ?? []) as { text?: string }[];
  const text = parts.map((x) => x.text ?? '').join('');
  if (!text) throw new Error(json?.candidates?.[0]?.finishReason ?? json?.promptFeedback?.blockReason ?? 'empty reply');
  return text;
}

/** Free-tier models that can stand in when one is overloaded (503) or out of quota (429). */
export const GEMINI_FALLBACKS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
const busy = (st?: number) => st === 503 || st === 429 || st === 500 || st === 504;
const skip = (st?: number) => busy(st) || st === 404;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function callGemini(
  opts: { key: string; model: string; system: string; messages: ChatMsg[]; maxTokens?: number },
  pause: (ms: number) => Promise<unknown> = wait,
): Promise<string> {
  const models = [opts.model, ...GEMINI_FALLBACKS.filter((m) => m !== opts.model)];
  let last: unknown;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await geminiOnce(model, opts);
      } catch (e) {
        last = e;
        const st = (e as { status?: number }).status;
        if (!skip(st)) throw e; // bad key, bad request…: retrying won't help
        if (st === 404 || st === 429) break; // try the next model straight away
        if (attempt === 0) await pause(1500);
      }
    }
  }
  throw last;
}

export type Provider = 'gemini' | 'claude';
export const DEFAULT_MODEL: Record<Provider, string> = { gemini: 'gemini-flash-latest', claude: 'claude-sonnet-5-5' };

export function callAI(provider: Provider, opts: Parameters<typeof callClaude>[0]) {
  return provider === 'gemini' ? callGemini(opts) : callClaude(opts);
}

const LANG_NAME: Record<Lang, string> = { ar: 'Arabic (Levantine/Palestinian dialect is welcome)', he: 'Hebrew', en: 'English' };

export function systemPrompt(p: Project, s: Settings, lang: Lang): string {
  const tk = takeoff(p, s);
  return `You are Mimar, an expert assistant for architects, civil engineers and home owners. You combine architecture, quantity surveying (bill of quantities) and interior design.
Answer in the user's language; default ${LANG_NAME[lang]}. Be concise, practical and precise. Use metres, m², m³, kg. Explain engineering reasoning briefly. Never claim a structural design is safe; quantities are estimates.

CURRENT PROJECT (each room has "floor": 0 = ground floor, 1 = first floor…; an upper floor with no rooms repeats the ground floor; plan coordinates in metres, x to the right, y downward, rooms are axis-aligned rectangles on wall centre lines; openings are on a room side n/s/e/w at "offset" metres from the side's start: west end for n/s, north end for e/w):
${JSON.stringify({ name: p.name, floors: p.floors, floorHeight: p.floorHeight, style: p.style, rooms: p.rooms, openings: p.openings })}

CURRENT QUANTITIES (from the app's engine, currency ${s.currency}):
${JSON.stringify({ summary: tk.summary, total: tk.total, lines: tk.lines.map((l) => ({ id: l.id, qty: l.qty, unit: l.unit, cost: l.cost, how: l.how })) })}
ASSUMPTIONS: ${JSON.stringify({ ...s, prices: s.prices })}

TO CHANGE THE PROJECT, end your reply with exactly one fenced block:
\`\`\`mimar-actions
[ ...operations... ]
\`\`\`
Operations:
{"op":"addRoom","room":{"name":"","type":"living|bedroom|kitchen|bath|corridor|balcony|office|storage|other","x":0,"y":0,"w":0,"d":0,"floor":0}}
{"op":"updateRoom","id":"<room id>","patch":{"name"?,"type"?,"x"?,"y"?,"w"?,"d"?}}
{"op":"deleteRoom","id":"<room id>"}
{"op":"addOpening","opening":{"roomId":"","side":"n|s|e|w","offset":0,"width":0.9,"height":2.1,"sill":0,"kind":"door|window"}}
{"op":"deleteOpening","id":"<opening id>"}
{"op":"setProject","patch":{"name"?,"floors"?,"floorHeight"?}}
{"op":"setStyle","roomId":"<room id or all>","style":"${STYLE_IDS.join('|')}"}
{"op":"replacePlan","rooms":[{"name","type","x","y","w","d","floor"}...],"openings":[{"room":<index in rooms>,"side","offset","width","height","sill","kind"}...]}
When resizing a room, move neighbouring rooms so rooms never overlap and shared walls stay aligned.

Set "floors" with setProject when the plan has several floors; give each room its "floor". READING A PLAN (PDF or photo): read dimension annotations (convert cm to m), measure each room on wall centre lines, put the top-left corner of the building at x=0,y=0, make neighbouring rooms share edges exactly (no gaps for wall thickness), include doors and windows, then use one "replacePlan" operation. Say briefly what you could not read with certainty.

INTERIOR DESIGN PROPOSALS (when asked to design a room or given a room photo): give 3 proposals, then a fenced block:
\`\`\`mimar-designs
[{"title":"","style":"${STYLE_IDS.join('|')}","palette":["#hex","#hex","#hex","#hex"],"materials":["..."],"furniture":["..."],"budget":"range with currency","why":"one sentence"}]
\`\`\`
Base proposals on what you see: light, size, existing elements.`;
}

export type Design = { title: string; style: StyleId; palette: string[]; materials: string[]; furniture: string[]; budget: string; why: string };

type Op =
  | { op: 'addRoom'; room: Partial<Room> }
  | { op: 'updateRoom'; id: string; patch: Partial<Room> }
  | { op: 'deleteRoom'; id: string }
  | { op: 'addOpening'; opening: Partial<Opening> }
  | { op: 'deleteOpening'; id: string }
  | { op: 'setProject'; patch: Partial<Pick<Project, 'name' | 'floors' | 'floorHeight'>> }
  | { op: 'setStyle'; roomId: string; style: StyleId }
  | { op: 'replacePlan'; rooms: Partial<Room>[]; openings: (Partial<Opening> & { room?: number })[] };

function block(text: string, name: string): string | null {
  const m = text.match(new RegExp('```' + name + '\\s*([\\s\\S]*?)```'));
  return m ? m[1].trim() : null;
}

export function stripBlocks(text: string) {
  return text.replace(/```mimar-(actions|designs)[\s\S]*?```/g, '').trim();
}

export function parseDesigns(text: string): Design[] {
  try {
    const raw = block(text, 'mimar-designs');
    const arr = raw ? (JSON.parse(raw) as Design[]) : [];
    return arr.filter((d) => d && d.title).map((d) => ({ ...d, style: STYLE_IDS.includes(d.style) ? d.style : 'modern', palette: (d.palette ?? []).slice(0, 5) }));
  } catch {
    return [];
  }
}

const TYPES: RoomType[] = ['living', 'bedroom', 'kitchen', 'bath', 'corridor', 'balcony', 'office', 'storage', 'other'];
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : d);
const cleanRoom = (r: Partial<Room>, style: StyleId): Room => ({
  id: r.id ?? uid(),
  name: String(r.name ?? 'Room'),
  type: TYPES.includes(r.type as RoomType) ? (r.type as RoomType) : 'other',
  x: num(r.x),
  y: num(r.y),
  w: Math.max(0.5, num(r.w, 3)),
  d: Math.max(0.5, num(r.d, 3)),
  style: r.style ?? style,
  floor: Math.max(0, Math.round(num(r.floor, 0))),
});
const cleanOpening = (o: Partial<Opening>): Opening => ({
  id: o.id ?? uid(),
  roomId: String(o.roomId),
  side: (['n', 's', 'e', 'w'].includes(o.side as string) ? o.side : 'n') as Opening['side'],
  offset: num(o.offset, 1),
  width: Math.max(0.4, num(o.width, 0.9)),
  height: Math.max(0.4, num(o.height, 2.1)),
  sill: Math.max(0, num(o.sill, 0)),
  kind: o.kind === 'window' ? 'window' : 'door',
});

/** Applies the assistant's operations. Returns null when the reply had none. */
export function applyActions(p: Project, text: string): Project | null {
  const raw = block(text, 'mimar-actions');
  if (!raw) return null;
  let ops: Op[];
  try {
    ops = JSON.parse(raw);
  } catch {
    return null;
  }
  let next: Project = { ...p, rooms: [...p.rooms], openings: [...p.openings] };
  for (const o of ops) {
    switch (o.op) {
      case 'addRoom':
        next.rooms.push(cleanRoom(o.room, next.style));
        break;
      case 'updateRoom':
        next.rooms = next.rooms.map((r) => (r.id === o.id ? cleanRoom({ ...r, ...o.patch, id: r.id }, next.style) : r));
        break;
      case 'deleteRoom':
        next.rooms = next.rooms.filter((r) => r.id !== o.id);
        next.openings = next.openings.filter((x) => x.roomId !== o.id);
        break;
      case 'addOpening':
        if (next.rooms.some((r) => r.id === o.opening.roomId)) next.openings.push(cleanOpening(o.opening));
        break;
      case 'deleteOpening':
        next.openings = next.openings.filter((x) => x.id !== o.id);
        break;
      case 'setProject':
        next = {
          ...next,
          name: o.patch.name ?? next.name,
          floors: o.patch.floors ? Math.max(1, Math.round(o.patch.floors)) : next.floors,
          floorHeight: o.patch.floorHeight ? Math.max(2.4, o.patch.floorHeight) : next.floorHeight,
        };
        break;
      case 'setStyle':
        if (!STYLE_IDS.includes(o.style)) break;
        if (o.roomId === 'all') next = { ...next, style: o.style, rooms: next.rooms.map((r) => ({ ...r, style: o.style })) };
        else next.rooms = next.rooms.map((r) => (r.id === o.roomId ? { ...r, style: o.style } : r));
        break;
      case 'replacePlan': {
        const rooms = (o.rooms ?? []).map((r) => cleanRoom({ ...r, id: undefined }, next.style));
        const openings = (o.openings ?? [])
          .filter((x) => typeof x.room === 'number' && rooms[x.room])
          .map((x) => cleanOpening({ ...x, id: undefined, roomId: rooms[x.room!].id }));
        next = { ...next, rooms, openings };
        break;
      }
    }
  }
  return next;
}
