import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import fontUrl from '../../assets/fonts/cinzel-3d.json?url';
import { audio } from '../../lib/audio';
import { getFireworksEngine } from '../../lib/fireworks/instance';
import { COLOR_HEX, makeHaloSprite } from '../../lib/fireworks/palette';
import { layout, mark3DHit, pointer } from '../../lib/interaction';
import { useExperience } from '../../lib/store';

/** Visible world height at z = 0 for the fixed camera (fov 35, z = 9). */
const VIS_H = 2 * Math.tan((35 * Math.PI) / 360) * 9;

const easeOutBack = (x: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

/**
 * The centrepiece: extruded, mirror-gold “2027” built from Cinzel Black.
 *
 *  · hidden until revealStage ≥ 2 (driven by the fireworks timeline)
 *  · bursts in with an overshooting zoom + twist, then floats and follows the pointer
 *  · click → playful spin, golden chime and a mini firework at the cursor
 *  · tracks the DOM `.year-anchor` slot so it stays perfectly aligned at every
 *    viewport size and scrolls with the page
 */
export function HeroYear3D({ reduced }: { reduced: boolean }) {
  const stage = useExperience((s) => s.revealStage);
  const phase = useExperience((s) => s.phase);
  const size = useThree((s) => s.size);
  const font = useLoader(FontLoader, fontUrl);

  const groupRef = useRef<THREE.Group>(null);
  const innerRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Sprite>(null);
  const frontMat = useRef<THREE.MeshPhysicalMaterial>(null);
  const sideMat = useRef<THREE.MeshPhysicalMaterial>(null);
  const rimMat = useRef<THREE.MeshBasicMaterial>(null);

  const stageRef = useRef(stage);
  stageRef.current = stage;

  const anim = useRef({
    t: 0,
    p: 0,
    vis: 0,
    hover: 0,
    hovered: false,
    spin: 0,
    spinVel: 0,
  });

  // Geometry + halo texture are built once the typeface JSON arrives.
  const { geo, aspect, width } = useMemo(() => {
    const g = new TextGeometry('2027', {
      font,
      size: 1,
      depth: 0.3,
      curveSegments: 10,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.026,
      bevelSegments: 4,
    });
    g.center();
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    const w = bb.max.x - bb.min.x;
    const h = bb.max.y - bb.min.y;
    g.computeBoundingSphere();
    return { geo: g, aspect: w / h, width: w };
  }, [font]);

  const halo = useMemo(() => {
    const tex = new THREE.CanvasTexture(makeHaloSprite(COLOR_HEX.gold, 128));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      geo.dispose();
      halo.dispose();
      if (anim.current.hovered) document.body.style.cursor = '';
    };
  }, [geo, halo]);

  useFrame((_, rawDt) => {
    const g = groupRef.current;
    const inner = innerRef.current;
    if (!g || !inner) return;

    const dt = Math.min(rawDt, 0.05);
    const s = anim.current;
    const visible = phase === 'celebration' && stage >= 2 && layout.heroVisible;

    s.vis += ((visible ? 1 : 0) - s.vis) * (1 - Math.exp(-dt * (visible ? 6.2 : 13)));
    if (visible) s.p = Math.min(1, s.p + dt / 1.45);
    else s.p = 0;

    g.visible = s.vis > 0.012;
    if (!g.visible) return;

    if (visible) s.t += dt;
    const t = s.t;
    const p = s.p;

    // Fit “2027” to the DOM anchor width (and keep it graceful on tall/narrow screens)
    const visW = VIS_H * (size.width / Math.max(1, size.height));
    const worldW = Math.min(visW * layout.yearWidth, VIS_H * 0.4 * aspect);
    const k = worldW / width;
    inner.scale.setScalar(k);

    // Spin impulse + hover (decays even while hidden so it never accumulates)
    s.spinVel *= Math.exp(-dt * 2.0);
    s.spin += s.spinVel * dt;
    s.hover += ((s.hovered && visible ? 1 : 0) - s.hover) * (1 - Math.exp(-dt * 10));

    const eb = easeOutBack(p);
    const introScale = 0.26 + 0.74 * eb;
    const targetY = (0.5 - layout.yearY) * VIS_H;

    const px = reduced ? 0 : pointer.x * 0.34;
    const py = reduced ? 0 : -pointer.y * 0.2;
    const floatY = reduced ? 0 : Math.sin(t * 0.85) * 0.055 + Math.sin(t * 0.47) * 0.025;

    g.position.set(px, targetY + floatY + py + (1 - p) * -0.35, 0);
    g.rotation.set(
      (reduced ? 0 : -0.05 + Math.sin(t * 0.6) * 0.022 + pointer.y * 0.11) + (1 - p) * 0.7,
      (reduced ? 0 : Math.sin(t * 0.45) * 0.075 + pointer.x * 0.22) + s.spin + (1 - p) * -0.55,
      reduced ? 0 : Math.sin(t * 0.35) * 0.014,
    );
    g.scale.setScalar(introScale * (0.88 + 0.12 * s.vis) * (1 + 0.035 * s.hover));

    const op = Math.min(1, s.vis * 1.15);
    if (frontMat.current) frontMat.current.opacity = op;
    if (sideMat.current) sideMat.current.opacity = op;
    if (rimMat.current) rimMat.current.opacity = 0.2 * op * (0.75 + 0.25 * Math.sin(t * 2.4));
    const h = haloRef.current;
    if (h) {
      h.scale.set(worldW * 1.62, worldW * 0.92, 1);
      const hm = h.material as THREE.SpriteMaterial;
      hm.opacity = op * (0.46 + 0.1 * Math.sin(t * 1.9));
    }
  });

  const onPointerOver = useCallback((e: ThreeEvent<PointerEvent>) => {
    if (stageRef.current < 2 || !layout.heroVisible) return;
    e.stopPropagation();
    anim.current.hovered = true;
    document.body.style.cursor = 'pointer';
  }, []);

  const onPointerOut = useCallback((e: ThreeEvent<PointerEvent>) => {
    if (anim.current.hovered) {
      e.stopPropagation();
      anim.current.hovered = false;
      document.body.style.cursor = '';
    }
  }, []);

  const onPointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    if (stageRef.current < 2 || !layout.heroVisible) return;
    e.stopPropagation();
    mark3DHit();
  }, []);

  const onClick = useCallback((e: ThreeEvent<MouseEvent>) => {
    if (stageRef.current < 2 || !layout.heroVisible) return;
    e.stopPropagation();
    mark3DHit();
    anim.current.spinVel += (Math.random() < 0.5 ? -1 : 1) * (2.8 + Math.random() * 1.6);
    audio.playChime(3);
    getFireworksEngine()?.celebrateAt(e.nativeEvent.clientX, e.nativeEvent.clientY, ['gold', 'champagne', 'white'], 0.85);
  }, []);

  return (
    <group ref={groupRef} visible={false}>
      {/* soft golden bloom behind the numerals */}
      <sprite ref={haloRef} position={[0, 0, -0.6]}>
        <spriteMaterial
          map={halo}
          color="#ffd98a"
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </sprite>

      <group ref={innerRef}>
        {/* extruded mirror-gold numerals */}
        <mesh
          geometry={geo}
          onPointerOver={onPointerOver}
          onPointerOut={onPointerOut}
          onPointerDown={onPointerDown}
          onClick={onClick}
        >
          <meshPhysicalMaterial
            ref={frontMat}
            attach="material-0"
            color="#ffb41a"
            metalness={1}
            roughness={0.21}
            clearcoat={0.9}
            clearcoatRoughness={0.08}
            envMapIntensity={1.45}
            emissive="#9c5300"
            emissiveIntensity={0.7}
            transparent
            opacity={0}
          />
          <meshPhysicalMaterial
            ref={sideMat}
            attach="material-1"
            color="#b96c06"
            metalness={1}
            roughness={0.32}
            envMapIntensity={1.3}
            emissive="#5e2c00"
            emissiveIntensity={0.65}
            transparent
            opacity={0}
          />
        </mesh>

        {/* inflated back-side shell → luminous golden rim */}
        <mesh geometry={geo} scale={[1.035, 1.06, 1.12]}>
          <meshBasicMaterial
            ref={rimMat}
            color="#ffa51f"
            side={THREE.BackSide}
            transparent
            opacity={0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
}
