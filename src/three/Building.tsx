import { useMemo } from 'react';
import { BoxGeometry, DoubleSide, MeshStandardMaterial, type Material, type Texture } from 'three';
import { STYLES } from '../model/styles';
import { floorOpenings, floorRooms } from '../model/geometry';
import type { Project, Room } from '../model/types';
import { Furniture } from './Furniture';
import { EXT_T, SLAB, type Hole, type Layout, type Piece } from './layout';
import { marble, plaster, sized, stone, tiles, wood } from './textures';

export type Look = { finish: 'stone' | 'plaster'; night: boolean; roof: boolean; furniture: boolean; cutTop: boolean };

const styleOf = (r: Room | null, p: Project) => STYLES[r?.style ?? p.style];

/** Materials are shared between meshes; one cache per building render. */
function useMats(p: Project, look: Look) {
  return useMemo(() => {
    const cache = new Map<string, Material>();
    const get = (key: string, make: () => Material) => {
      if (!cache.has(key)) cache.set(key, make());
      return cache.get(key)!;
    };
    const tex = (t: Texture, w: number, h: number) => sized(t, w, h);
    return {
      wallFace(room: Room | null, w: number, h: number) {
        if (!room) {
          return look.finish === 'stone'
            ? get(`ext-stone-${w.toFixed(1)}-${h.toFixed(1)}`, () => new MeshStandardMaterial({ map: tex(stone(), w, h), roughness: 0.92 }))
            : get(`ext-plaster-${w.toFixed(1)}-${h.toFixed(1)}`, () => new MeshStandardMaterial({ map: tex(plaster('#efe9df'), w, h), roughness: 0.95 }));
        }
        const st = styleOf(room, p);
        const bath = room.type === 'bath';
        const key = `int-${bath ? 'bath' : st.wall}-${w.toFixed(1)}-${h.toFixed(1)}`;
        return get(key, () =>
          new MeshStandardMaterial({ map: tex(bath ? tiles('#e9eef0', 4, '#cfd6d9') : plaster(st.wall), w, h), roughness: bath ? 0.35 : 0.95 }),
        );
      },
      edge: get('edge', () => new MeshStandardMaterial({ color: look.finish === 'stone' ? '#d9c9a8' : '#e7e1d6', roughness: 0.9 })),
      floor(room: Room) {
        const st = styleOf(room, p);
        const key = `floor-${room.id}`;
        return get(key, () => {
          if (room.type === 'balcony') return new MeshStandardMaterial({ map: tex(tiles('#b9ad98', 3, '#8f8576'), room.w, room.d), roughness: 0.8 });
          if (room.type === 'bath') return new MeshStandardMaterial({ map: tex(tiles('#d9dde0', 3, '#b8bec2'), room.w, room.d), roughness: 0.3 });
          if (room.type === 'kitchen' && st.floorKind === 'wood') return new MeshStandardMaterial({ map: tex(tiles('#d7d2c9', 2), room.w, room.d), roughness: 0.4 });
          const t = st.floorKind === 'wood' ? wood(st.wood) : st.floorKind === 'marble' ? marble(st.floor) : tiles(st.floor, st.tilePer);
          return new MeshStandardMaterial({ map: tex(t, room.w, room.d), roughness: st.floorKind === 'marble' ? 0.18 : st.floorKind === 'wood' ? 0.6 : 0.45, metalness: 0.02 });
        });
      },
      ceiling: get('ceil', () => new MeshStandardMaterial({ color: '#f4f1ec', roughness: 1, side: DoubleSide })),
      slabEdge: get('slab', () => new MeshStandardMaterial({ color: '#ece6dc', roughness: 0.9 })),
      roof: get('roof', () => new MeshStandardMaterial({ map: tex(tiles('#b8b2a8', 2, '#9e978c'), 30, 30), roughness: 0.95 })),
      frame: get('frame', () => new MeshStandardMaterial({ color: '#2b2f36', roughness: 0.4, metalness: 0.6 })),
      glass: get(`glass-${look.night}`, () =>
        new MeshStandardMaterial({
          color: look.night ? '#ffd9a0' : '#a9cfe8',
          emissive: look.night ? '#ffb45c' : '#000000',
          emissiveIntensity: look.night ? 0.9 : 0,
          transparent: true,
          opacity: look.night ? 0.85 : 0.32,
          roughness: 0.05,
          metalness: 0.3,
        }),
      ),
      door: get('door', () => new MeshStandardMaterial({ map: wood('#7a5638'), roughness: 0.6 })),
      mainDoor: get('mainDoor', () => new MeshStandardMaterial({ color: '#3a2a1d', roughness: 0.5, metalness: 0.1 })),
      rail: get('rail', () => new MeshStandardMaterial({ color: '#1f2329', roughness: 0.4, metalness: 0.7 })),
      step: get('step', () => new MeshStandardMaterial({ map: marble('#e9e4da'), roughness: 0.25 })),
    };
  }, [p, look.finish, look.night]);
}

type Mats = ReturnType<typeof useMats>;

/** One wall box: the big faces get the material of the room (or the outside) they face. */
function WallBox({ pc, m }: { pc: Piece; m: Mats }) {
  const h = pc.y1 - pc.y0;
  const along = pc.wall.dir === 'h';
  const len = along ? pc.lx : pc.lz;
  const plusM = m.wallFace(pc.plus, len, h);
  const minusM = m.wallFace(pc.minus, len, h);
  // BoxGeometry material order: +x, −x, +y, −y, +z, −z
  const mats = along ? [m.edge, m.edge, m.edge, m.edge, plusM, minusM] : [plusM, minusM, m.edge, m.edge, m.edge, m.edge];
  const geo = useMemo(() => new BoxGeometry(pc.lx, h, pc.lz), [pc.lx, h, pc.lz]);
  return <mesh geometry={geo} material={mats} position={[pc.cx, pc.y0 + h / 2, pc.cz]} castShadow receiveShadow />;
}

function Opening({ h, m, isEntrance, night }: { h: Hole; m: Mats; isEntrance: boolean; night: boolean }) {
  const o = h.o;
  const t = h.wall.external ? EXT_T : 0.14;
  const w = h.b - h.a;
  const mid = (h.a + h.b) / 2;
  const at = (along: number, y: number, across = 0): [number, number, number] => (h.along === 'h' ? [along, y, h.fixed + across] : [h.fixed + across, y, along]);
  const size = (along: number, y: number, across: number): [number, number, number] => (h.along === 'h' ? [along, y, across] : [across, y, along]);
  const f = 0.06;
  if (o.kind === 'window') {
    const y0 = o.sill;
    const y1 = o.sill + o.height;
    return (
      <group>
        <mesh position={at(mid, y0 + f / 2)} material={m.frame}><boxGeometry args={size(w, f, t + 0.02)} /></mesh>
        <mesh position={at(mid, y1 - f / 2)} material={m.frame}><boxGeometry args={size(w, f, t + 0.02)} /></mesh>
        <mesh position={at(h.a + f / 2, (y0 + y1) / 2)} material={m.frame}><boxGeometry args={size(f, o.height, t + 0.02)} /></mesh>
        <mesh position={at(h.b - f / 2, (y0 + y1) / 2)} material={m.frame}><boxGeometry args={size(f, o.height, t + 0.02)} /></mesh>
        <mesh position={at(mid, (y0 + y1) / 2)} material={m.frame}><boxGeometry args={size(0.04, o.height, 0.05)} /></mesh>
        <mesh position={at(mid, (y0 + y1) / 2)} material={m.glass}><boxGeometry args={size(w - f * 2, o.height - f * 2, 0.02)} /></mesh>
        {h.wall.external && <mesh position={at(mid, y0 - 0.03, 0)} material={m.edge}><boxGeometry args={size(w + 0.2, 0.06, t + 0.12)} /></mesh>}
        {night && h.wall.external && <pointLight position={at(mid, (y0 + y1) / 2)} color="#ffb45c" intensity={0.6} distance={3} />}
      </group>
    );
  }
  // Door: a leaf standing open by 80° from its hinge, a solid entrance door, or a glass sliding door.
  const top = o.sill + o.height;
  const toBalcony = h.plus?.type === 'balcony' || h.minus?.type === 'balcony';
  if (!isEntrance && (w >= 1.6 || toBalcony)) {
    return (
      <group>
        <mesh position={at(mid, top - f / 2)} material={m.frame}><boxGeometry args={size(w, f, t + 0.02)} /></mesh>
        <mesh position={at(h.a + f / 2, o.height / 2)} material={m.frame}><boxGeometry args={size(f, o.height, t + 0.02)} /></mesh>
        <mesh position={at(h.b - f / 2, o.height / 2)} material={m.frame}><boxGeometry args={size(f, o.height, t + 0.02)} /></mesh>
        <mesh position={at(h.a + w * 0.3, o.height / 2, -0.03)} material={m.frame}><boxGeometry args={size(0.05, o.height, 0.05)} /></mesh>
        <mesh position={at(h.a + w * 0.15, (o.height - f) / 2, -0.03)} material={m.glass}><boxGeometry args={size(w * 0.3 - f, o.height - f, 0.02)} /></mesh>
        <mesh position={at(h.b - w * 0.2, (o.height - f) / 2, 0.03)} material={m.glass}><boxGeometry args={size(w * 0.4 - f, o.height - f, 0.02)} /></mesh>
        <mesh position={at(h.b - w * 0.4, o.height / 2, 0.03)} material={m.frame}><boxGeometry args={size(0.05, o.height, 0.05)} /></mesh>
      </group>
    );
  }
  if (isEntrance) {
    return (
      <group>
        <mesh position={at(mid, top + 0.06)} material={m.frame}><boxGeometry args={size(w + 0.2, 0.12, t + 0.04)} /></mesh>
        <mesh position={at(h.a + w * 0.25, o.height / 2, 0)} material={m.mainDoor} castShadow><boxGeometry args={size(w / 2 - 0.02, o.height, 0.07)} /></mesh>
        <mesh position={at(h.b - w * 0.25, o.height / 2, 0)} material={m.mainDoor} castShadow><boxGeometry args={size(w / 2 - 0.02, o.height, 0.07)} /></mesh>
      </group>
    );
  }
  const hingeAlong = h.a + 0.03;
  const leaf = w - 0.06;
  const ang = (80 * Math.PI) / 180;
  const dir = h.plus ? 1 : -1;
  const cx = hingeAlong + Math.cos(ang) * (leaf / 2);
  const off = dir * Math.sin(ang) * (leaf / 2);
  const rotY = h.along === 'h' ? -dir * ang : Math.PI / 2 + dir * ang;
  const pos = at(cx, o.height / 2, off);
  return (
    <group>
      <mesh position={pos} rotation={[0, rotY, 0]} material={m.door} castShadow>
        <boxGeometry args={[leaf, o.height - 0.02, 0.04]} />
      </mesh>
      <mesh position={at(mid, top + 0.03)} material={m.edge}><boxGeometry args={size(w, 0.06, t + 0.03)} /></mesh>
    </group>
  );
}

function Stairs({ room, H, m }: { room: Room; H: number; m: Mats }) {
  const n = Math.round(H / 0.175);
  const rise = H / n;
  const along = room.w >= room.d;
  const run = Math.min(0.28, ((along ? room.w : room.d) - 0.6) / n);
  const width = Math.min(1.1, (along ? room.d : room.w) - 0.2);
  return (
    <group>
      {Array.from({ length: n }, (_, i) => {
        const a = (along ? room.x : room.y) + 0.3 + run * (i + 0.5);
        const c = (along ? room.y : room.x) + 0.1 + width / 2;
        const y = rise * (i + 1);
        return (
          <mesh key={i} position={along ? [a, y / 2, c] : [c, y / 2, a]} material={m.step} castShadow receiveShadow>
            <boxGeometry args={along ? [run, y, width] : [width, y, run]} />
          </mesh>
        );
      })}
      <mesh
        position={along ? [(room.x + 0.3 + (run * n) / 2), H * 0.55 + 0.45, room.y + 0.1 + width] : [room.x + 0.1 + width, H * 0.55 + 0.45, room.y + 0.3 + (run * n) / 2]}
        rotation={along ? [0, 0, Math.atan2(H, run * n)] : [Math.atan2(H, run * n), 0, 0]}
        material={m.rail}
      >
        <boxGeometry args={along ? [Math.hypot(run * n, H), 0.04, 0.04] : [0.04, 0.04, Math.hypot(run * n, H)]} />
      </mesh>
    </group>
  );
}

function RoomLight({ r, H }: { r: Room; H: number }) {
  return (
    <group position={[r.x + r.w / 2, H - 0.35, r.y + r.d / 2]}>
      <pointLight color="#ffcf8a" intensity={Math.min(6, r.w * r.d * 0.35)} distance={Math.max(r.w, r.d) * 1.6} decay={1.6} />
      <mesh>
        <sphereGeometry args={[0.14, 16, 12]} />
        <meshStandardMaterial color="#fff3d6" emissive="#ffcf8a" emissiveIntensity={2} />
      </mesh>
    </group>
  );
}

const FLOOR_TINT = ['#f0a63a', '#5ab0ff', '#7ee2b8', '#c48bff', '#ff8a8a', '#ffd25a'];

export function Building({ p, ls, look, focus = null, bands = false }: { p: Project; ls: Layout[]; look: Look; focus?: number | null; bands?: boolean }) {
  const m = useMats(p, look);
  const H = p.floorHeight;
  const F = Math.max(1, p.floors);
  return (
    <group>
      {Array.from({ length: F }, (_, f) => {
        if (focus !== null && f > focus) return null;
        const l = ls[f];
        const rooms = floorRooms(p, f);
        const openings = floorOpenings(p, f);
        const below = f > 0 ? ls[f - 1] : null;
        const stairBelow = below?.stairRoom ?? null;
        const top = focus !== null ? f === focus : f === F - 1;
        const showCeil = !top || (look.roof && focus === null);
        const extWalls = l.walls.filter((w) => w.external);
        // A room standing over the stairs from the floor below has no floor plate (it's the stairwell).
        const overStairs = (r: Room) => !!stairBelow && stairBelow.x + stairBelow.w / 2 > r.x && stairBelow.x + stairBelow.w / 2 < r.x + r.w && stairBelow.y + stairBelow.d / 2 > r.y && stairBelow.y + stairBelow.d / 2 < r.y + r.d;
        return (
          <group key={f} position={[0, f * H, 0]}>
            {rooms.map((r) =>
              overStairs(r) ? null : (
                <mesh key={r.id} position={[r.x + r.w / 2, 0.003, r.y + r.d / 2]} rotation={[-Math.PI / 2, 0, 0]} material={m.floor(r)} receiveShadow>
                  <planeGeometry args={[r.w, r.d]} />
                </mesh>
              ),
            )}
            {l.pieces.map((pc, i) => <WallBox key={i} pc={pc} m={m} />)}
            {l.holes.map((h) => <Opening key={h.o.id} h={h} m={m} isEntrance={f === 0 && h === l.entrance} night={look.night} />)}
            {look.furniture &&
              rooms.map((r) =>
                l.stairRoom?.id === r.id || overStairs(r) ? null : (
                  <Furniture key={r.id} r={r} st={styleOf(r, p)} night={look.night} doorSides={openings.filter((o) => o.roomId === r.id && o.kind === 'door').map((o) => o.side)} />
                ),
              )}
            {l.stairRoom && f < F - 1 && <Stairs room={l.stairRoom} H={H} m={m} />}
            {look.night && rooms.slice(0, f === 0 ? 10 : 5).map((r) => <RoomLight key={r.id} r={r} H={l.wallH} />)}
            {showCeil && (
              <group position={[0, l.wallH, 0]}>
                {rooms.map((r) =>
                  l.stairRoom?.id === r.id && !top ? null : (
                    <mesh key={r.id} position={[r.x + r.w / 2, SLAB / 2, r.y + r.d / 2]} material={top ? [m.slabEdge, m.slabEdge, m.roof, m.ceiling, m.slabEdge, m.slabEdge] : m.slabEdge} castShadow receiveShadow>
                      <boxGeometry args={[r.w + 0.02, SLAB, r.d + 0.02]} />
                    </mesh>
                  ),
                )}
                {extWalls.map((w, i) => (
                  <mesh key={i} position={[(w.x1 + w.x2) / 2, SLAB / 2, (w.y1 + w.y2) / 2]} material={m.edge} castShadow>
                    <boxGeometry args={w.dir === 'h' ? [w.length + EXT_T + 0.1, SLAB + 0.04, EXT_T + 0.1] : [EXT_T + 0.1, SLAB + 0.04, w.length + EXT_T + 0.1]} />
                  </mesh>
                ))}
                {top &&
                  extWalls.map((w, i) => (
                    <mesh key={`par${i}`} position={[(w.x1 + w.x2) / 2, SLAB + 0.45, (w.y1 + w.y2) / 2]} material={m.wallFace(null, w.length, 0.9)} castShadow>
                      <boxGeometry args={w.dir === 'h' ? [w.length + EXT_T, 0.9, 0.2] : [0.2, 0.9, w.length + EXT_T]} />
                    </mesh>
                  ))}
              </group>
            )}
            {bands && (
              <group>
                {rooms.map((r) => (
                  <mesh key={`band${r.id}`} position={[r.x + r.w / 2, H / 2 - 0.05, r.y + r.d / 2]} renderOrder={5}>
                    <boxGeometry args={[r.w + 0.42, H - 0.12, r.d + 0.42]} />
                    <meshBasicMaterial color={FLOOR_TINT[f % FLOOR_TINT.length]} transparent opacity={focus === f ? 0.0 : 0.5} depthWrite={false} />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        );
      })}
      {floorRooms(p, 0).map((r) => (
        <mesh key={r.id} position={[r.x + r.w / 2, -0.15, r.y + r.d / 2]} receiveShadow>
          <boxGeometry args={[r.w + 0.3, 0.3, r.d + 0.3]} />
          <meshStandardMaterial color="#b9b1a3" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

export { FLOOR_TINT };
