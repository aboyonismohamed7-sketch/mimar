import { deriveWalls, floorOpenings, floorRooms, junctions, wallForOpening } from './geometry';
import type { Opening, Project, Room } from './types';

/** Every assumption the engineer can change. Prices are indicative defaults only. */
export type Settings = {
  slabThickness: number;
  beamWidth: number;
  beamDepth: number;
  columnA: number;
  columnB: number;
  maxColumnSpan: number;
  footingW: number;
  footingD: number;
  footingH: number;
  tieBeamW: number;
  tieBeamH: number;
  blinding: number;
  blocksPerM2: number;
  steelSlab: number;
  steelBeam: number;
  steelColumn: number;
  steelFooting: number;
  steelTie: number;
  wasteBlocks: number;
  wasteConcrete: number;
  wasteSteel: number;
  wasteTiles: number;
  bathTileHeight: number;
  currency: string;
  prices: Record<PriceKey, number>;
};

export type PriceKey =
  | 'concrete' | 'blinding' | 'steel' | 'block20' | 'block10' | 'mortar' | 'plasterIn' | 'plasterOut'
  | 'paint' | 'floorTiles' | 'wallTiles' | 'skirting' | 'door' | 'window';

export const DEFAULT_SETTINGS: Settings = {
  slabThickness: 0.25,
  beamWidth: 0.25,
  beamDepth: 0.6,
  columnA: 0.25,
  columnB: 0.5,
  maxColumnSpan: 5,
  footingW: 1.6,
  footingD: 1.6,
  footingH: 0.6,
  tieBeamW: 0.3,
  tieBeamH: 0.6,
  blinding: 0.1,
  blocksPerM2: 12.5,
  steelSlab: 100,
  steelBeam: 160,
  steelColumn: 200,
  steelFooting: 90,
  steelTie: 130,
  wasteBlocks: 0.05,
  wasteConcrete: 0.05,
  wasteSteel: 0.07,
  wasteTiles: 0.1,
  bathTileHeight: 2.4,
  currency: '₪',
  prices: {
    concrete: 420, blinding: 300, steel: 3.9, block20: 5.5, block10: 3.5, mortar: 350, plasterIn: 45, plasterOut: 70,
    paint: 25, floorTiles: 180, wallTiles: 200, skirting: 30, door: 1800, window: 2200,
  },
};

export type Group = 'structure' | 'masonry' | 'finishes' | 'openings';
export type Line = {
  id: string;
  group: Group;
  qty: number;
  unit: 'm3' | 'kg' | 'ton' | 'pcs' | 'm2' | 'm';
  price: PriceKey | null;
  cost: number;
  /** How it was calculated, in numbers (shown to the engineer). */
  how: string;
};

export type Takeoff = {
  lines: Line[];
  total: number;
  /** Per floor: area and share of the total area (for splitting costs). */
  floors: { area: number; share: number }[];
  summary: {
    floorArea: number; // all floors
    footprint: number;
    extWallLength: number;
    intWallLength: number;
    columns: number;
    concrete: number;
    steelTon: number;
    blocks: number;
    costPerM2: number;
  };
};

const r2 = (n: number) => Math.round(n * 100) / 100;

type FloorGeo = {
  footprint: number;
  extLen: number;
  intLen: number;
  extWall: number;
  intWall: number;
  extOpen: number;
  nCol: number;
  doorWidths: number;
  bathWall: number;
  baths: number;
  perim: number;
  doors: number;
  windows: number;
};

function floorGeo(rooms: Room[], openings: Opening[], s: Settings, H: number): FloorGeo {
  const walls = deriveWalls(rooms);
  const masonryH = Math.max(0, H - s.beamDepth);
  const footprint = rooms.reduce((a, r) => a + r.w * r.d, 0);
  const extLen = walls.filter((w) => w.external).reduce((a, w) => a + w.length, 0);
  const intLen = walls.filter((w) => !w.external).reduce((a, w) => a + w.length, 0);
  let extOpen = 0;
  let intOpen = 0;
  let doorWidths = 0;
  let bathOpen = 0;
  for (const o of openings) {
    const w = wallForOpening(o, rooms, walls);
    const a = o.width * o.height;
    if (w?.external) extOpen += a;
    else intOpen += a;
    if (o.kind === 'door') doorWidths += o.width * (w && !w.external ? 2 : 1);
    if (rooms.find((r) => r.id === o.roomId)?.type === 'bath') bathOpen += Math.min(a, o.width * Math.max(0, s.bathTileHeight - o.sill));
  }
  const baths = rooms.filter((r) => r.type === 'bath');
  return {
    footprint,
    extLen,
    intLen,
    extWall: Math.max(0, extLen * masonryH - extOpen),
    intWall: Math.max(0, intLen * masonryH - intOpen),
    extOpen,
    nCol: junctions(walls, s.maxColumnSpan).length,
    doorWidths,
    bathWall: Math.max(0, baths.reduce((a, r) => a + 2 * (r.w + r.d) * s.bathTileHeight, 0) - bathOpen),
    baths: baths.length,
    perim: rooms.filter((r) => r.type !== 'bath').reduce((a, r) => a + 2 * (r.w + r.d), 0),
    doors: openings.filter((o) => o.kind === 'door').length,
    windows: openings.filter((o) => o.kind === 'window').length,
  };
}

export function takeoff(p: Project, s: Settings = DEFAULT_SETTINGS): Takeoff {
  const F = Math.max(1, p.floors);
  const H = p.floorHeight;
  const geos = Array.from({ length: F }, (_, f) =>
    floorGeo(floorRooms(p, f).filter((r) => r.w > 0 && r.d > 0), floorOpenings(p, f), s, H),
  );
  const sum = (k: keyof FloorGeo) => geos.reduce((a, g) => a + g[k], 0);
  const g0 = geos[0];
  const wc = 1 + s.wasteConcrete;
  const ws = 1 + s.wasteSteel;
  const fl = F > 1 ? ` (Σ ${F} floors)` : '';

  const footprintAll = sum('footprint');
  const wallLenAll = sum('extLen') + sum('intLen');
  const nColAll = sum('nCol');
  const slabC = footprintAll * s.slabThickness;
  const beamC = wallLenAll * s.beamWidth * Math.max(0, s.beamDepth - s.slabThickness);
  const colC = nColAll * s.columnA * s.columnB * H;
  // Foundations follow the ground floor.
  const groundWallLen = g0.extLen + g0.intLen;
  const footC = g0.nCol * s.footingW * s.footingD * s.footingH;
  const tieC = groundWallLen * s.tieBeamW * s.tieBeamH;
  const blindC = g0.nCol * (s.footingW + 0.2) * (s.footingD + 0.2) * s.blinding + groundWallLen * (s.tieBeamW + 0.2) * s.blinding;

  const lines: Omit<Line, 'cost'>[] = [];
  const add = (l: Omit<Line, 'cost'>) => lines.push({ ...l, qty: r2(l.qty) });

  add({ id: 'slab', group: 'structure', qty: slabC * wc, unit: 'm3', price: 'concrete', how: `${r2(footprintAll)} m² × ${s.slabThickness} m × ${wc}${fl}` });
  add({ id: 'beams', group: 'structure', qty: beamC * wc, unit: 'm3', price: 'concrete', how: `${r2(wallLenAll)} m × ${s.beamWidth} × ${r2(s.beamDepth - s.slabThickness)} × ${wc}${fl}` });
  add({ id: 'columns', group: 'structure', qty: colC * wc, unit: 'm3', price: 'concrete', how: `${nColAll} × ${s.columnA}×${s.columnB} × ${H} m × ${wc}${fl}` });
  add({ id: 'footings', group: 'structure', qty: footC * wc, unit: 'm3', price: 'concrete', how: `${g0.nCol} × ${s.footingW}×${s.footingD}×${s.footingH} × ${wc}` });
  add({ id: 'tieBeams', group: 'structure', qty: tieC * wc, unit: 'm3', price: 'concrete', how: `${r2(groundWallLen)} m × ${s.tieBeamW}×${s.tieBeamH} × ${wc}` });
  add({ id: 'blinding', group: 'structure', qty: blindC, unit: 'm3', price: 'blinding', how: `${s.blinding} m` });
  const steelKg = (slabC * s.steelSlab + beamC * s.steelBeam + colC * s.steelColumn + footC * s.steelFooting + tieC * s.steelTie) * ws;
  add({
    id: 'steel', group: 'structure', qty: steelKg, unit: 'kg', price: 'steel',
    how: `slab ${s.steelSlab}, beams ${s.steelBeam}, columns ${s.steelColumn}, footings ${s.steelFooting}, ties ${s.steelTie} kg/m³ × ${ws}`,
  });

  const extWall = sum('extWall');
  const intWall = sum('intWall');
  const b20 = Math.ceil(extWall * s.blocksPerM2 * (1 + s.wasteBlocks));
  const b10 = Math.ceil(intWall * s.blocksPerM2 * (1 + s.wasteBlocks));
  add({ id: 'block20', group: 'masonry', qty: b20, unit: 'pcs', price: 'block20', how: `${r2(extWall)} m² × ${s.blocksPerM2}/m² × ${1 + s.wasteBlocks}${fl}` });
  add({ id: 'block10', group: 'masonry', qty: b10, unit: 'pcs', price: 'block10', how: `${r2(intWall)} m² × ${s.blocksPerM2}/m² × ${1 + s.wasteBlocks}${fl}` });
  add({ id: 'mortar', group: 'masonry', qty: extWall * 0.025 + intWall * 0.012, unit: 'm3', price: 'mortar', how: `0.025 m³/m² (20 cm), 0.012 m³/m² (10 cm)` });

  const plasterIn = 2 * intWall + extWall + footprintAll;
  add({ id: 'plasterIn', group: 'finishes', qty: plasterIn, unit: 'm2', price: 'plasterIn', how: `2 × ${r2(intWall)} + ${r2(extWall)} + ${r2(footprintAll)} (ceilings)` });
  add({ id: 'plasterOut', group: 'finishes', qty: sum('extLen') * H - sum('extOpen'), unit: 'm2', price: 'plasterOut', how: `${r2(sum('extLen'))} m × ${H} m − openings${fl}` });
  add({ id: 'paint', group: 'finishes', qty: plasterIn, unit: 'm2', price: 'paint', how: `= internal plaster` });
  add({ id: 'floorTiles', group: 'finishes', qty: footprintAll * (1 + s.wasteTiles), unit: 'm2', price: 'floorTiles', how: `${r2(footprintAll)} m² × ${1 + s.wasteTiles}${fl}` });
  if (sum('baths')) add({ id: 'wallTiles', group: 'finishes', qty: sum('bathWall') * (1 + s.wasteTiles), unit: 'm2', price: 'wallTiles', how: `${sum('baths')} × perimeter × ${s.bathTileHeight} m` });
  add({ id: 'skirting', group: 'finishes', qty: Math.max(0, sum('perim') - sum('doorWidths')), unit: 'm', price: 'skirting', how: `rooms perimeter − doors` });
  if (sum('doors')) add({ id: 'doors', group: 'openings', qty: sum('doors'), unit: 'pcs', price: 'door', how: `${geos.map((g) => g.doors).join(' + ')}` });
  if (sum('windows')) add({ id: 'windows', group: 'openings', qty: sum('windows'), unit: 'pcs', price: 'window', how: `${geos.map((g) => g.windows).join(' + ')}` });

  const withCost: Line[] = lines.map((l) => ({ ...l, cost: l.price ? Math.round(l.qty * s.prices[l.price]) : 0 }));
  const total = withCost.reduce((a, l) => a + l.cost, 0);
  const concrete = withCost.filter((l) => l.unit === 'm3' && l.price === 'concrete').reduce((a, l) => a + l.qty, 0);
  return {
    lines: withCost,
    total,
    floors: geos.map((g) => ({ area: r2(g.footprint), share: footprintAll ? g.footprint / footprintAll : 0 })),
    summary: {
      floorArea: r2(footprintAll),
      footprint: r2(g0.footprint),
      extWallLength: r2(sum('extLen')),
      intWallLength: r2(sum('intLen')),
      columns: nColAll,
      concrete: r2(concrete),
      steelTon: r2(steelKg / 1000),
      blocks: b20 + b10,
      costPerM2: footprintAll ? Math.round(total / footprintAll) : 0,
    },
  };
}

export function toCSV(t: Takeoff, labels: Record<string, string>, units: Record<string, string>, currency: string): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [['Item', 'Quantity', 'Unit', `Cost (${currency})`, 'Calculation'].map(esc).join(',')];
  for (const l of t.lines) rows.push([labels[l.id] ?? l.id, l.qty, units[l.unit] ?? l.unit, l.cost, l.how].map(esc).join(','));
  rows.push(['Total', '', '', t.total, ''].map(esc).join(','));
  return '﻿' + rows.join('\n');
}
