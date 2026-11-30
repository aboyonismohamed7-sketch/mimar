import { describe, expect, it } from 'vitest';
import { sampleProject } from '../model/sample';
import { applyActions, parseDesigns, stripBlocks } from './claude';

describe('assistant actions', () => {
  it('updates a room and ignores replies without actions', () => {
    const p = sampleProject();
    expect(applyActions(p, 'no changes here')).toBeNull();
    const n = applyActions(p, 'Done.\n```mimar-actions\n[{"op":"updateRoom","id":"kit","patch":{"w":5}}]\n```')!;
    expect(n.rooms.find((r) => r.id === 'kit')!.w).toBe(5);
  });

  it('replacePlan links openings to the new rooms', () => {
    const p = sampleProject();
    const n = applyActions(p, '```mimar-actions\n[{"op":"replacePlan","rooms":[{"name":"A","type":"living","x":0,"y":0,"w":5,"d":4},{"name":"B","type":"bath","x":5,"y":0,"w":2,"d":2}],"openings":[{"room":1,"side":"w","offset":1,"width":0.8,"height":2.1,"sill":0,"kind":"door"},{"room":9,"side":"n"}]}]\n```')!;
    expect(n.rooms).toHaveLength(2);
    expect(n.openings).toHaveLength(1);
    expect(n.openings[0].roomId).toBe(n.rooms[1].id);
  });

  it('deleting a room removes its openings; bad JSON is ignored', () => {
    const p = sampleProject();
    const n = applyActions(p, '```mimar-actions\n[{"op":"deleteRoom","id":"b2"}]\n```')!;
    expect(n.openings.some((o) => o.roomId === 'b2')).toBe(false);
    expect(applyActions(p, '```mimar-actions\n[{oops\n```')).toBeNull();
  });

  it('parses designs and strips blocks from the visible text', () => {
    const txt = 'Here you go\n```mimar-designs\n[{"title":"Warm","style":"scandi","palette":["#fff"],"materials":[],"furniture":[],"budget":"","why":""},{"title":"X","style":"nope","palette":[],"materials":[],"furniture":[],"budget":"","why":""}]\n```';
    const d = parseDesigns(txt);
    expect(d).toHaveLength(2);
    expect(d[1].style).toBe('modern');
    expect(stripBlocks(txt)).toBe('Here you go');
  });
});
