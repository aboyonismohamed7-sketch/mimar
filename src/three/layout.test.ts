import { describe, expect, it } from 'vitest';
import { sampleProject } from '../model/sample';
import { colliders, collide, layout } from './layout';

describe('3D layout', () => {
  const p = sampleProject();
  const l = layout(p);

  it('finds the entrance and front side from the external door', () => {
    expect(l.entrance).not.toBeNull();
    expect(['n', 's', 'e', 'w']).toContain(l.front);
  });

  it('windows leave a gap between sill and head', () => {
    const win = l.holes.find((h) => h.o.kind === 'window')!;
    const inGap = l.pieces.filter((pc) => pc.wall === win.wall && (win.along === 'h' ? pc.cx > win.a && pc.cx < win.b : pc.cz > win.a && pc.cz < win.b));
    expect(inGap.some((pc) => pc.y1 <= win.o.sill + 1e-6)).toBe(true);
    expect(inGap.some((pc) => pc.y0 >= win.o.sill + win.o.height - 1e-6)).toBe(true);
    expect(inGap.every((pc) => pc.y1 <= win.o.sill + 1e-6 || pc.y0 >= win.o.sill + win.o.height - 1e-6)).toBe(true);
  });

  it('walls block walking but doors let you through', () => {
    const boxes = colliders(l);
    // From the corridor centre, walking north into the living room through its door (x≈3) works…
    const through = collide(boxes, 3, 5.7, 0, -1.2);
    expect(through.z).toBeCloseTo(4.5);
    // …but walking north at x=1 stops at the solid wall (y=5) before reaching the living room.
    const blocked = collide(boxes, 1, 5.7, 0, -1.2);
    expect(blocked.z).toBeGreaterThan(5.2);
  });

  it('two floors put the stairs in the corridor', () => {
    expect(layout({ ...p, floors: 2 }).stairRoom?.id).toBe('cor');
  });
});
