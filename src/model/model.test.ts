import { describe, expect, it } from 'vitest';
import { deriveWalls, junctions, overlaps } from './geometry';
import { DEFAULT_SETTINGS, takeoff } from './quantities';
import { sampleProject } from './sample';
import type { Project, Room } from './types';

const room = (id: string, x: number, y: number, w: number, d: number): Room => ({ id, name: id, type: 'other', x, y, w, d });
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('deriveWalls', () => {
  it('one room: four external walls', () => {
    const w = deriveWalls([room('a', 0, 0, 4, 3)]);
    expect(w).toHaveLength(4);
    expect(w.every((x) => x.external)).toBe(true);
    expect(sum(w.map((x) => x.length))).toBeCloseTo(14);
  });

  it('two rooms side by side share one internal wall', () => {
    const w = deriveWalls([room('a', 0, 0, 4, 3), room('b', 4, 0, 3, 3)]);
    const int = w.filter((x) => !x.external);
    expect(int).toHaveLength(1);
    expect(int[0].length).toBeCloseTo(3);
    expect(sum(w.filter((x) => x.external).map((x) => x.length))).toBeCloseTo(2 * (7 + 3));
  });

  it('partially shared edge splits into internal and external parts', () => {
    const w = deriveWalls([room('a', 0, 0, 4, 4), room('b', 4, 1, 3, 2)]);
    const onX4 = w.filter((x) => x.dir === 'v' && Math.abs(x.x1 - 4) < 1e-6);
    expect(onX4.filter((x) => !x.external).map((x) => x.length)).toEqual([2]);
    expect(sum(onX4.filter((x) => x.external).map((x) => x.length))).toBeCloseTo(2);
  });
});

describe('overlaps', () => {
  it('flags overlapping rooms only', () => {
    expect(overlaps([room('a', 0, 0, 4, 4), room('b', 4, 0, 2, 2)])).toEqual([]);
    expect(overlaps([room('a', 0, 0, 4, 4), room('b', 3, 0, 2, 2)])).toEqual([['a', 'b']]);
  });
});

describe('junctions', () => {
  it('a 4×3 room has 4 corner columns; a 12 m wall gets intermediate ones', () => {
    expect(junctions(deriveWalls([room('a', 0, 0, 4, 3)]), 5)).toHaveLength(4);
    expect(junctions(deriveWalls([room('a', 0, 0, 12, 3)]), 5)).toHaveLength(8);
  });
});

describe('takeoff', () => {
  const box: Project = { id: 'p', name: 'p', floors: 1, floorHeight: 3, style: 'modern', updatedAt: 0, rooms: [room('a', 0, 0, 5, 4)], openings: [] };
  const s = { ...DEFAULT_SETTINGS, wasteConcrete: 0, wasteBlocks: 0, wasteSteel: 0, wasteTiles: 0 };

  it('slab concrete = area × thickness', () => {
    const t = takeoff(box, s);
    expect(t.lines.find((l) => l.id === 'slab')!.qty).toBeCloseTo(20 * 0.25);
  });

  it('blocks = external wall area × 12.5', () => {
    const t = takeoff(box, s);
    const area = 18 * (3 - s.beamDepth);
    expect(t.lines.find((l) => l.id === 'block20')!.qty).toBe(Math.ceil(area * 12.5));
  });

  it('windows reduce block count; floors multiply quantities', () => {
    const withWin: Project = { ...box, openings: [{ id: 'w', roomId: 'a', side: 'n', offset: 2.5, width: 2, height: 1, sill: 1, kind: 'window' }] };
    const a = takeoff(box, s).lines.find((l) => l.id === 'block20')!.qty;
    const b = takeoff(withWin, s).lines.find((l) => l.id === 'block20')!.qty;
    expect(a - b).toBe(Math.ceil(18 * 2.4 * 12.5) - Math.ceil((18 * 2.4 - 2) * 12.5));
    const two = takeoff({ ...box, floors: 2 }, s);
    expect(two.lines.find((l) => l.id === 'slab')!.qty).toBeCloseTo(10);
    expect(two.summary.floorArea).toBe(40);
  });

  it('sample project produces a sensible cost per m²', () => {
    const t = takeoff(sampleProject());
    expect(t.total).toBeGreaterThan(0);
    expect(t.summary.costPerM2).toBeGreaterThan(500);
    expect(t.summary.costPerM2).toBeLessThan(8000);
  });
});

describe('floors', () => {
  it('each floor of the villa has its own rooms and the takeoff sums them', async () => {
    const { sampleVilla } = await import('./sample');
    const { floorRooms, floorArea } = await import('./geometry');
    const v = sampleVilla();
    expect(floorRooms(v, 0).some((r) => r.type === 'kitchen')).toBe(true);
    expect(floorRooms(v, 1).some((r) => r.type === 'kitchen')).toBe(false);
    const t = takeoff(v, { ...DEFAULT_SETTINGS, wasteConcrete: 0 });
    expect(t.summary.floorArea).toBeCloseTo(floorArea(v, 0) + floorArea(v, 1));
    expect(t.lines.find((l) => l.id === 'slab')!.qty).toBeCloseTo((floorArea(v, 0) + floorArea(v, 1)) * 0.25, 1);
    expect(t.floors).toHaveLength(2);
  });

  it('an upper floor without rooms repeats the ground floor', async () => {
    const { floorRooms } = await import('./geometry');
    const p = { ...sampleProject(), floors: 3 };
    expect(floorRooms(p, 2)).toHaveLength(floorRooms(p, 0).length);
  });
});

describe('relocalize', () => {
  it('translates default names but keeps names the user typed', async () => {
    const { relocalize } = await import('./relocalize');
    const { sampleVilla } = await import('./sample');
    const v = sampleVilla('ar');
    const en = relocalize(v, 'en');
    expect(en.name).toBe('Sample villa (2 floors)');
    expect(en.rooms.find((r) => r.id === 'kit')!.name).toBe('Kitchen');
    const custom = { ...v, id: 'x', name: 'بيت أبو محمد', rooms: [{ ...v.rooms[0], id: 'r1', name: 'غرفة نوم', type: 'bedroom' as const }, { ...v.rooms[1], id: 'r2', name: 'غرفة الجدة', type: 'bedroom' as const }] };
    const he = relocalize(custom, 'he');
    expect(he.name).toBe('بيت أبو محمد');
    expect(he.rooms[0].name).toBe('חדר שינה');
    expect(he.rooms[1].name).toBe('غرفة الجدة');
    expect(relocalize({ ...custom, name: 'مشروع جديد' }, 'en').name).toBe('New project');
  });
});

import { tidyRooms } from './tidy';
describe('tidyRooms', () => {
  it('aligns nearly shared walls and starts at 0,0', () => {
    const base = { type: 'other' as const, floor: 0 };
    const out = tidyRooms([
      { id: 'a', name: 'A', x: 1, y: 2, w: 4.18, d: 3, ...base },
      { id: 'b', name: 'B', x: 5.3, y: 2.1, w: 3, d: 2.9, ...base },
    ]);
    expect(out[0]).toMatchObject({ x: 0, y: 0 });
    expect(out[0].x + out[0].w).toBeCloseTo(out[1].x, 5);
    expect(out[1].y).toBe(0);
    expect(out[1].y + out[1].d).toBeCloseTo(3, 1);
  });
});
