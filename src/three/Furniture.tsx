import type { StyleDef } from '../model/styles';
import type { Room } from '../model/types';

type V3 = [number, number, number];

function Box({ p, s, c, r = 0.75, m = 0, e }: { p: V3; s: V3; c: string; r?: number; m?: number; e?: string }) {
  return (
    <mesh position={p} castShadow receiveShadow>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={r} metalness={m} emissive={e ?? '#000'} emissiveIntensity={e ? 1.6 : 0} />
    </mesh>
  );
}

function Cyl({ p, rt, rb, h, c, r = 0.7, e }: { p: V3; rt: number; rb: number; h: number; c: string; r?: number; e?: string }) {
  return (
    <mesh position={p} castShadow>
      <cylinderGeometry args={[rt, rb, h, 20]} />
      <meshStandardMaterial color={c} roughness={r} emissive={e ?? '#000'} emissiveIntensity={e ? 1.8 : 0} />
    </mesh>
  );
}

function Plant({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <Cyl p={[0, 0.2, 0]} rt={0.18} rb={0.14} h={0.4} c="#c9b8a0" />
      <mesh position={[0, 0.72, 0]} castShadow>
        <icosahedronGeometry args={[0.34, 1]} />
        <meshStandardMaterial color="#3f7a3a" roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0.12, 0.98, 0.05]} castShadow>
        <icosahedronGeometry args={[0.22, 1]} />
        <meshStandardMaterial color="#4f8f45" roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

function FloorLamp({ x, z, night }: { x: number; z: number; night: boolean }) {
  return (
    <group position={[x, 0, z]}>
      <Cyl p={[0, 0.02, 0]} rt={0.16} rb={0.16} h={0.04} c="#222" />
      <Cyl p={[0, 0.8, 0]} rt={0.015} rb={0.015} h={1.6} c="#222" r={0.3} />
      <Cyl p={[0, 1.6, 0]} rt={0.14} rb={0.22} h={0.26} c="#f3ead8" e={night ? '#ffcf8a' : undefined} />
    </group>
  );
}

/** Simple furniture per room type, coloured by the room's style. Plan metres; y up. */
export function Furniture({ r, st, night, doorSides = [] }: { r: Room; st: StyleDef; night: boolean; doorSides?: string[] }) {
  const cx = r.x + r.w / 2;
  const cz = r.y + r.d / 2;
  const long = r.w >= r.d;
  switch (r.type) {
    case 'bedroom': {
      const bw = Math.max(0.9, Math.min(1.8, r.w - 1.2));
      const bz = r.y + 0.2 + 1.05;
      return (
        <group>
          <Box p={[cx, 0.17, bz]} s={[bw + 0.1, 0.34, 2.1]} c={st.wood} r={0.6} />
          <Box p={[cx, 0.42, bz + 0.05]} s={[bw, 0.18, 1.95]} c="#f4f2ee" r={0.9} />
          <Box p={[cx, 0.53, bz + 0.35]} s={[bw + 0.02, 0.06, 1.3]} c={st.fabric} r={0.95} />
          <Box p={[cx, 0.62, r.y + 0.45]} s={[bw * 0.8, 0.16, 0.38]} c="#ffffff" r={0.95} />
          <Box p={[cx, 0.6, r.y + 0.24]} s={[bw + 0.3, 1.2, 0.08]} c={st.fabric} r={0.95} />
          <Box p={[cx - bw / 2 - 0.35, 0.25, r.y + 0.42]} s={[0.45, 0.5, 0.4]} c={st.wood} />
          <Box p={[cx + bw / 2 + 0.35, 0.25, r.y + 0.42]} s={[0.45, 0.5, 0.4]} c={st.wood} />
          <Cyl p={[cx - bw / 2 - 0.35, 0.68, r.y + 0.42]} rt={0.09} rb={0.12} h={0.26} c="#f3ead8" e={night ? '#ffcf8a' : undefined} />
          <Cyl p={[cx + bw / 2 + 0.35, 0.68, r.y + 0.42]} rt={0.09} rb={0.12} h={0.26} c="#f3ead8" e={night ? '#ffcf8a' : undefined} />
          {r.d > 3.4 && <Box p={[cx, 1.1, r.y + r.d - 0.32]} s={[Math.min(2.4, r.w - 0.6), 2.2, 0.6]} c={st.wood} r={0.5} />}
          {r.d > 3.4 && <Box p={[cx, 1.1, r.y + r.d - 0.62]} s={[0.02, 2.0, 0.01]} c="#111" />}
          <Box p={[cx, 0.006, bz + 0.6]} s={[bw + 1, 0.012, 1.6]} c={st.accent} r={1} />
        </group>
      );
    }
    case 'living':
      if (r.d < 2.2 || r.w < 2.2) {
        const tw = Math.min(1.8, r.w - 0.8);
        return (
          <group>
            <Box p={[cx, 0.74, cz]} s={[tw, 0.05, 0.9]} c={st.wood} r={0.4} />
            <Box p={[cx, 0.36, cz]} s={[0.1, 0.72, 0.1]} c="#222" />
            {[-1, 1].map((k) => <Box key={k} p={[cx + (k * tw) / 3, 0.45, cz - 0.6]} s={[0.42, 0.9, 0.42]} c={st.fabric} />)}
          </group>
        );
      }
      return (
        <group>
          <Box p={[cx, 0.006, cz]} s={[Math.min(3, r.w - 1.4), 0.012, Math.min(2.2, r.d - 1.6)]} c={st.accent} r={1} />
          <Box p={[cx, 0.22, r.y + r.d - 0.55]} s={[Math.min(2.8, r.w - 1), 0.44, 0.9]} c={st.fabric} r={0.95} />
          <Box p={[cx, 0.55, r.y + r.d - 0.18]} s={[Math.min(2.8, r.w - 1), 0.5, 0.2]} c={st.fabric} r={0.95} />
          <Box p={[cx - Math.min(2.8, r.w - 1) / 2 + 0.1, 0.4, r.y + r.d - 0.55]} s={[0.2, 0.36, 0.9]} c={st.fabric} />
          <Box p={[cx + Math.min(2.8, r.w - 1) / 2 - 0.1, 0.4, r.y + r.d - 0.55]} s={[0.2, 0.36, 0.9]} c={st.fabric} />
          <Box p={[cx, 0.4, cz]} s={[1.1, 0.06, 0.6]} c={st.wood} r={0.3} />
          <Box p={[cx, 0.2, cz]} s={[1, 0.34, 0.5]} c={st.wood} />
          {!doorSides.includes('n') && <Box p={[cx, 0.25, r.y + 0.3]} s={[Math.min(2.2, r.w - 1.2), 0.5, 0.4]} c={st.wood} r={0.5} />}
          {!doorSides.includes('n') && <Box p={[cx, 1.05, r.y + 0.12]} s={[1.4, 0.8, 0.05]} c="#0d0f13" r={0.2} m={0.4} e={night ? '#1b2a44' : undefined} />}
          {doorSides.includes('n') && !doorSides.includes('e') && <Box p={[r.x + r.w - 0.3, 0.25, cz]} s={[0.4, 0.5, Math.min(2.2, r.d - 1.2)]} c={st.wood} r={0.5} />}
          {doorSides.includes('n') && !doorSides.includes('e') && <Box p={[r.x + r.w - 0.12, 1.05, cz]} s={[0.05, 0.8, 1.4]} c="#0d0f13" r={0.2} m={0.4} e={night ? '#1b2a44' : undefined} />}
          <Plant x={r.x + 0.45} z={r.y + r.d - 0.45} />
          <FloorLamp x={r.x + r.w - 0.45} z={r.y + r.d - 0.4} night={night} />
        </group>
      );
    case 'kitchen': {
      const counter = long ? ([cx, 0.45, r.y + 0.32] as V3) : ([r.x + 0.32, 0.45, cz] as V3);
      const cs: V3 = long ? [r.w - 0.3, 0.9, 0.6] : [0.6, 0.9, r.d - 0.3];
      const top: V3 = long ? [r.w - 0.3, 0.04, 0.64] : [0.64, 0.04, r.d - 0.3];
      const upper: V3 = long ? [cx, 1.85, r.y + 0.2] : [r.x + 0.2, 1.85, cz];
      const us: V3 = long ? [r.w - 1.2, 0.7, 0.35] : [0.35, 0.7, r.d - 1.2];
      return (
        <group>
          <Box p={counter} s={cs} c="#f2efea" r={0.5} />
          <Box p={[counter[0], 0.92, counter[2]]} s={top} c={st.accent} r={0.2} m={0.1} />
          <Box p={upper} s={us} c="#f2efea" r={0.5} />
          <Box p={[r.x + r.w - 0.45, 0.95, r.y + r.d - 0.45]} s={[0.72, 1.9, 0.7]} c="#cfd3d8" r={0.25} m={0.6} />
          {r.w > 3 && r.d > 3 && <Box p={[cx, 0.45, cz + 0.5]} s={[1.6, 0.9, 0.8]} c={st.wood} />}
          {r.w > 3 && r.d > 3 && <Box p={[cx, 0.92, cz + 0.5]} s={[1.7, 0.04, 0.9]} c={st.accent} r={0.2} />}
        </group>
      );
    }
    case 'bath':
      return (
        <group>
          <Box p={[r.x + 0.5, 0.03, r.y + 0.5]} s={[0.9, 0.06, 0.9]} c="#e9eef0" r={0.2} />
          <mesh position={[r.x + 0.96, 1.0, r.y + 0.5]}>
            <boxGeometry args={[0.02, 2, 0.9]} />
            <meshStandardMaterial color="#d4ecff" transparent opacity={0.28} roughness={0.05} />
          </mesh>
          <Box p={[r.x + r.w - 0.3, 0.21, r.y + r.d - 0.4]} s={[0.38, 0.42, 0.55]} c="#fbfbfa" r={0.15} />
          <Box p={[cx, 0.42, r.y + r.d - 0.25]} s={[0.8, 0.84, 0.45]} c={st.wood} />
          <Box p={[cx, 0.86, r.y + r.d - 0.25]} s={[0.82, 0.04, 0.47]} c="#f5f5f3" r={0.1} />
          <Box p={[cx, 1.5, r.y + r.d - 0.04]} s={[0.7, 0.8, 0.02]} c="#cfe2ee" r={0.02} m={0.9} />
        </group>
      );
    case 'balcony':
      return (
        <group>
          <Cyl p={[cx, 0.36, cz]} rt={0.35} rb={0.35} h={0.04} c={st.wood} />
          <Cyl p={[cx, 0.18, cz]} rt={0.03} rb={0.03} h={0.36} c="#222" />
          <Box p={[cx - 0.65, 0.22, cz]} s={[0.5, 0.44, 0.5]} c={st.fabric} />
          <Box p={[cx + 0.65, 0.22, cz]} s={[0.5, 0.44, 0.5]} c={st.fabric} />
          <Plant x={r.x + 0.4} z={r.y + 0.4} s={1.2} />
          <Plant x={r.x + r.w - 0.4} z={r.y + 0.4} s={1.2} />
          {/* railing on the open side */}
          <Box p={[cx, 1, r.y + 0.03]} s={[r.w, 0.05, 0.05]} c="#1f2329" m={0.7} r={0.3} />
          <mesh position={[cx, 0.5, r.y + 0.03]}>
            <boxGeometry args={[r.w, 1, 0.02]} />
            <meshStandardMaterial color="#cfe6f5" transparent opacity={0.25} />
          </mesh>
        </group>
      );
    case 'office':
      return (
        <group>
          <Box p={[cx, 0.74, r.y + 0.45]} s={[Math.min(1.6, r.w - 0.6), 0.05, 0.7]} c={st.wood} />
          <Box p={[cx, 0.36, r.y + 0.45]} s={[0.06, 0.72, 0.6]} c="#222" />
          <Box p={[cx, 1.0, r.y + 0.2]} s={[0.6, 0.36, 0.03]} c="#0d0f13" e={night ? '#22344f' : undefined} />
          <Box p={[cx, 0.45, r.y + 1.15]} s={[0.5, 0.9, 0.5]} c={st.fabric} />
          <Plant x={r.x + r.w - 0.4} z={r.y + r.d - 0.4} />
        </group>
      );
    case 'corridor':
      return r.w * r.d > 6 ? <Plant x={r.x + r.w - 0.4} z={cz} /> : null;
    default:
      return null;
  }
}
