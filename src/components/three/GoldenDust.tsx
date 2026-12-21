import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const vert = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aRange;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vGlow;
  void main() {
    vec3 p = position;
    p.y = mod(p.y + uTime * aSpeed + aRange, 2.0 * aRange) - aRange;
    p.x += sin(uTime * 0.33 + aPhase) * 0.4;
    p.z += cos(uTime * 0.27 + aPhase) * 0.3;
    vGlow = 0.65 + 0.35 * sin(uTime * 1.6 + aPhase * 2.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uPixelRatio * (5.2 / -mv.z) * (0.8 + 0.25 * vGlow);
    gl_Position = projectionMatrix * mv;
  }
`;

const frag = /* glsl */ `
  precision mediump float;
  varying float vGlow;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float a = smoothstep(0.5, 0.0, d);
    a = a * a;
    vec3 col = mix(vec3(1.0, 0.72, 0.28), vec3(1.0, 0.93, 0.76), smoothstep(0.35, 0.0, d));
    gl_FragColor = vec4(col, a * vGlow * 0.55);
  }
`;

/** Warm out-of-focus golden motes drifting slowly upward through the scene. */
export function GoldenDust({ count = 80 }: { count?: number }) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const speed = new Float32Array(count);
    const range = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = 3.2 + Math.random() * 1.8;
      pos[i * 3] = (Math.random() - 0.5) * 14;
      pos[i * 3 + 1] = (Math.random() - 0.5) * r * 2;
      pos[i * 3 + 2] = -5.5 + Math.random() * 6.5;
      size[i] = 2.0 + Math.random() * 3.4;
      phase[i] = Math.random() * Math.PI * 2;
      speed[i] = 0.07 + Math.random() * 0.16;
      range[i] = r;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    geo.setAttribute('aRange', new THREE.BufferAttribute(range, 1));
    return geo;
  }, [count]);

  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uPixelRatio: { value: 1.5 } }), []);

  useFrame((state, dt) => {
    uniforms.uTime.value += Math.min(dt, 0.05);
    uniforms.uPixelRatio.value = state.gl.getPixelRatio();
  });

  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        vertexShader={vert}
        fragmentShader={frag}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
