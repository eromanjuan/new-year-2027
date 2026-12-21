import { Suspense } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import type { DeviceTier } from '../../lib/device';
import { Confetti } from './Confetti';
import { FloatingObjects } from './FloatingObjects';
import { GoldenDust } from './GoldenDust';
import { HeroYear3D } from './HeroYear3D';
import { Starfield } from './Starfield';

/**
 * Studio environment built entirely from procedural Lightformers — no HDR
 * downloads. Warm gold key + cool blue/purple rims give the metals their
 * liquid, reflective sheen.
 */
function SceneLights({ tier }: { tier: DeviceTier }) {
  return (
    <>
      <ambientLight intensity={0.35} color="#ffe9c4" />
      <hemisphereLight args={['#ffdca0', '#1a1748', 0.5]} />
      <directionalLight position={[5, 7, 8]} intensity={1.5} color="#fff1d6" />
      <directionalLight position={[-7, -2, 4]} intensity={0.6} color="#7a8cff" />
      <Environment resolution={tier === 'high' ? 256 : 128} frames={1}>
        <color attach="background" args={['#060614']} />
        {/* broad warm key from above */}
        <Lightformer form="rect" intensity={5} color="#ffe9bd" position={[0, 6, 3]} rotation-x={-Math.PI / 2.6} scale={[12, 4, 1]} />
        {/* golden side strip */}
        <Lightformer form="rect" intensity={8} color="#ffb23e" position={[-7, 1, 2]} rotation-y={Math.PI / 2} scale={[5, 9, 1]} />
        {/* deep blue rim from the right */}
        <Lightformer form="rect" intensity={4.5} color="#5f8bff" position={[7, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[5, 9, 1]} />
        {/* royal purple glow below */}
        <Lightformer form="rect" intensity={3.5} color="#a55cff" position={[1, -6, 2]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
        {/* crisp white ring highlight for specular sparkle */}
        <Lightformer form="ring" intensity={6} color="#fff7e4" position={[2.5, 2.5, 7]} scale={2.4} />
        <Lightformer form="circle" intensity={3} color="#ff7fb0" position={[-3.5, -2.5, 5]} scale={2.2} />
        {/* warm front fill so the faces read clearly without washing out the gold */}
        <Lightformer form="rect" intensity={0.85} color="#ffbf55" position={[0, 0, 9]} scale={[9, 6, 1]} />
        {/* thin bright bar ahead of the type for a liquid-metal highlight band */}
        <Lightformer form="rect" intensity={3.2} color="#ffe7b0" position={[0, 2.4, 8.5]} scale={[10, 0.32, 1]} />
      </Environment>
    </>
  );
}

export function SceneContent({ reduced, tier }: { reduced: boolean; tier: DeviceTier }) {
  const high = tier === 'high';
  return (
    <>
      <SceneLights tier={tier} />
      <Starfield count={high ? 950 : 430} />
      <GoldenDust count={high ? 80 : 42} />
      <Suspense fallback={null}>
        <HeroYear3D reduced={reduced} />
        <FloatingObjects tier={tier} reduced={reduced} />
      </Suspense>
      <Confetti count={high ? 115 : 48} />
    </>
  );
}
