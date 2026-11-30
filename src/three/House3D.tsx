import { OrbitControls, Sky, Stars } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { ACESFilmicToneMapping, CanvasTexture, SRGBColorSpace, Vector3 } from 'three';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';
import { floorRooms } from '../model/geometry';
import type { Project, Room } from '../model/types';
import { Building } from './Building';
import { layout, type Layout } from './layout';
import { GROUND, Site } from './Site';
import { newWalkInput, WalkPad, WalkRig, type WalkInput } from './Walk';

export type TimeOfDay = 'day' | 'sunset' | 'night';
export type ViewId = 'persp' | 'front' | 'side' | 'back' | 'top' | 'street';
export type Opts = {
  roof: boolean;
  labels: boolean;
  furniture: boolean;
  autoRotate?: boolean;
  interactive?: boolean;
  site?: boolean;
  time?: TimeOfDay;
  finish?: 'stone' | 'plaster';
  view?: ViewId;
  walk?: boolean;
  floor?: number;
  /** Floors view: show floors up to this one, cut open (null = whole building). */
  focus?: number | null;
  /** Colour each floor (floors view overview). */
  bands?: boolean;
  /** 5–21: sun position by hour; overrides `time`. */
  hour?: number;
  /** Start the walk standing at the biggest window, looking out. */
  windowView?: boolean;
};

/** Sun direction, colour and strength for an hour of the day (northern hemisphere, sun in the south). */
export function sunAt(hour: number, size: number) {
  const t = (hour - 6) / 12; // 0 sunrise … 1 sunset
  const ang = Math.PI * Math.min(1, Math.max(0, t));
  const elev = Math.sin(ang);
  const pos: [number, number, number] = [Math.cos(ang) * size * 1.8, Math.max(-0.3, elev) * size * 1.7 + (t < 0 || t > 1 ? -size : 0), size * 0.9];
  const night = hour < 5.6 || hour > 19.4;
  const low = elev < 0.28;
  return { pos, night, low, elev };
}

/** Room name drawn on a canvas sprite (works for Arabic/Hebrew and unmounts cleanly). */
function Label({ text, position }: { text: string; position: [number, number, number] }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d')!;
    const font = '600 44px Rubik, system-ui, sans-serif';
    ctx.font = font;
    const w = Math.ceil(ctx.measureText(text).width) + 48;
    c.width = w;
    c.height = 76;
    ctx.font = font;
    ctx.fillStyle = 'rgba(8,10,14,0.72)';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, 76, 22);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = /[֐-ۿ]/.test(text) ? 'rtl' : 'ltr';
    ctx.fillText(text, w / 2, 40);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return { t, aspect: w / 76 };
  }, [text]);
  useEffect(() => () => tex.t.dispose(), [tex]);
  const h = 0.42;
  return (
    <sprite position={position} scale={[h * tex.aspect, h, 1]} renderOrder={10}>
      <spriteMaterial map={tex.t} depthTest={false} transparent />
    </sprite>
  );
}

const FRONT_VEC: Record<string, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

function viewPose(view: ViewId, l: Layout, floors: number, H: number) {
  const b = l.b;
  const c = new Vector3((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);
  const size = Math.max(b.w, b.d, 6);
  const [fx, fz] = FRONT_VEC[l.front];
  const height = floors * H;
  const target = c.clone().setY(height * 0.4);
  const d = size * 1.55 + 9;
  // Along-axis coordinate of the entrance, so street/front views look through the gate.
  const e = l.entrance ? (l.entrance.a + l.entrance.b) / 2 : null;
  const ex = e !== null && fz ? e - c.x : 0;
  const ez = e !== null && fx ? e - c.z : 0;
  switch (view) {
    case 'front':
      return { pos: c.clone().add(new Vector3(fx * d + ex, height * 0.7 + 3.5, fz * d + ez)), target };
    case 'back':
      return { pos: c.clone().add(new Vector3(-fx * d, height * 0.7 + 3.5, -fz * d)), target };
    case 'side':
      return { pos: c.clone().add(new Vector3(fz * d, height * 0.7 + 3.5, -fx * d)), target };
    case 'top':
      return { pos: c.clone().add(new Vector3(fx * 0.01, size * 1.9 + height, fz * 0.01)), target: c.clone() };
    case 'street': {
      const far = (fx ? b.w : b.d) / 2 + 13.5;
      return { pos: c.clone().add(new Vector3(fx * far + ex, 1.7, fz * far + ez)), target: c.clone().add(new Vector3(ex, height * 0.45, ez)) };
    }
    default:
      return { pos: c.clone().add(new Vector3((fx + fz * 0.8) * d * 0.75, size * 0.9 + height + 4, (fz - fx * 0.8) * d * 0.75)), target };
  }
}

/** Glides the orbit camera to a preset view, then hands control back to the user. */
function CameraRig({ l, view, floors, H, ctl }: { l: Layout; view: ViewId; floors: number; H: number; ctl: React.RefObject<OrbitImpl | null> }) {
  const { camera } = useThree();
  const goal = useRef<{ pos: Vector3; target: Vector3; t: number } | null>(null);
  const aspect = useThree((st) => st.size.width / st.size.height);
  useEffect(() => {
    const pose = viewPose(view, l, floors, H);
    // Narrow (portrait) screens need the camera further back to fit the house.
    if (view !== 'street' && aspect < 1.2) pose.pos.sub(pose.target).multiplyScalar(Math.pow(1.2 / aspect, 0.75)).add(pose.target);
    goal.current = { ...pose, t: 0 };
  }, [view, l, floors, H, aspect]);
  useFrame((_, dt) => {
    const g = goal.current;
    if (!g || !ctl.current) return;
    g.t = Math.min(1, g.t + dt * 1.2);
    const k = g.t >= 1 ? 1 : 0.12;
    camera.position.lerp(g.pos, k);
    ctl.current.target.lerp(g.target, k);
    ctl.current.update();
    if (g.t >= 1) goal.current = null;
  });
  return null;
}

function Lights({ time, size, hour }: { time: TimeOfDay; size: number; hour?: number }) {
  let sun: [number, number, number] =
    time === 'day' ? [size * 0.8, size * 1.6, size * 0.9] : time === 'sunset' ? [size * 1.6, size * 0.28, size * 0.5] : [-size, size * 1.2, -size * 0.6];
  if (hour !== undefined) {
    const s = sunAt(hour, size);
    sun = s.night ? [-size, size * 1.2, -size * 0.6] : s.pos;
    time = s.night ? 'night' : s.low ? 'sunset' : 'day';
  }
  const shadow = size * 1.3;
  return (
    <>
      {time === 'night' ? (
        <>
          <color attach="background" args={['#060a14']} />
          <fog attach="fog" args={['#060a14', size * 2, size * 6]} />
          <Stars radius={200} depth={50} count={2500} factor={4} fade speed={0.5} />
        </>
      ) : (
        <>
          <Sky distance={4500} sunPosition={sun} turbidity={time === 'sunset' ? 9 : 4} rayleigh={time === 'sunset' ? 3 : 1.2} mieCoefficient={0.006} mieDirectionalG={0.85} />
          <fog attach="fog" args={[time === 'sunset' ? '#e9b38a' : '#cfe0ee', size * 3, size * 9]} />
        </>
      )}
      <hemisphereLight args={time === 'day' ? ['#fff4e0', '#b8ad97', 0.9] : time === 'sunset' ? ['#ffb98a', '#8a7a86', 0.6] : ['#2b3a66', '#1a1f2c', 0.22]} />
      <ambientLight intensity={time === 'night' ? 0.08 : 0.35} color="#fff6ea" />
      <directionalLight
        position={sun}
        intensity={time === 'day' ? 2.6 : time === 'sunset' ? 2.2 : 0.35}
        color={time === 'day' ? '#fff3df' : time === 'sunset' ? '#ff9f5a' : '#9db4ff'}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-camera-left={-shadow}
        shadow-camera-right={shadow}
        shadow-camera-top={shadow}
        shadow-camera-bottom={-shadow}
        shadow-camera-far={size * 6}
      />
    </>
  );
}

function Scene({ p, ls, o, walkInput, onRoom }: { p: Project; ls: Layout[]; o: Opts; walkInput: WalkInput; onRoom?: (r: Room | null) => void }) {
  const ctl = useRef<OrbitImpl>(null);
  const l = ls[0];
  const size = Math.max(l.b.w, l.b.d, 6) + 8;
  const sunInfo = o.hour !== undefined ? sunAt(o.hour, size) : null;
  const time: TimeOfDay = sunInfo ? (sunInfo.night ? 'night' : sunInfo.low ? 'sunset' : 'day') : (o.time ?? 'day');
  const night = time === 'night';
  const focus = o.walk ? null : (o.focus ?? null);
  const walkFloor = Math.min(o.floor ?? 0, Math.max(1, p.floors) - 1);
  const F = Math.max(1, p.floors);
  const center: [number, number, number] = [(l.b.minX + l.b.maxX) / 2, F * p.floorHeight * 0.4, (l.b.minY + l.b.maxY) / 2];
  return (
    <>
      <Lights time={time} size={size} hour={o.hour} />
      <Suspense fallback={null}>
        <Building p={p} ls={ls} focus={focus} bands={!o.walk && !!o.bands} look={{ finish: o.finish ?? 'stone', night, roof: o.walk ? true : o.roof, furniture: o.furniture, cutTop: !o.roof }} />
        {o.site !== false && <Site l={l} night={night} />}
        {o.site === false && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[center[0], GROUND - 0.01, center[2]]} receiveShadow>
            <circleGeometry args={[size * 2, 64]} />
            <meshStandardMaterial color="#1a212c" roughness={1} />
          </mesh>
        )}
        {!o.walk && (o.labels || focus !== null) &&
          floorRooms(p, focus ?? F - 1).map((r) => (
            <Label key={r.id} text={`${r.name}  ${(r.w * r.d).toFixed(1)} m²`} position={[r.x + r.w / 2, (focus ?? F - 1) * p.floorHeight + (o.roof && focus === null ? l.wallH + 1.4 : 1.4), r.y + r.d / 2]} />
          ))}
      </Suspense>
      {o.walk ? (
        <WalkRig p={p} l={ls[walkFloor]} input={walkInput} floor={walkFloor} onRoom={onRoom} windowView={o.windowView} />
      ) : (
        <>
          <OrbitControls ref={ctl as never} makeDefault enableDamping autoRotate={o.autoRotate} autoRotateSpeed={0.7} enabled={o.interactive !== false}
            maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={size * 5} target={center} />
          <CameraRig l={l} view={o.view ?? 'persp'} floors={focus !== null ? focus + 1 : F} H={p.floorHeight} ctl={ctl} />
        </>
      )}
    </>
  );
}

export default function House3D({ p, opts, className = '', onRoom }: { p: Project; opts: Opts; className?: string; onRoom?: (r: Room | null) => void }) {
  const ls = useMemo(() => Array.from({ length: Math.max(1, p.floors) }, (_, f) => layout(p, f)), [p]);
  const l = ls[0];
  const walkInput = useMemo(newWalkInput, []);
  const first = useRef(viewPose(opts.view ?? 'persp', l, Math.max(1, p.floors), p.floorHeight));
  return (
    <div className={`relative ${className}`}>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ position: first.current.pos.toArray() as [number, number, number], fov: opts.walk ? 70 : 42, near: 0.05, far: 6000 }}
        gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.95 }}
      >
        <Scene p={p} ls={ls} o={opts} walkInput={walkInput} onRoom={onRoom} />
      </Canvas>
      {opts.walk && <WalkPad input={walkInput} />}
    </div>
  );
}
