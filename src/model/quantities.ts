import { deriveWalls, junctions, wallForOpening } from './geometry';
import type { Project } from './types';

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

export function takeoff(p: Project, s: Settings = DEFAULT_SETTINGS): Takeoff {
  const rooms = p.rooms.filter((r) => r.w > 0 && r.d > 0);
  const walls = deriveWalls(rooms);
  const F = Math.max(1, p.floors);
  const H = p.floorHeight;
  const masonryH = Math.max(0, H - s.beamDepth);

  const footprint = rooms.reduce((a, r) => a + r.w * r.d, 0);
  const extLen = walls.filter((w) => w.external).reduce((a, w) => a + w.length, 0);
  const intLen = walls.filter((w) => !w.external).reduce((a, w) => a + w.length, 0);

  let extOpen = 0;
  let intOpen = 0;
  let doorWidths = 0;
  let bathOpen = 0;
  for (const o of p.openings) {
    const w = wallForOpening(o, rooms, walls);
    const a = o.width * o.height;
    if (w?.external) extOpen += a;
    else intOpen += a;
    if (o.kind === 'door') doorWidths += o.width * (w && !w.external ? 2 : 1);
    if (rooms.find((r) => r.id === o.roomId)?.type === 'bath') bathOpen += Math.min(a, o.width * Math.max(0, s.bathTileHeight - o.sill));
  }
  const extWall = Math.max(0, extLen * masonryH - extOpen);
  const intWall = Math.max(0, intLen * masonryH - intOpen);

  const cols = junctions(walls, s.maxColumnSpan);
  const nCol = cols.length;
  const allWallLen = extLen + intLen;

  // Concrete (per floor × floors, footings once)
  const slabC = footprint * s.slabThickness;
  const beamC = allWallLen * s.beamWidth * Math.max(0, s.beamDepth - s.slabThickness);
  const colC = nCol * s.columnA * s.columnB * H;
  const footC = nCol * s.footingW * s.footingD * s.footingH;
  const tieC = allWallLen * s.tieBeamW * s.tieBeamH;
  const blindC = nCol * (s.footingW + 0.2) * (s.footingD + 0.2) * s.blinding + allWallLen * (s.tieBeamW + 0.2) * s.blinding;
  const wc = 1 + s.wasteConcrete;
  const ws = 1 + s.wasteSteel;

  const lines: Omit<Line, 'cost'>[] = [];
  const add = (l: Omit<Line, 'cost'>) => lines.push({ ...l, qty: r2(l.qty) });

  add({ id: 'slab', group: 'structure', qty: slabC * F * wc, unit: 'm3', price: 'concrete', how: `${r2(footprint)} m² × ${s.slabThickness} m × ${F} × ${wc}` });
  add({ id: 'beams', group: 'structure', qty: beamC * F * wc, unit: 'm3', price: 'concrete', how: `${r2(allWallLen)} m × ${s.beamWidth} × ${r2(s.beamDepth - s.slabThickness)} × ${F} × ${wc}` });
  add({ id: 'columns', group: 'structure', qty: colC * F * wc, unit: 'm3', price: 'concrete', how: `${nCol} × ${s.columnA}×${s.columnB} × ${H} m × ${F} × ${wc}` });
  add({ id: 'footings', group: 'structure', qty: footC * wc, unit: 'm3', price: 'concrete', how: `${nCol} × ${s.footingW}×${s.footingD}×${s.footingH} × ${wc}` });
  add({ id: 'tieBeams', group: 'structure', qty: tieC * wc, unit: 'm3', price: 'concrete', how: `${r2(allWallLen)} m × ${s.tieBeamW}×${s.tieBeamH} × ${wc}` });
  add({ id: 'blinding', group: 'structure', qty: blindC, unit: 'm3', price: 'blinding', how: `${s.blinding} m` });
  const steelKg =
    (slabC * F * s.steelSlab + beamC * F * s.steelBeam + colC * F * s.steelColumn + footC * s.steelFooting + tieC * s.steelTie) * ws;
  add({
    id: 'steel', group: 'structure', qty: steelKg, unit: 'kg', price: 'steel',
    how: `slab ${s.steelSlab}, beams ${s.steelBeam}, columns ${s.steelColumn}, footings ${s.steelFooting}, ties ${s.steelTie} kg/m³ × ${ws}`,
  });

  const b20 = Math.ceil(extWall * F * s.blocksPerM2 * (1 + s.wasteBlocks));
  const b10 = Math.ceil(intWall * F * s.blocksPerM2 * (1 + s.wasteBlocks));
  add({ id: 'block20', group: 'masonry', qty: b20, unit: 'pcs', price: 'block20', how: `${r2(extWall)} m² × ${s.blocksPerM2}/m² × ${F} × ${1 + s.wasteBlocks}` });
  add({ id: 'block10', group: 'masonry', qty: b10, unit: 'pcs', price: 'block10', how: `${r2(intWall)} m² × ${s.blocksPerM2}/m² × ${F} × ${1 + s.wasteBlocks}` });
  add({ id: 'mortar', group: 'masonry', qty: (extWall * 0.025 + intWall * 0.012) * F, unit: 'm3', price: 'mortar', how: `0.025 m³/m² (20 cm), 0.012 m³/m² (10 cm)` });

  const ceiling = footprint;
  const plasterIn = (2 * intWall + extWall + ceiling) * F;
  add({ id: 'plasterIn', group: 'finishes', qty: plasterIn, unit: 'm2', price: 'plasterIn', how: `(2 × ${r2(intWall)} + ${r2(extWall)} + ${r2(ceiling)}) × ${F}` });
  add({ id: 'plasterOut', group: 'finishes', qty: extLen * H * F - extOpen * F, unit: 'm2', price: 'plasterOut', how: `${r2(extLen)} m × ${H} m × ${F} − openings` });
  add({ id: 'paint', group: 'finishes', qty: plasterIn, unit: 'm2', price: 'paint', how: `= internal plaster` });
  add({ id: 'floorTiles', group: 'finishes', qty: footprint * F * (1 + s.wasteTiles), unit: 'm2', price: 'floorTiles', how: `${r2(footprint)} m² × ${F} × ${1 + s.wasteTiles}` });
  const baths = rooms.filter((r) => r.type === 'bath');
  const bathWall = baths.reduce((a, r) => a + 2 * (r.w + r.d) * s.bathTileHeight, 0) - bathOpen;
  if (baths.length)
    add({ id: 'wallTiles', group: 'finishes', qty: Math.max(0, bathWall) * F * (1 + s.wasteTiles), unit: 'm2', price: 'wallTiles', how: `${baths.length} × perimeter × ${s.bathTileHeight} m` });
  const perim = rooms.filter((r) => r.type !== 'bath').reduce((a, r) => a + 2 * (r.w + r.d), 0);
  add({ id: 'skirting', group: 'finishes', qty: Math.max(0, perim - doorWidths) * F, unit: 'm', price: 'skirting', how: `rooms perimeter − doors` });

  const doors = p.openings.filter((o) => o.kind === 'door').length;
  const windows = p.openings.filter((o) => o.kind === 'window').length;
  if (doors) add({ id: 'doors', group: 'openings', qty: doors * F, unit: 'pcs', price: 'door', how: `${doors} × ${F}` });
  if (windows) add({ id: 'windows', group: 'openings', qty: windows * F, unit: 'pcs', price: 'window', how: `${windows} × ${F}` });

  const withCost: Line[] = lines.map((l) => ({ ...l, cost: l.price ? Math.round(l.qty * s.prices[l.price]) : 0 }));
  const total = withCost.reduce((a, l) => a + l.cost, 0);
  const concrete = withCost.filter((l) => l.unit === 'm3' && l.price === 'concrete').reduce((a, l) => a + l.qty, 0);
  return {
    lines: withCost,
    total,
    summary: {
      floorArea: r2(footprint * F),
      footprint: r2(footprint),
      extWallLength: r2(extLen),
      intWallLength: r2(intLen),
      columns: nCol,
      concrete: r2(concrete),
      steelTon: r2(steelKg / 1000),
      blocks: b20 + b10,
      costPerM2: footprint ? Math.round(total / (footprint * F)) : 0,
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
