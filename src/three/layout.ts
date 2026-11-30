import { bounds, deriveWalls, floorOpenings, floorRooms, openingPosition, wallForOpening } from '../model/geometry';
import type { Opening, Project, Room, Side, Wall } from '../model/types';

export const EXT_T = 0.25;
export const INT_T = 0.14;
export const SLAB = 0.22;

/** A solid box of wall (plan metres; y is height above the floor). */
export type Piece = {
  cx: number;
  cz: number;
  y0: number;
  y1: number;
  lx: number;
  lz: number;
  wall: Wall;
  /** Room on the +normal side and on the −normal side (null = outside the building). */
  plus: Room | null;
  minus: Room | null;
};

export type Hole = { o: Opening; wall: Wall; a: number; b: number; along: 'h' | 'v'; fixed: number; plus: Room | null; minus: Room | null };

export type Layout = {
  rooms: Room[];
  walls: Wall[];
  pieces: Piece[];
  holes: Hole[];
  b: ReturnType<typeof bounds>;
  front: Side;
  entrance: Hole | null;
  stairRoom: Room | null;
  wallH: number;
};

export function roomAt(rooms: Room[], x: number, z: number): Room | null {
  return rooms.find((r) => x > r.x && x < r.x + r.w && z > r.y && z < r.y + r.d) ?? null;
}

/** Which side of the building a wall faces, for an external wall: 'n' | 's' | 'e' | 'w'. */
function outwardSide(w: Wall, plus: Room | null): Side {
  if (w.dir === 'h') return plus ? 'n' : 's';
  return plus ? 'w' : 'e';
}

export function layout(p: Project, floor = 0): Layout {
  const rooms = floorRooms(p, floor).filter((r) => r.w > 0 && r.d > 0);
  const openings = floorOpenings(p, floor);
  const walls = deriveWalls(rooms);
  const wallH = p.floorHeight - SLAB;
  const sides = (w: Wall) => {
    const mx = (w.x1 + w.x2) / 2;
    const mz = (w.y1 + w.y2) / 2;
    const e = 0.2;
    return w.dir === 'h'
      ? { plus: roomAt(rooms, mx, mz + e), minus: roomAt(rooms, mx, mz - e) }
      : { plus: roomAt(rooms, mx + e, mz), minus: roomAt(rooms, mx - e, mz) };
  };

  const holes: Hole[] = [];
  for (const o of openings) {
    const w = wallForOpening(o, rooms, walls);
    const pos = openingPosition(o, rooms);
    if (!w || !pos) continue;
    const c = w.dir === 'h' ? pos.x : pos.y;
    const lo = w.dir === 'h' ? w.x1 : w.y1;
    const hi = w.dir === 'h' ? w.x2 : w.y2;
    const a = Math.max(lo, c - o.width / 2);
    const b = Math.min(hi, c + o.width / 2);
    if (b - a < 0.2) continue;
    holes.push({ o, wall: w, a, b, along: w.dir, fixed: w.dir === 'h' ? w.y1 : w.x1, ...sides(w) });
  }

  const pieces: Piece[] = [];
  for (const w of walls) {
    const t = w.external ? EXT_T : INT_T;
    const { plus, minus } = sides(w);
    const start = w.dir === 'h' ? w.x1 : w.y1;
    const end = w.dir === 'h' ? w.x2 : w.y2;
    const fixed = w.dir === 'h' ? w.y1 : w.x1;
    // Extend external walls by half a thickness so corners close.
    const ext = w.external ? EXT_T / 2 : 0;
    const mk = (a: number, b: number, y0: number, y1: number): Piece =>
      w.dir === 'h'
        ? { cx: (a + b) / 2, cz: fixed, y0, y1, lx: b - a, lz: t, wall: w, plus, minus }
        : { cx: fixed, cz: (a + b) / 2, y0, y1, lx: t, lz: b - a, wall: w, plus, minus };
    // Balcony edges get a 1 m parapet instead of a full wall.
    if (w.external && (plus?.type === 'balcony' || minus?.type === 'balcony')) {
      pieces.push(mk(start - ext, end + ext, 0, 1.0));
      continue;
    }
    const mine = holes.filter((h) => h.wall === w).sort((p1, p2) => p1.a - p2.a);
    let cur = start - ext;
    for (const h of mine) {
      if (h.a > cur) pieces.push(mk(cur, h.a, 0, wallH));
      const top = Math.min(wallH, h.o.sill + h.o.height);
      if (h.o.sill > 0) pieces.push(mk(h.a, h.b, 0, h.o.sill));
      if (top < wallH) pieces.push(mk(h.a, h.b, top, wallH));
      cur = Math.max(cur, h.b);
    }
    if (cur < end + ext) pieces.push(mk(cur, end + ext, 0, wallH));
  }

  const entrance =
    holes.find((h) => h.o.kind === 'door' && h.wall.external && rooms.find((r) => r.id === h.o.roomId)?.type !== 'balcony') ??
    holes.find((h) => h.o.kind === 'door' && h.wall.external) ??
    null;
  const front: Side = entrance ? outwardSide(entrance.wall, entrance.plus) : 's';

  let stairRoom: Room | null = null;
  if (floor < p.floors - 1) {
    const cands = rooms.filter((r) => r.type === 'corridor' && Math.max(r.w, r.d) >= 3);
    stairRoom = cands.sort((a, c) => c.w * c.d - a.w * a.d)[0] ?? null;
  }

  return { rooms, walls, pieces, holes, b: bounds(rooms), front, entrance, stairRoom, wallH };
}

/** Boxes that block walking at body height (x/z plan coordinates, half sizes include the walker radius). */
export function colliders(l: Layout, radius = 0.22) {
  return l.pieces
    .filter((pc) => pc.y0 < 1.2 && pc.y1 > 0.3)
    .map((pc) => ({ x0: pc.cx - pc.lx / 2 - radius, x1: pc.cx + pc.lx / 2 + radius, z0: pc.cz - pc.lz / 2 - radius, z1: pc.cz + pc.lz / 2 + radius }));
}

/** Moves (x,z) by (dx,dz), sliding along walls instead of passing through them. */
export function collide(boxes: ReturnType<typeof colliders>, x: number, z: number, dx: number, dz: number) {
  const hit = (px: number, pz: number) => boxes.some((b) => px > b.x0 && px < b.x1 && pz > b.z0 && pz < b.z1);
  // Small sub-steps so a fast move can't jump through a thin wall.
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.05));
  for (let i = 0; i < n; i++) {
    const sx = dx / n;
    const sz = dz / n;
    if (!hit(x + sx, z + sz)) {
      x += sx;
      z += sz;
    } else if (!hit(x + sx, z)) x += sx;
    else if (!hit(x, z + sz)) z += sz;
  }
  return { x, z };
}
