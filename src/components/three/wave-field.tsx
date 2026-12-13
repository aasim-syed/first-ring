"use client";

// A 3Blue1Brown-style "Fourier ribbon": a stack of glowing sine curves whose
// amplitude follows the caller's panic. Used as the landing hero and on the
// dispatch board.

import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

const MANIM = ["#58c4dd", "#5cd0b3", "#83c167", "#f4d345", "#f0ac5f", "#fc6255"];

function Ribbon({ intensity, lines = 28 }: { intensity: number; lines?: number }) {
  const group = useRef<THREE.Group>(null);
  const target = useRef(intensity);
  useEffect(() => {
    target.current = intensity;
  }, [intensity]);
  const amp = useRef(intensity);
  const POINTS = 220;

  const geos = useMemo(
    () =>
      Array.from({ length: lines }, () => {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(POINTS * 3), 3));
        return g;
      }),
    [lines],
  );

  const mats = useMemo(
    () =>
      Array.from({ length: lines }, (_, i) => {
        const t = i / (lines - 1);
        return new THREE.LineBasicMaterial({
          color: new THREE.Color(MANIM[0]),
          transparent: true,
          opacity: 0.15 + 0.75 * Math.sin(Math.PI * t),
        });
      }),
    [lines],
  );

  const objs = useMemo(() => geos.map((g, i) => new THREE.Line(g, mats[i])), [geos, mats]);

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();
    amp.current += (target.current - amp.current) * 0.04;
    const a = amp.current;
    const calm = new THREE.Color(MANIM[0]);
    const hot = new THREE.Color(MANIM[5]);
    const col = calm.clone().lerp(hot, Math.min(1, a));

    geos.forEach((g, li) => {
      const pos = g.attributes.position as THREE.BufferAttribute;
      const z = (li / (lines - 1) - 0.5) * 3.2;
      const phase = li * 0.22;
      for (let i = 0; i < POINTS; i++) {
        const x = (i / (POINTS - 1) - 0.5) * 9;
        const envelope = Math.exp(-(x * x) / (6 + 6 * (1 - a)));
        // Sum of harmonics, like a Fourier series; higher panic adds jagged high harmonics.
        const y =
          envelope *
          (0.35 * Math.sin(x * 1.3 + time * 1.4 + phase) +
            0.25 * a * Math.sin(x * 3.1 - time * 2.6 + phase * 2) +
            0.18 * a * a * Math.sin(x * 7.3 + time * 5.2 + phase * 3) +
            0.06 * Math.sin(x * 0.6 - time * 0.5)) *
          (0.6 + 1.6 * a);
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
      mats[li].color.copy(col);
    });

    if (group.current) {
      group.current.rotation.y = Math.sin(time * 0.15) * 0.25;
    }
  });

  return (
    <group ref={group} rotation={[0.42, 0, 0]}>
      {objs.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
    </group>
  );
}

function Rings({ intensity }: { intensity: number }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    refs.current.forEach((m, i) => {
      if (!m) return;
      const p = ((t * (0.35 + intensity * 0.5) + i / 4) % 1);
      m.scale.setScalar(0.4 + p * 4.5);
      (m.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.35;
    });
  });
  return (
    <group position={[0, 0, -1.8]}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} ref={(el) => { refs.current[i] = el; }}>
          <ringGeometry args={[0.98, 1, 96]} />
          <meshBasicMaterial color="#f4d345" transparent opacity={0.3} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

export default function WaveField({
  intensity = 0.4,
  className,
  rings = true,
}: {
  intensity?: number; // 0..1
  className?: string;
  rings?: boolean;
}) {
  return (
    <div className={className}>
      <Canvas camera={{ position: [0, 0.6, 6.2], fov: 45 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
        {rings && <Rings intensity={intensity} />}
        <Ribbon intensity={intensity} />
      </Canvas>
    </div>
  );
}
