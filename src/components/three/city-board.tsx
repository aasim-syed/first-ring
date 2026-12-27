"use client";

// Low-poly wireframe city. A scanning ring sweeps until the caller gives a
// location, then a pin drops onto their building with a pulse.

import { Canvas, useFrame } from "@react-three/fiber";
import { Edges, OrbitControls } from "@react-three/drei";
import { useMemo, useRef } from "react";
import * as THREE from "three";

const N = 8; // 8x8 grid = 64 buildings
const GAP = 1.15;

function heights(seed = 7) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: N * N }, () => 0.3 + Math.pow(rnd(), 2.2) * 2.6);
}

function pos(i: number): [number, number] {
  return [((i % N) - (N - 1) / 2) * GAP, (Math.floor(i / N) - (N - 1) / 2) * GAP];
}

function Buildings({ target, found }: { target: number; found: boolean }) {
  const hs = useMemo(() => heights(), []);
  return (
    <group>
      {hs.map((h, i) => {
        const [x, z] = pos(i);
        const isTarget = found && i === target;
        return (
          <mesh key={i} position={[x, h / 2, z]}>
            <boxGeometry args={[0.72, h, 0.72]} />
            <meshBasicMaterial color={isTarget ? "#33211d" : "#141d1d"} transparent opacity={0.9} />
            <Edges color={isTarget ? "#d8917f" : "#7fa3a6"} threshold={15} />
          </mesh>
        );
      })}
    </group>
  );
}

function Scanner({ active }: { active: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const p = (clock.getElapsedTime() * 0.15) % 1;
    ref.current.scale.setScalar(0.2 + p * 7);
    (ref.current.material as THREE.MeshBasicMaterial).opacity = active ? (1 - p) * 0.5 : 0;
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
      <ringGeometry args={[0.95, 1, 128]} />
      <meshBasicMaterial color="#d3c398" transparent side={THREE.DoubleSide} />
    </mesh>
  );
}

function Pin({ target, found }: { target: number; found: boolean }) {
  const g = useRef<THREE.Group>(null);
  const pulse = useRef<THREE.Mesh>(null);
  const y = useRef(8);
  const hs = useMemo(() => heights(), []);
  const [x, z] = pos(target);
  const top = hs[target] + 0.9;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const goal = found ? top : 8;
    y.current += (goal - y.current) * 0.08;
    if (g.current) {
      g.current.position.set(x, y.current + (found ? Math.sin(t * 0.6) * 0.08 : 0), z);
      g.current.visible = y.current < 7.5;
      g.current.rotation.y = t * 0.25;
    }
    if (pulse.current) {
      const p = (t * 0.25) % 1;
      pulse.current.scale.setScalar(0.3 + p * 1.6);
      (pulse.current.material as THREE.MeshBasicMaterial).opacity = found ? (1 - p) * 0.8 : 0;
    }
  });

  return (
    <>
      <group ref={g}>
        <mesh position={[0, 0.35, 0]}>
          <sphereGeometry args={[0.22, 24, 24]} />
          <meshBasicMaterial color="#d8917f" />
        </mesh>
        <mesh position={[0, 0, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.16, 0.5, 24]} />
          <meshBasicMaterial color="#d8917f" />
        </mesh>
      </group>
      <mesh ref={pulse} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.03, z]}>
        <ringGeometry args={[0.85, 1, 64]} />
        <meshBasicMaterial color="#d8917f" transparent side={THREE.DoubleSide} />
      </mesh>
    </>
  );
}

export default function CityBoard({ target, found, className }: { target: number; found: boolean; className?: string }) {
  return (
    <div className={className}>
      <Canvas camera={{ position: [9.5, 9, 9.5], fov: 38 }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
        <gridHelper args={[12, 24, "#2a3a39", "#1c2827"]} />
        <Buildings target={target} found={found} />
        <Scanner active={!found} />
        <Pin target={target} found={found} />
        <OrbitControls enablePan={false} enableZoom={false} autoRotate autoRotateSpeed={found ? 0.2 : 0.5} maxPolarAngle={1.2} minPolarAngle={0.6} />
      </Canvas>
    </div>
  );
}
