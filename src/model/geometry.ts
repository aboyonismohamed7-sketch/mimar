import type { Opening, Project, Room, Side, Wall } from './types';

const SNAP = 0.05;
export const snap = (v: number, step = SNAP) => Math.round(v / step) * step;
const key = (v: number) => Math.round(v * 1000) / 1000;

type Edge = { dir: 'h' | 'v'; at: number; a: number; b: number };

function roomEdges(r: Room): Edge[] {
  return [
    { dir: 'h', at: key(r.y), a: key(r.x), b: key(r.x + r.w) },
    { dir: 'h', at: key(r.y + r.d), a: key(r.x), b: key(r.x + r.w) },
    { dir: 'v', at: key(r.x), a: key(r.y), b: key(r.y + r.d) },
    { dir: 'v', at: key(r.x + r.w), a: key(r.y), b: key(r.y + r.d) },
  ];
}

/**
 * Turns room rectangles into wall centre lines.
 * A stretch of edge used by one room is an external wall; used by two rooms, an internal (shared) wall.
 */
export function deriveWalls(rooms: Room[]): Wall[] {
  const groups = new Map<string, Edge[]>();
  for (const r of rooms) {
    if (r.w <= 0 || r.d <= 0) continue;
    for (const e of roomEdges(r)) {
      const k = `${e.dir}:${e.at}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(e);
    }
  }
  const walls: Wall[] = [];
  for (const edges of groups.values()) {
    const { dir, at } = edges[0];
    const cuts = [...new Set(edges.flatMap((e) => [e.a, e.b]))].sort((p, q) => p - q);
    let run: { a: number; b: number; ext: boolean } | null = null;
    const flush = () => {
      if (!run) return;
      const len = run.b - run.a;
      if (len > 1e-6)
        walls.push(
          dir === 'h'
            ? { x1: run.a, y1: at, x2: run.b, y2: at, external: run.ext, length: len, dir }
            : { x1: at, y1: run.a, x2: at, y2: run.b, external: run.ext, length: len, dir },
        );
      run = null;
    };
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i];
      const b = cuts[i + 1];
      const mid = (a + b) / 2;
      const count = edges.filter((e) => e.a <= mid && e.b >= mid).length;
      if (count === 0) {
        flush();
        continue;
      }
      const ext = count === 1;
      if (run && run.ext === ext && Math.abs(run.b - a) < 1e-6) run.b = b;
      else {
        flush();
        run = { a, b, ext };
      }
    }
    flush();
  }
  return walls;
}

/** Absolute centre point and direction of an opening. */
export function openingPosition(o: Opening, rooms: Room[]) {
  const r = rooms.find((x) => x.id === o.roomId);
  if (!r) return null;
  const sides: Record<Side, { x: number; y: number; dir: 'h' | 'v'; len: number }> = {
    n: { x: r.x + o.offset, y: r.y, dir: 'h', len: r.w },
    s: { x: r.x + o.offset, y: r.y + r.d, dir: 'h', len: r.w },
    w: { x: r.x, y: r.y + o.offset, dir: 'v', len: r.d },
    e: { x: r.x + r.w, y: r.y + o.offset, dir: 'v', len: r.d },
  };
  return sides[o.side];
}

/** The wall an opening sits in (null if the opening falls outside every wall). */
export function wallForOpening(o: Opening, rooms: Room[], walls: Wall[]): Wall | null {
  const p = openingPosition(o, rooms);
  if (!p) return null;
  return (
    walls.find((w) =>
      w.dir === p.dir &&
      (p.dir === 'h'
        ? Math.abs(w.y1 - p.y) < 1e-3 && p.x >= w.x1 - 1e-3 && p.x <= w.x2 + 1e-3
        : Math.abs(w.x1 - p.x) < 1e-3 && p.y >= w.y1 - 1e-3 && p.y <= w.y2 + 1e-3),
    ) ?? null
  );
}

export function bounds(rooms: Room[]) {
  if (!rooms.length) return { minX: 0, minY: 0, maxX: 10, maxY: 8, w: 10, d: 8 };
  const minX = Math.min(...rooms.map((r) => r.x));
  const minY = Math.min(...rooms.map((r) => r.y));
  const maxX = Math.max(...rooms.map((r) => r.x + r.w));
  const maxY = Math.max(...rooms.map((r) => r.y + r.d));
  return { minX, minY, maxX, maxY, w: maxX - minX, d: maxY - minY };
}

/** Wall junctions and corners: where column positions are estimated. */
export function junctions(walls: Wall[], maxSpan: number): { x: number; y: number }[] {
  const pts = new Map<string, { x: number; y: number }>();
  const add = (x: number, y: number) => pts.set(`${key(x)},${key(y)}`, { x: key(x), y: key(y) });
  for (const w of walls) {
    add(w.x1, w.y1);
    add(w.x2, w.y2);
  }
  // Extra columns so no wall span exceeds maxSpan.
  for (const w of walls) {
    const n = Math.ceil(w.length / maxSpan);
    for (let i = 1; i < n; i++) add(w.x1 + ((w.x2 - w.x1) * i) / n, w.y1 + ((w.y2 - w.y1) * i) / n);
  }
  // Merge points that sit on the same spot after rounding, and drop mid-wall points that are within 1 m of another.
  const list = [...pts.values()];
  return list.filter((p, i) => !list.some((q, j) => j < i && Math.hypot(p.x - q.x, p.y - q.y) < 0.5));
}

export const roomArea = (r: Room) => r.w * r.d;
export const floorOf = (r: Room) => r.floor ?? 0;

/** Rooms of one floor. An upper floor with no rooms of its own repeats the ground floor (a "typical" floor). */
export function floorRooms(p: Project, f: number): Room[] {
  const own = p.rooms.filter((r) => floorOf(r) === f);
  if (own.length || f === 0) return own;
  return p.rooms.filter((r) => floorOf(r) === 0);
}

export function floorOpenings(p: Project, f: number): Opening[] {
  const ids = new Set(floorRooms(p, f).map((r) => r.id));
  return p.openings.filter((o) => ids.has(o.roomId));
}

/** True when this floor has its own rooms (not a repeat of the ground floor). */
export const hasOwnFloor = (p: Project, f: number) => f === 0 || p.rooms.some((r) => floorOf(r) === f);

export const floorArea = (p: Project, f: number) => floorRooms(p, f).reduce((s, r) => s + roomArea(r), 0);
export const totalArea = (p: Project) => Array.from({ length: Math.max(1, p.floors) }, (_, f) => floorArea(p, f)).reduce((a, b) => a + b, 0);

/** Rooms that overlap each other (a plan error worth flagging). */
export function overlaps(rooms: Room[]): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i];
      const b = rooms[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y);
      if (ox > 0.01 && oy > 0.01) out.push([a.id, b.id]);
    }
  return out;
}
