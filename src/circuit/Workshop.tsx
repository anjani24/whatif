import { memo, useEffect, useMemo } from 'react';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture, type Vector3Tuple } from 'three';

const matHeight = 0.045;

function woodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const brush = canvas.getContext('2d');
  if (!brush) return null;
  const gradient = brush.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#ac7b49');
  gradient.addColorStop(0.46, '#c3945e');
  gradient.addColorStop(1, '#aa7749');
  brush.fillStyle = gradient;
  brush.fillRect(0, 0, canvas.width, canvas.height);
  for (let n = 0; n < 360; n += 1) {
    const y = (n * 103.73) % 256;
    const x = (n * 57.7) % 195 - 80;
    const length = 110 + (n * 43.1) % 510;
    brush.strokeStyle = n % 3 ? `rgba(66,38,19,${0.018 + (n % 9) / 140})` : '#f4c88623';
    brush.lineWidth = 0.45 + (n % 4) * 0.36;
    brush.beginPath();
    brush.moveTo(x, y);
    brush.bezierCurveTo(x + length * 0.26, y - 5 * Math.sin(n), x + length * 0.71, y + 4, x + length, y + 1);
    brush.stroke();
  }
  for (const y of [59, 132, 195]) {
    brush.fillStyle = '#442b2035';
    brush.fillRect(0, y, 512, 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function Block({ at, size, color, map, cast = true }: {
  at: Vector3Tuple;
  size: Vector3Tuple;
  color: string;
  map?: Texture | null;
  cast?: boolean;
}) {
  return (
    <mesh position={at} castShadow={cast} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} map={map} roughness={0.73} />
    </mesh>
  );
}

function CuttingMat() {
  const lines = useMemo(() => {
    const vertices: number[] = [];
    for (let i = -16; i <= 16; i += 1) {
      vertices.push(i * 0.205, matHeight, -1.64, i * 0.205, matHeight, 1.64);
    }
    for (let i = -8; i <= 8; i += 1) {
      vertices.push(-3.28, matHeight, i * 0.205, 3.28, matHeight, i * 0.205);
    }
    return new Float32Array(vertices);
  }, []);

  return (
    <>
      <Block at={[0, 0.02, 0]} size={[6.82, 0.04, 3.54]} color="#263c49" cast={false} />
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[lines, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#83a0a5" transparent opacity={0.24} depthWrite={false} />
      </lineSegments>
    </>
  );
}

function WindowWall() {
  return (
    <group position={[-3.18, 2.1, -5.67]}>
      <Block at={[0, 0, 0]} size={[4.4, 2.6, 0.12]} color="#464138" />
      <mesh position={[0, 0, 0.075]}>
        <planeGeometry args={[4.21, 2.44]} />
        <meshBasicMaterial color="#b6d4d5" />
      </mesh>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <mesh key={i} position={[-1.81 + i * 0.6, -0.50 + Math.sin(i * 2.1) * 0.29, 0.082 + i * 0.004]}>
          <circleGeometry args={[0.43 + (i % 3) * 0.07, 15]} />
          <meshBasicMaterial color={i % 2 ? '#6e9a85' : '#8ba991'} />
        </mesh>
      ))}
      {[-2.13, -0.7, 0.7, 2.13].map((x) =>
        <Block key={x} at={[x, 0, 0.14]} size={[0.082, 2.51, 0.12]} color="#524937" />)}
      {[-1.24, 0.30, 1.24].map((y) =>
        <Block key={y} at={[0, y, 0.14]} size={[4.39, 0.081, 0.12]} color="#524937" />)}
      <Block at={[0, -1.28, 0.21]} size={[4.55, 0.11, 0.37]} color="#796347" />
    </group>
  );
}

function BackShelves({ wood }: { wood: Texture | null }) {
  return (
    <group position={[3.07, 0, -5.15]}>
      {[-1.73, 1.73].map((x) =>
        <Block key={x} at={[x, 0.88, 0]} size={[0.10, 4.2, 0.64]} color="#2b3a3d" />)}
      {[0.08, 0.92, 1.77, 2.62].map((y, row) => (
        <group key={y}>
          <Block at={[0, y, 0]} size={[3.51, 0.11, 0.7]} color="#b49a7e" map={wood} />
          {row < 2 && [-1.18, -0.36, 0.48, 1.18].map((x, column) => {
            const color = ['#4d6864', '#7d806c', '#4b606a', '#786757'][(column + row) % 4];
            const height = 0.29 + ((column * 7 + row * 3) % 6) * 0.044;
            return <Block key={x} at={[x, y + 0.063 + height / 2, -0.04]}
              size={[column === 2 ? 0.62 : 0.55, height, 0.58]} color={color} />;
          })}
        </group>
      ))}
    </group>
  );
}

function BenchLamp() {
  return (
    <group position={[3.55, 0, -1.64]}>
      <mesh position={[0, 0.055, 0]} castShadow>
        <cylinderGeometry args={[0.32, 0.35, 0.11, 32]} />
        <meshStandardMaterial color="#3a4342" metalness={0.22} />
      </mesh>
      <Block at={[0, 0.91, 0]} size={[0.085, 1.73, 0.085]} color="#5e6156" />
      <Block at={[-0.31, 1.77, 0]} size={[0.7, 0.065, 0.065]} color="#5e6156" />
      <mesh position={[-0.67, 1.67, 0]} castShadow>
        <cylinderGeometry args={[0.13, 0.33, 0.22, 32]} />
        <meshStandardMaterial color="#414f4b" roughness={0.45} />
      </mesh>
      <mesh position={[-0.67, 1.555, 0]}>
        <sphereGeometry args={[0.21, 24, 12]} />
        <meshStandardMaterial color="#ffdd9d" emissive="#ffbe68" emissiveIntensity={1.0} />
      </mesh>
      <pointLight position={[-0.67, 1.36, 0]} intensity={8} distance={5.5} decay={2} color="#ffc985" />
    </group>
  );
}

export const Workshop = memo(function Workshop() {
  const wood = useMemo(woodTexture, []);
  useEffect(() => () => wood?.dispose(), [wood]);
  return (
    <>
      <color attach="background" args={['#364448']} />
      <fog attach="fog" args={['#566564', 21, 36]} />
      <hemisphereLight args={['#e6f0fa', '#6f5a46', 1.65]} />
      <directionalLight position={[-4.3, 6.8, 1.6]} color="#ffe0a8" intensity={2.25}
        castShadow shadow-mapSize={[1024, 1024]} shadow-normalBias={0.032}
        shadow-camera-left={-6.8} shadow-camera-right={6.8}
        shadow-camera-top={6.4} shadow-camera-bottom={-6.4} shadow-radius={2} />
      <directionalLight position={[5, 3, 6]} color="#b7d7ed" intensity={0.76} />

      <Block at={[0, -2.05, -2]} size={[17, 0.2, 18]} color="#746855" cast={false} />
      <Block at={[0, 1.5, -5.94]} size={[15, 7, 0.3]} color="#758583" cast={false} />
      <Block at={[-7.05, 1.5, -1.8]} size={[0.24, 7, 8.2]} color="#637371" cast={false} />
      <Block at={[7.05, 1.5, -1.8]} size={[0.24, 7, 8.2]} color="#637371" cast={false} />
      <Block at={[0, -1.65, -5.70]} size={[13.9, 0.28, 0.13]} color="#3d4d49" cast={false} />
      <WindowWall />
      <BackShelves wood={wood} />
      <Block at={[-2.65, -0.81, -4.72]} size={[5.05, 0.12, 1.19]} color="#b9a087" map={wood} />
      <Block at={[-2.65, -1.43, -4.85]} size={[4.86, 1.12, 0.91]} color="#53675b" />
      {[-4.18, -2.65, -1.12].map((x) =>
        <Block key={x} at={[x, -1.10, -4.36]} size={[0.48, 0.038, 0.08]} color="#a5997d" />)}
      <Block at={[-0.16, 1.15, -5.65]} size={[1.65, 1.65, 0.18]} color="#9c8b71" />
      {[-0.68, -0.36, 0.04, 0.45].map((x, index) =>
        <group key={x} position={[x, 1.28 - (index % 2) * 0.18, -5.48]} rotation={[0, 0, index % 2 ? 0.19 : -0.11]}>
          <Block at={[0, -0.22, 0]} size={[0.09, 0.38, 0.08]} color={index % 2 ? '#394a47' : '#797357'} />
          <Block at={[0, 0.02, 0]} size={[0.047, 0.29, 0.046]} color="#bbbbad" />
        </group>)}

      <Block at={[0, -0.137, 0]} size={[9.5, 0.27, 4.83]} color="#fff2e3" map={wood} />
      <Block at={[0, -0.35, 2.23]} size={[9.25, 0.17, 0.24]} color="#745333" />
      {[-3.96, 3.96].map((x) => [-1.85, 1.85].map((z) =>
        <Block key={`${x},${z}`} at={[x, -1.10, z]} size={[0.23, 1.71, 0.23]} color="#60482f" />))}
      <CuttingMat />
      <BenchLamp />
    </>
  );
});
