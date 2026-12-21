import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import fontUrl from '../../../assets/fonts/cinzel-3d.json?url';

/**
 * A single extruded, metallic-gold year digit (from the same Cinzel typeface
 * as the central “2027”), normalised to 1 world unit of height so it can be
 * scaled like any other ornament.
 */
export function GoldDigit({ digit }: { digit: string }) {
  const font = useLoader(FontLoader, fontUrl);

  const geo = useMemo(() => {
    const g = new TextGeometry(digit, {
      font,
      size: 1,
      depth: 0.34,
      curveSegments: 8,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.028,
      bevelSegments: 3,
    });
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    const h = Math.max(0.001, bb.max.y - bb.min.y);
    const s = 1 / h;
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
    g.scale(s, s, s);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }, [font, digit]);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh geometry={geo}>
      <meshPhysicalMaterial
        attach="material-0"
        color="#ffb61c"
        metalness={1}
        roughness={0.21}
        clearcoat={0.8}
        clearcoatRoughness={0.12}
        envMapIntensity={1.55}
        emissive="#8a4700"
        emissiveIntensity={0.6}
      />
      <meshPhysicalMaterial
        attach="material-1"
        color="#b96c06"
        metalness={1}
        roughness={0.32}
        envMapIntensity={1.3}
        emissive="#5e2c00"
        emissiveIntensity={0.6}
      />
    </mesh>
  );
}
