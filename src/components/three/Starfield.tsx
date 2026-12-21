import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { pointer } from '../../lib/interaction';

const vert = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float tw = 0.55 + 0.45 * sin(uTime * aSpeed + aPhase);
    vTwinkle = tw;
    gl_PointSize = aSize * uPixelRatio * (9.0 / -mv.z) * (0.8 + 0.35 * tw);
    gl_Position = projectionMatrix * mv;
  }
`;

const frag = /* glsl */ `
  precision mediump float;
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = smoothstep(0.22, 0.0, d);
    float halo = smoothstep(0.5, 0.0, d) * 0.32;
    float a = (core + halo) * vTwinkle;
    gl_FragColor = vec4(vColor * (0.72 + core * 0.5), a);
  }
`;

/** Twinkling 3D star dome behind everything else, with gentle pointer parallax. */
export function Starfield({ count = 900 }: { count?: number }) {
  const group = useRef<THREE.Group>(null);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const speed = new Float32Array(count);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#dfe9ff'),
      new THREE.Color('#fff1cf'),
      new THREE.Color('#c9d6ff'),
    ];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 17;
      pos[i * 3 + 2] = -3 - Math.random() * 9.5;
      const c = palette[Math.random() < 0.5 ? 0 : Math.floor(Math.random() * palette.length)];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      size[i] = 0.85 + Math.pow(Math.random(), 2.2) * 2.1;
      phase[i] = Math.random() * Math.PI * 2;
      speed[i] = 0.5 + Math.random() * 2.1;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    return geo;
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 1.75) },
    }),
    [],
  );

  useFrame((state, dt) => {
    uniforms.uTime.value += Math.min(dt, 0.05);
    uniforms.uPixelRatio.value = state.gl.getPixelRatio();
    const g = group.current;
    if (!g) return;
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 3);
    g.rotation.y += (pointer.x * 0.045 - g.rotation.y) * k;
    g.rotation.x += (-pointer.y * 0.03 - g.rotation.x) * k;
  });

  return (
    <group ref={group}>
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
    </group>
  );
}
