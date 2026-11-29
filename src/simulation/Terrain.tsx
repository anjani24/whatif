import { Line } from '@react-three/drei';
import { memo, useEffect, useMemo } from 'react';
import { Color, Float32BufferAttribute, PlaneGeometry } from 'three';

export const EARTH_LANE = 1.5;
export const MOON_LANE = -1.5;
const LANE_DEPTH = 2.72;
const START = -1.65;
const END_MARGIN = 0.72;

const craters = [
  { x: 0.17, z: -0.76, radius: 0.43 },
  { x: 0.37, z: 0.88, radius: 0.31 },
  { x: 0.44, z: -0.84, radius: 0.49 },
  { x: 0.68, z: -0.90, radius: 0.37 },
  { x: 0.75, z: 0.78, radius: 0.45 },
  { x: 0.93, z: -0.75, radius: 0.46 },
] as const;

const rockColors = ['#717988', '#959a9e', '#50596b', '#a2a8ae'];

function createMoonSurface(width: number) {
  const length = width + END_MARGIN - START;
  const geometry = new PlaneGeometry(length, LANE_DEPTH, 136, 42);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(START + length / 2, 0, 0);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const dust = new Color('#9da5b7');
  const shade = new Color();

  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    // The launch lane stays level. Surface variation sits outside the path.
    const rimArea = Math.min(1, Math.max(0, (Math.abs(z) - 0.28) * 3));
    const noise = Math.sin(x * 12 + z * 17) * Math.cos(z * 31 - x * 3);
    let elevation = noise * 0.024;
    for (const crater of craters) {
      const scale = Math.hypot(x - crater.x * width, z - crater.z) / crater.radius;
      if (scale < 1.25) {
        elevation += 0.078 * Math.exp(-((scale - 0.86) ** 2) * 27)
          - 0.17 * Math.max(0, 1 - scale * scale);
      }
    }
    positions.setY(index, -0.015 + elevation * rimArea);
    const mottling = Math.sin(x * 4 + z * 8) * Math.cos(z * 6 - x * 9);
    shade.copy(dust).multiplyScalar(0.84 + 0.10 * mottling + 0.08 * noise + elevation * 1.1);
    shade.toArray(colors, index * 3);
  }

  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function PlatformSides({ length, center, moon }: { length: number; center: number; moon?: boolean }) {
  return (
    <>
      <mesh position={[center, moon ? -0.29 : -0.17, 0]}>
        <boxGeometry args={[length, moon ? 0.10 : 0.28, LANE_DEPTH]} />
        <meshStandardMaterial color={moon ? '#555e71' : '#55493b'} roughness={1} />
      </mesh>
      {moon && (
        <>
          {[-1, 1].map((edge) => (
            <group key={edge}>
              <mesh position={[center, -0.141, edge * (LANE_DEPTH / 2 - 0.025)]}>
                <boxGeometry args={[length, 0.21, 0.05]} />
                <meshStandardMaterial color="#626c80" roughness={1} />
              </mesh>
              <mesh position={[center + edge * (length / 2 - 0.025), -0.141, 0]}>
                <boxGeometry args={[0.05, 0.21, LANE_DEPTH - 0.1]} />
                <meshStandardMaterial color="#626c80" roughness={1} />
              </mesh>
            </group>
          ))}
        </>
      )}
      <mesh position={[center, -0.36, 0]}>
        <boxGeometry args={[length + 0.08, 0.10, LANE_DEPTH + 0.08]} />
        <meshStandardMaterial color={moon ? '#30384d' : '#303b3a'} roughness={0.84} />
      </mesh>
    </>
  );
}

function Crease({ moon = false }: { moon?: boolean }) {
  const paint = moon ? '#c0c9db' : '#fff3d6';
  return (
    <group>
      <mesh position={[-0.30, 0.009, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.28, 0.91]} />
        <meshStandardMaterial color={moon ? '#686f7d' : '#c69b62'} roughness={1} />
      </mesh>
      <Line points={[[-1.23, 0.021, -0.32], [0.77, 0.021, -0.32], [0.77, 0.021, 0.32],
        [-1.23, 0.021, 0.32], [-1.23, 0.021, -0.32]]} color={paint} lineWidth={1.05} />
      <Line points={[[0, 0.024, -0.43], [0, 0.024, 0.43]]} color={paint} lineWidth={2} />
      <group position={[-0.28, 0, 0]}>
        {[-0.093, 0, 0.093].map((z) => (
          <mesh key={z} position={[0, 0.17, z]}>
            <cylinderGeometry args={[0.022, 0.028, 0.34, 8]} />
            <meshStandardMaterial color={moon ? '#ffc879' : '#ffe6b3'} />
          </mesh>
        ))}
        <mesh position={[0, 0.349, 0]}>
          <boxGeometry args={[0.035, 0.027, 0.232]} />
          <meshStandardMaterial color={moon ? '#ffc879' : '#ffe6b3'} />
        </mesh>
      </group>
    </group>
  );
}

function EarthPitch({ width }: { width: number }) {
  const length = width + END_MARGIN - START;
  return (
    <group position={[0, 0, EARTH_LANE]} name="Earth cricket pitch">
      <PlatformSides length={length} center={START + length / 2} />
      {Array.from({ length: 18 }, (_, i) => (
        <mesh key={i} position={[START + length * (i + 0.5) / 18, -0.035, 0]}>
          <boxGeometry args={[length / 18, 0.065, LANE_DEPTH]} />
          <meshStandardMaterial color={i % 2 ? '#42783f' : '#4d8b49'} roughness={1} />
        </mesh>
      ))}
      <Line points={[[START + 0.17, 0.005, 1.07], [width + 0.52, 0.005, 1.07]]}
        color="#b6c69b" lineWidth={1.05} />
      {[0.16, 0.8, 0.89].map((part, index) => (
        <group key={part} position={[width * part, 0, -1.04]} scale={0.82 + index * 0.12}>
          <mesh position={[0, 0.17, 0]}>
            <cylinderGeometry args={[0.028, 0.045, 0.34, 6]} />
            <meshStandardMaterial color="#72553b" />
          </mesh>
          <mesh position={[0, 0.40, 0]}>
            <icosahedronGeometry args={[0.23, 1]} />
            <meshStandardMaterial color={index === 1 ? '#50734a' : '#31584a'} flatShading />
          </mesh>
        </group>
      ))}
      <Crease />
    </group>
  );
}

function MoonTerrain({ width }: { width: number }) {
  const length = width + END_MARGIN - START;
  const geometry = useMemo(() => createMoonSurface(width), [width]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <group position={[0, 0, MOON_LANE]} name="Rocky Moon terrain">
      <PlatformSides length={length} center={START + length / 2} moon />
      <mesh geometry={geometry}>
        <meshStandardMaterial vertexColors roughness={0.97} flatShading />
      </mesh>
      {Array.from({ length: 30 }, (_, i) => {
        const x = 1.08 + ((i * 37 % 103) / 110) * (width - 0.65);
        const z = (i % 2 ? -1 : 1) * (0.53 + (i * 13 % 47) / 65);
        const size = 0.045 + (i * 17 % 23) / 155;
        return (
          <mesh key={i} position={[x, size * 0.29 - 0.012, z]}
            rotation={[i * 0.73, i * 0.31, i * 0.15]} scale={[1, 0.66, 0.79]}>
            <dodecahedronGeometry args={[size, 0]} />
            <meshStandardMaterial color={rockColors[i % rockColors.length]} roughness={0.93} flatShading />
          </mesh>
        );
      })}
      <Crease moon />
    </group>
  );
}

export const Terrain = memo(function Terrain({ width }: { width: number }) {
  return (
    <>
      <EarthPitch width={width} />
      <MoonTerrain width={width} />
    </>
  );
});
