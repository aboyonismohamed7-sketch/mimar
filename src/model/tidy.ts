import type { Opening, Room } from './types';

const r05 = (v: number) => Math.round(v * 20) / 20;

/** Groups nearly-equal coordinates so neighbouring rooms share exactly the same wall line. */
function clusters(values: number[], tol: number): (v: number) => number {
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  const groups: number[][] = [];
  for (const v of sorted) {
    const g = groups[groups.length - 1];
    if (g && v - g[0] <= tol) g.push(v);
    else groups.push([v]);
  }
  const map = new Map<number, number>();
  for (const g of groups) {
    const mid = r05(g.reduce((a, b) => a + b, 0) / g.length);
    g.forEach((v) => map.set(v, mid));
  }
  return (v) => map.get(v) ?? r05(v);
}

/**
 * Cleans a plan read by the AI: building starts at 0,0, coordinates on a 5 cm grid, and walls that
 * nearly line up are made to line up (AI readings are often off by a wall thickness).
 */
export function tidyRooms(rooms: Room[], tol = 0.25): Room[] {
  if (!rooms.length) return rooms;
  const minX = Math.min(...rooms.map((r) => r.x));
  const minY = Math.min(...rooms.map((r) => r.y));
  let out = rooms.map((r) => ({ ...r, x: r.x - minX, y: r.y - minY }));
  const floors = [...new Set(out.map((r) => r.floor ?? 0))];
  for (const f of floors) {
    const on = out.filter((r) => (r.floor ?? 0) === f);
    const fx = clusters(on.flatMap((r) => [r.x, r.x + r.w]), tol);
    const fy = clusters(on.flatMap((r) => [r.y, r.y + r.d]), tol);
    out = out.map((r) => {
      if ((r.floor ?? 0) !== f) return r;
      const x1 = fx(r.x), x2 = fx(r.x + r.w), y1 = fy(r.y), y2 = fy(r.y + r.d);
      const w = x2 - x1 >= 0.5 ? x2 - x1 : r05(r.w);
      const d = y2 - y1 >= 0.5 ? y2 - y1 : r05(r.d);
      return { ...r, x: x1, y: y1, w: r05(w), d: r05(d) };
    });
  }
  const mx = Math.min(...out.map((r) => r.x));
  const my = Math.min(...out.map((r) => r.y));
  return out.map((r) => ({ ...r, x: r05(r.x - mx), y: r05(r.y - my) }));
}

/** Keeps each door and window inside its wall. */
export function fitOpenings(openings: Opening[], rooms: Room[]): Opening[] {
  const byId = new Map(rooms.map((r) => [r.id, r]));
  return openings.flatMap((o) => {
    const r = byId.get(o.roomId);
    if (!r) return [];
    const len = o.side === 'n' || o.side === 's' ? r.w : r.d;
    const width = Math.min(o.width, Math.max(0.4, len - 0.2));
    const offset = Math.min(Math.max(0.1, o.offset), Math.max(0.1, len - width - 0.1));
    return [{ ...o, width: r05(width), offset: r05(offset) }];
  });
}
