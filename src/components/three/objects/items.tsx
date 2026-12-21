import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { COLOR_HEX, makeHaloSprite } from '../../../lib/fireworks/palette';

/* Shared gold material props for all ornaments */
const GOLD_FACE = {
  color: '#ffb61c',
  metalness: 1,
  roughness: 0.21,
  clearcoat: 0.8,
  clearcoatRoughness: 0.12,
  envMapIntensity: 1.55,
  emissive: '#8a4700',
  emissiveIntensity: 0.6,
} as const;

const GOLD_SIDE = {
  color: '#d08a16',
  metalness: 1,
  roughness: 0.3,
  envMapIntensity: 1.4,
  emissive: '#3a2000',
  emissiveIntensity: 0.4,
} as const;

/** Smooth boolean — used for shared static geometry cleanup on hot reload. */
function disposeOnUnmount(geo: THREE.BufferGeometry) {
  return () => geo.dispose();
}

/* ───────────────────────────── Gold star ───────────────────────────── */

let starGeoCache: THREE.ExtrudeGeometry | null = null;
function getStarGeo() {
  if (starGeoCache) return starGeoCache;
  const shape = new THREE.Shape();
  const spikes = 5;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 1 : 0.46;
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.3,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 4,
  });
  geo.center();
  starGeoCache = geo;
  return geo;
}

export function GoldStar({ tint = '#ffd35c' }: { tint?: string }) {
  return (
    <mesh geometry={getStarGeo()}>
      <meshPhysicalMaterial {...GOLD_FACE} color={tint} />
    </mesh>
  );
}

/* ───────────────────────────── Gold balloon ───────────────────────────── */

const BALLOON_STRING = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.7, 0),
    new THREE.Vector3(0.11, -1.02, 0.03),
    new THREE.Vector3(-0.07, -1.32, -0.02),
    new THREE.Vector3(0.09, -1.62, 0.02),
    new THREE.Vector3(-0.02, -1.92, 0),
  ]);
  return new THREE.TubeGeometry(curve, 28, 0.013, 5, false);
})();

export function Balloon({ color = '#ffc94a', highlight = '#fff0c4' }: { color?: string; highlight?: string }) {
  return (
    <group>
      {/* latex-look metallic body */}
      <mesh position={[0, 0.1, 0]} scale={[0.62, 0.76, 0.62]}>
        <sphereGeometry args={[1, 36, 26]} />
        <meshPhysicalMaterial
          color={color}
          metalness={0.86}
          roughness={0.16}
          clearcoat={1}
          clearcoatRoughness={0.06}
          envMapIntensity={1.9}
          emissive={color}
          emissiveIntensity={0.16}
        />
      </mesh>
      {/* soft specular streak */}
      <mesh position={[-0.2, 0.38, 0.36]} scale={[0.1, 0.24, 0.07]} rotation={[0.1, 0, 0.5]}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color={highlight} transparent opacity={0.5} />
      </mesh>
      {/* tied knot */}
      <mesh position={[0, -0.68, 0]}>
        <coneGeometry args={[0.095, 0.17, 12]} />
        <meshStandardMaterial color={color} metalness={0.8} roughness={0.25} />
      </mesh>
      {/* curling string */}
      <mesh geometry={BALLOON_STRING}>
        <meshBasicMaterial color="#ffe4a4" transparent opacity={0.5} />
      </mesh>
    </group>
  );
}

/* ───────────────────────────── Gift box ───────────────────────────── */

export function GiftBox({ wrap = '#b51f46', ribbon = '#ffd35c' }: { wrap?: string; ribbon?: string }) {
  return (
    <group>
      {/* body */}
      <mesh>
        <boxGeometry args={[1.04, 0.86, 1.04]} />
        <meshPhysicalMaterial
          color={wrap}
          metalness={0.5}
          roughness={0.3}
          clearcoat={0.85}
          clearcoatRoughness={0.18}
          envMapIntensity={1.3}
          emissive={wrap}
          emissiveIntensity={0.12}
        />
      </mesh>
      {/* lid */}
      <mesh position={[0, 0.47, 0]}>
        <boxGeometry args={[1.14, 0.2, 1.14]} />
        <meshPhysicalMaterial
          color={wrap}
          metalness={0.55}
          roughness={0.26}
          clearcoat={0.9}
          clearcoatRoughness={0.14}
          envMapIntensity={1.4}
          emissive={wrap}
          emissiveIntensity={0.14}
        />
      </mesh>
      {/* ribbon wrapping the body */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[0.17, 0.87, 1.09]} />
        <meshPhysicalMaterial {...GOLD_FACE} color={ribbon} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[1.09, 0.87, 0.17]} />
        <meshPhysicalMaterial {...GOLD_FACE} color={ribbon} />
      </mesh>
      {/* ribbon wrapping the lid */}
      <mesh position={[0, 0.47, 0]}>
        <boxGeometry args={[0.17, 0.215, 1.17]} />
        <meshPhysicalMaterial {...GOLD_FACE} color={ribbon} />
      </mesh>
      <mesh position={[0, 0.47, 0]}>
        <boxGeometry args={[1.17, 0.215, 0.17]} />
        <meshPhysicalMaterial {...GOLD_FACE} color={ribbon} />
      </mesh>
      {/* bow loops */}
      <mesh position={[-0.17, 0.73, 0]} rotation={[0, 0, 0.5]}>
        <torusGeometry args={[0.16, 0.052, 10, 24]} />
        <meshPhysicalMaterial {...GOLD_FACE} color={ribbon} />
      </mesh>
      <mesh position={[0.17, 0.73, 0]} rotation={[0, 0, -0.5]}>
        <torusGeometry args={[0.16, 0.052, 10, 24]} />
        <meshPhysicalMaterial {...GOLD_FACE} color={ribbon} />
      </mesh>
      <mesh position={[0, 0.68, 0]}>
        <sphereGeometry args={[0.085, 16, 12]} />
        <meshPhysicalMaterial {...GOLD_FACE} color={ribbon} />
      </mesh>
    </group>
  );
}

/* ───────────────────────────── Ornament bauble ───────────────────────────── */

export function Ornament({ color = '#7b4dff', trim = '#ffd35c' }: { color?: string; trim?: string }) {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[0.5, 36, 28]} />
        <meshPhysicalMaterial
          color={color}
          metalness={0.95}
          roughness={0.12}
          clearcoat={1}
          clearcoatRoughness={0.05}
          envMapIntensity={2}
          emissive={color}
          emissiveIntensity={0.16}
        />
      </mesh>
      {/* gold equator band */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.505, 0.03, 10, 56]} />
        <meshPhysicalMaterial {...GOLD_FACE} color={trim} />
      </mesh>
      {/* cap + hanging loop */}
      <mesh position={[0, 0.555, 0]}>
        <cylinderGeometry args={[0.125, 0.155, 0.14, 18]} />
        <meshPhysicalMaterial {...GOLD_FACE} color={trim} />
      </mesh>
      <mesh position={[0, 0.69, 0]}>
        <torusGeometry args={[0.085, 0.022, 8, 22]} />
        <meshPhysicalMaterial {...GOLD_FACE} color={trim} />
      </mesh>
      {/* glossy highlight */}
      <mesh position={[-0.19, 0.2, 0.4]} scale={[0.07, 0.16, 0.045]} rotation={[0, 0, 0.6]}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.36} />
      </mesh>
    </group>
  );
}

/* ───────────────────────────── Curly ribbon ───────────────────────────── */

export function Ribbon({ color = '#ffd35c' }: { color?: string }) {
  const geo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const u = i / 64;
      const ang = u * Math.PI * 3.3 + 0.4;
      const r = 0.24 + 0.17 * Math.sin(u * Math.PI);
      pts.push(new THREE.Vector3(Math.cos(ang) * r, (u - 0.5) * 1.42, Math.sin(ang) * r * 0.72));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 110, 0.064, 10, false);
  }, []);
  useEffect(() => disposeOnUnmount(geo), [geo]);

  return (
    <group>
      <mesh geometry={geo}>
        <meshPhysicalMaterial {...GOLD_FACE} color={color} roughness={0.24} />
      </mesh>
      <mesh geometry={geo} scale={[0.66, 0.86, 0.66]} rotation={[0, Math.PI, 0]} position={[0.08, 0.06, 0.04]}>
        <meshPhysicalMaterial
          color="#ff7fae"
          metalness={0.9}
          roughness={0.2}
          clearcoat={0.9}
          clearcoatRoughness={0.1}
          envMapIntensity={1.7}
          emissive="#5a0f2a"
          emissiveIntensity={0.35}
        />
      </mesh>
    </group>
  );
}

/* ───────────────────────────── Glowing orb ───────────────────────────── */

export function GlowSphere({ color = COLOR_HEX.gold, size = 0.34 }: { color?: string; size?: number }) {
  const texture = useMemo(() => {
    const tex = new THREE.CanvasTexture(makeHaloSprite(color, 128));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [color]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group>
      <sprite scale={[size * 10.5, size * 10.5, 1]}>
        <spriteMaterial
          map={texture}
          color={color}
          transparent
          opacity={0.7}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>
      <mesh>
        <sphereGeometry args={[size, 28, 22]} />
        <meshPhysicalMaterial
          color={color}
          emissive={color}
          emissiveIntensity={1.7}
          metalness={0.55}
          roughness={0.18}
          clearcoat={1}
          transparent
          opacity={0.9}
        />
      </mesh>
      <mesh scale={1.28}>
        <sphereGeometry args={[size, 22, 16]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.13}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

export { GOLD_FACE, GOLD_SIDE };
