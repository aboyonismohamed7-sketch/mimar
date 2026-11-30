import type { Lang } from '../i18n';
import { takeoff, type Settings } from '../model/quantities';
import { STYLE_IDS } from '../model/styles';
import { fitOpenings, tidyRooms } from '../model/tidy';
import { type Opening, type Project, type Room, type RoomType, type StyleId, uid } from '../model/types';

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

Set "floors" with setProject when the plan has several floors; give each room its "floor" (0 = ground).

READING A PLAN (PDF or photo) — be an exact quantity surveyor, accuracy matters more than speed:
1. Identify every floor plan on the pages (ignore sections, elevations, site plans, title blocks). Note the drawing scale if printed.
2. Find the OVERALL outside dimensions first (the outermost dimension chains). These fix the building size; everything must add up to them.
3. Read each dimension chain left→right and top→bottom. Dimension text is usually in cm (e.g. 420 = 4.20 m) or m with decimals; when the plan gives the exact text layer, trust those numbers over what you see in the image. Map text positions (0–1000 grid) to walls.
4. Build rooms as rectangles on wall centre lines: x to the right, y downward, metres, building's top-left = 0,0. Neighbouring rooms share edges EXACTLY (no gaps for wall thickness). An L-shaped space = two rectangles with the same name and a shared edge.
5. CHECK before answering: the sum of room widths along each row must equal the overall dimension (±5 cm). Fix any mismatch.
6. Room names: use the labels written on the plan (translate to the user's language). Types: living (salon/living/dining/majlis), bedroom, kitchen, bath (WC/toilet/shower), corridor (hall/lobby/entrance/stairs), balcony (terrace/veranda), office, storage, other.
7. Openings: every door (swing arc) and window (thin parallel lines in a wall) with side n/s/e/w of its room, offset in m from the wall's start (left end for n/s, top end for e/w), width; doors height 2.1 sill 0; windows height 1.2–1.5 sill 0.9–1.0 (balcony glass doors: kind door, width 1.6–2.4).
8. Output ONE "replacePlan" with all rooms of all floors, then in the text give a short table: room — w×d — area, the overall size, and anything you were unsure of.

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
        const rooms = tidyRooms((o.rooms ?? []).map((r) => cleanRoom({ ...r, id: undefined }, next.style)));
        const openings = fitOpenings(
          (o.openings ?? [])
            .filter((x) => typeof x.room === 'number' && rooms[x.room])
            .map((x) => cleanOpening({ ...x, id: undefined, roomId: rooms[x.room!].id })),
          rooms,
        );
        const floors = Math.max(next.floors, ...rooms.map((r) => (r.floor ?? 0) + 1));
        next = { ...next, rooms, openings, floors };
        break;
      }
    }
  }
  return next;
}
