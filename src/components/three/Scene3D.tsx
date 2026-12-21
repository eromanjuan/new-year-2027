import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { useExperience } from '../../lib/store';
import { SceneContent } from './SceneContent';

/**
 * Transparent React Three Fiber canvas layered above the fireworks, so every
 * 3D ornament and the golden “2027” float *in front of* the bursts.
 */
export function Scene3D() {
  const tier = useExperience((s) => s.tier);
  const reduced = useExperience((s) => s.reducedMotion);
  const high = tier === 'high';

  return (
    <div className="scene-layer" aria-hidden="true">
      <Canvas
        dpr={high ? [1, 1.75] : [0.8, 1.25]}
        gl={{
          antialias: high,
          alpha: true,
          powerPreference: 'high-performance',
          stencil: false,
        }}
        camera={{ fov: 35, position: [0, 0, 9], near: 0.1, far: 80 }}
        style={{ pointerEvents: 'auto', touchAction: 'pan-y' }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0);
          gl.toneMappingExposure = 1.08;
          gl.domElement.addEventListener(
            'webglcontextlost',
            (event) => {
              event.preventDefault();
              useExperience.getState().failWebGL();
            },
            { once: true },
          );
        }}
      >
        <Suspense fallback={null}>
          <SceneContent reduced={reduced} tier={tier} />
        </Suspense>
      </Canvas>
    </div>
  );
}
