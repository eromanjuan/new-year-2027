import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { layout } from '../../lib/interaction';
import { useExperience } from '../../lib/store';

const PALETTE = ['#ffd257', '#ff7fae', '#27e1ff', '#a66bff', '#fff1cf', '#ffb347', '#5cf28b', '#ff5a5a'];
const TOP = 3.15;
const SPAN = 6.4;

interface Bit {
  x: number;
  y0: number;
  z: number;
  speed: number;
  swaySpeed: number;
  swayAmp: number;
  phase: number;
  flutter: number;
  sx: number;
  sy: number;
  sz: number;
  flutterAmp: number;
  color: string;
}

/**
 * Instanced metallic confetti that flutters down once the full celebration
 * cast is revealed (revealStage ≥ 3). One draw call, fully deterministic.
 */
export function Confetti({ count = 150 }: { count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const size = useThree((s) => s.size);
  const active = useExperience((s) => s.phase === 'celebration' && s.revealStage >= 3);
  const reduced = useExperience((s) => s.reducedMotion);
  const activeRef = useRef(active);
  activeRef.current = active;
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const tRef = useRef(0);

  const items = useMemo<Bit[]>(
    () =>
      Array.from({ length: count }, (_, i) => ({
        x: Math.random() * 2 - 1,
        y0: Math.random() * SPAN,
        z: -1.9 + Math.random() * 3.6,
        speed: 0.62 + Math.random() * 0.72,
        swaySpeed: 0.8 + Math.random() * 1.5,
        swayAmp: 0.18 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
        flutter: 2.2 + Math.random() * 3.4,
        sx: (Math.random() - 0.5) * 3.2,
        sy: (Math.random() - 0.5) * 2.4,
        sz: (Math.random() - 0.5) * 3.6,
        flutterAmp: 0.45 + Math.random() * 0.55,
        color: PALETTE[i % PALETTE.length],
      })),
    [count],
  );

  const geometry = useMemo(() => new THREE.PlaneGeometry(0.085, 0.13), []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (mesh) {
      items.forEach((it, i) => mesh.setColorAt(i, tmpColor.set(it.color)));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [items, tmpColor]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame((_, rawDt) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(rawDt, 0.05);
    const on = activeRef.current && layout.heroVisible;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.opacity += ((on ? 0.96 : 0) - mat.opacity) * (1 - Math.exp(-dt * 4.5));
    mesh.visible = mat.opacity > 0.015;
    if (!mesh.visible) return;

    const t = (tRef.current += dt);
    const reducedNow = reducedRef.current;
    // aspect-corrected half width of the camera plane: tan(17.5°) · 9 · aspect
    const viewHalfW = Math.tan((35 * Math.PI) / 360) * 9 * (size.width / Math.max(1, size.height));
    const spread = viewHalfW * 1.04;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const rawY = it.y0 + (reducedNow ? 0 : t * it.speed);
      const wrapped = ((rawY % SPAN) + SPAN) % SPAN;
      const y = TOP - wrapped;
      const sway = reducedNow ? 0 : Math.sin(t * it.swaySpeed + it.phase) * it.swayAmp;
      const x = it.x * spread + sway;
      dummy.position.set(x, y, it.z);
      if (reducedNow) {
        dummy.rotation.set(it.phase, it.phase * 1.3, it.phase * 0.7);
      } else {
        dummy.rotation.set(t * it.sx + it.phase, t * it.sy + it.phase * 1.7, t * it.sz + it.phase * 0.5);
      }
      const fl = reducedNow ? 0.85 : 0.22 + it.flutterAmp * Math.abs(Math.sin(t * it.flutter + it.phase));
      dummy.scale.set(fl, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, count]}
      frustumCulled={false}
      visible={false}
    >
      <meshStandardMaterial
        roughness={0.3}
        metalness={0.45}
        side={THREE.DoubleSide}
        transparent
        opacity={0}
        envMapIntensity={1.1}
        emissive="#1c1408"
        emissiveIntensity={0.4}
      />
    </instancedMesh>
  );
}
