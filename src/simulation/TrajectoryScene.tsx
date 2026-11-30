import { Html, Line } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { createXRStore, XR, XROrigin } from '@react-three/xr';
import { Component, memo, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BackSide, Box3, OrthographicCamera, Vector3, type Camera, type Object3D, type Vector3Tuple } from 'three';
import { BALL_PRESETS, type BallId, type WorldResult } from './experiment';
import { EARTH_LANE, MOON_LANE, Terrain } from './Terrain';

type View = 'terrain' | 'side';
const xrStore = createXRStore({ emulate: false, offerSession: false, controller: false, hand: false });
const getSession = () => xrStore.getState().session ?? null;

function positionLandingLabel(marker: Object3D, camera: Camera, size: { width: number; height: number }) {
  const point = new Vector3().setFromMatrixPosition(marker.matrixWorld).project(camera);
  const x = (point.x + 1) * size.width / 2;
  const margin = Math.min(65, size.width / 2);
  return [Math.max(margin, Math.min(size.width - margin, x)), (1 - point.y) * size.height / 2];
}

function FitCamera({ width, metersPerUnit, worlds, view }: {
  width: number;
  metersPerUnit: number;
  worlds: WorldResult[];
  view: View;
}) {
  const { camera, size, invalidate } = useThree();

  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera) || !size.width || !size.height) return;
    const center = width / 2;
    const side = view === 'side';
    camera.position.set(center + (side ? 0 : 3.1), side ? 0 : 11.6, 17);
    camera.lookAt(center, 0, 0);
    camera.updateMatrixWorld(true);

    const bounds = new Box3();
    const include = (x: number, y: number, z: number) => {
      bounds.expandByPoint(new Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse));
    };
    for (const x of [-1.72, width + 0.8]) {
      for (const y of [-0.95, 0.42]) {
        for (const z of [-2.9, 2.9]) include(x, y, z);
      }
    }
    for (const { flight, dashed } of worlds) {
      const lane = dashed ? MOON_LANE : EARTH_LANE;
      for (let step = 0; step <= 20; step += 1) {
        const { x, y } = flight.positionAt(flight.flightTime * step / 20);
        include(x / metersPerUnit, y / metersPerUnit + 0.28, lane);
      }
    }

    const offset = bounds.getCenter(new Vector3());
    const span = bounds.getSize(new Vector3());
    camera.translateX(offset.x);
    camera.translateY(offset.y);
    camera.zoom = Math.min(
      Math.max(1, size.width - (size.width < 420 ? 45 : 64)) / span.x,
      Math.max(1, size.height - 108) / span.y,
    );
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    invalidate();
  }, [camera, invalidate, metersPerUnit, size.height, size.width, view, width, worlds]);

  return null;
}

function Ball({ ball, radius }: { ball: BallId; radius: number }) {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[radius, 32, 24]} />
        <meshStandardMaterial color={BALL_PRESETS[ball].color} roughness={0.57} />
      </mesh>
      {ball === 'football' ? (
        <mesh position={[0, 0, radius * 0.97]}>
          <circleGeometry args={[radius * 0.48, 5]} />
          <meshStandardMaterial color="#192238" />
        </mesh>
      ) : (
        <mesh rotation={[0.95, 0.35, 0]}>
          <torusGeometry args={[radius * 0.985, radius * 0.035, 6, 48]} />
          <meshStandardMaterial color={ball === 'tennis' ? '#ffffff' : '#ffc9b1'} />
        </mesh>
      )}
    </group>
  );
}

const Arc = memo(function Arc({
  world, metersPerUnit, together, view, immersive,
}: {
  world: WorldResult;
  metersPerUnit: number;
  together: boolean;
  view: View;
  immersive: boolean;
}) {
  const { flight, color, dashed, name } = world;
  const lane = dashed ? MOON_LANE : EARTH_LANE;
  const points = useMemo(() => Array.from({ length: 81 }, (_, index): Vector3Tuple => {
    const point = flight.positionAt(flight.flightTime * index / 80);
    return [point.x / metersPerUnit, point.y / metersPerUnit + 0.037, lane];
  }), [flight, lane, metersPerUnit]);
  const landing = flight.range / metersPerUnit;
  return (
    <>
      {flight.flightTime > 0 && (
        <Line points={points} color={color} lineWidth={2.6} dashed={dashed}
          dashSize={0.16} gapSize={0.09} />
      )}
      <mesh position={[landing, 0.039, lane]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[dashed ? 0.12 : 0.075, dashed ? 0.15 : 0.105, 32]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {!immersive && (
        <Html position={[landing, 0, lane]} calculatePosition={positionLandingLabel}
          zIndexRange={[4, 1]} style={{ pointerEvents: 'none' }}>
          <span className="landing-label" style={{
            color,
            transform: `translate(-50%, ${view === 'side' && together && dashed ? 48 : 16}px)`,
          }}>{name} · {flight.range.toFixed(2)} m</span>
        </Html>
      )}
    </>
  );
});

function FlightBall({ world, metersPerUnit, time, ball }: {
  world: WorldResult;
  metersPerUnit: number;
  time: number;
  ball: BallId;
}) {
  const position = world.flight.positionAt(time);
  const radius = ball === 'football' ? 0.13 : 0.095;

  return (
    <group position={[position.x / metersPerUnit, position.y / metersPerUnit + radius,
      world.dashed ? MOON_LANE : EARTH_LANE]}>
      <mesh>
        <sphereGeometry args={[radius * 1.13, 20, 16]} />
        <meshBasicMaterial color={world.color} side={BackSide} />
      </mesh>
      <Ball ball={ball} radius={radius} />
    </group>
  );
}

const DistanceScale = memo(function DistanceScale({ width, metersPerUnit }: { width: number; metersPerUnit: number }) {
  const span = width * metersPerUnit;
  const magnitude = 10 ** Math.floor(Math.log10(span / 5));
  const step = [1, 2, 5, 10].map((factor) => factor * magnitude)
    .find((candidate) => span / candidate <= 7) ?? magnitude;
  const ticks = Array.from({ length: Math.floor(span / step) + 1 }, (_, index) => index * step);

  return (
    <group position={[0, -0.95, 2.91]}>
      <Line points={[[0, 0, 0], [width, 0, 0]]} color="#68809d" />
      {ticks.map((meters, index) => {
        const x = meters / metersPerUnit;
        return (
          <group key={index} position={[x, 0, 0]}>
            <Line points={[[0, 0.06, 0], [0, -0.06, 0]]} color="#93aac7" />
            <Html position={[0, -0.10, 0]} zIndexRange={[4, 1]} style={{ pointerEvents: 'none' }}>
              <span className={index % 2 ? 'grid-label minor-tick' : 'grid-label'}>
                {Math.round(meters)} m
              </span>
            </Html>
          </group>
        );
      })}
    </group>
  );
});

function SceneFallback() {
  return <p className="scene-fallback">3D is unavailable on this device. You can still run the experiment and compare the measurements below.</p>;
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <SceneFallback /> : this.props.children;
  }
}

export function TrajectoryScene({ worlds, ball, time, onVRSession, onReplay, view, onView }: {
  worlds: WorldResult[];
  ball: BallId;
  time: number;
  onVRSession: (session: XRSession | null) => void;
  onReplay: () => void;
  view: View;
  onView: (view: View) => void;
}) {
  const [rendererReady, setRendererReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [vrSupported, setVRSupported] = useState(false);
  const [vrPending, setVRPending] = useState(false);
  const [vrError, setVRError] = useState('');
  const session = useSyncExternalStore(xrStore.subscribe, getSession, () => null);
  const maxRange = Math.max(...worlds.map(({ flight }) => flight.range));
  const peak = Math.max(...worlds.map(({ flight }) => flight.peakHeight));
  // One conversion for both axes and both worlds preserves the comparison.
  const metersPerUnit = Math.max(maxRange, peak, 5) / 9;
  const width = Math.max(maxRange / metersPerUnit, 4);
  const together = Math.abs(worlds[0].flight.range - worlds[1].flight.range) / metersPerUnit < 4.5;

  useEffect(() => {
    const xr = navigator.xr;
    if (!xr) return;
    let cancelled = false;
    const checkSupport = () => {
      void xr.isSessionSupported('immersive-vr')
        .then((supported) => { if (!cancelled) setVRSupported(supported); })
        .catch(() => { if (!cancelled) setVRSupported(false); });
    };
    checkSupport();
    xr.addEventListener('devicechange', checkSupport);
    return () => {
      cancelled = true;
      xr.removeEventListener('devicechange', checkSupport);
    };
  }, []);

  useEffect(() => {
    onVRSession(session);
    if (!session) return;
    session.addEventListener('select', onReplay);
    return () => session.removeEventListener('select', onReplay);
  }, [onReplay, onVRSession, session]);

  async function toggleVR() {
    setVRPending(true);
    setVRError('');
    try {
      if (session) {
        await session.end();
      } else {
        const started = await xrStore.enterVR();
        if (!started) throw new Error('VR session did not start');
        onReplay();
      }
    } catch {
      setVRError(session ? 'Could not exit VR. Use your headset’s exit control.'
        : 'Could not start VR. Check your headset connection and try again.');
    } finally {
      setVRPending(false);
    }
  }

  return (
    <>
      <div className="view-toolbar">
        <div className="view-options" role="group" aria-label="Camera view">
          <button type="button" aria-pressed={view === 'terrain'}
            onClick={() => onView('terrain')}>Terrain view</button>
          <button type="button" aria-pressed={view === 'side'}
            onClick={() => onView('side')}>Side view</button>
        </div>
        <div className="vr-option">
          <span id="vr-hint">
            {vrSupported ? 'Trigger to replay in VR' : 'WebXR headset required'}
          </span>
          <button type="button" disabled={vrPending || !rendererReady || contextLost || (!vrSupported && !session)}
            aria-describedby="vr-hint" onClick={() => void toggleVR()}>
            {session ? 'Exit VR' : 'Enter VR'}
          </button>
        </div>
      </div>
      {vrError && <p className="vr-error" role="alert">{vrError}</p>}
      <div className="scene" data-view={view}>
        <SceneBoundary>
          {contextLost ? <SceneFallback /> : (
            <Canvas orthographic dpr={[1, 1.5]} frameloop={session ? 'always' : 'demand'}
              fallback={<SceneFallback />} aria-label="Shared Earth and Moon ball trajectories"
              onCreated={({ gl }) => {
                setRendererReady(true);
                gl.domElement.addEventListener('webglcontextlost', () => setContextLost(true), { once: true });
              }}>
              <XR store={xrStore}>
                <color attach="background" args={['#101c2e']} />
                <hemisphereLight args={['#e8f3ff', '#343849', 2.2]} />
                <directionalLight position={[-3, 5, 5]} intensity={2.6} />
                <directionalLight position={[5, 3, -5]} intensity={0.45} color="#c1d6ff" />
                <FitCamera width={width} metersPerUnit={metersPerUnit} worlds={worlds} view={view} />
                <XROrigin position={[width / 2, 0.65, Math.max(11, peak / metersPerUnit * 1.45)]} />
                <Terrain width={width} />
                {!session && (
                  <>
                    <DistanceScale width={width} metersPerUnit={metersPerUnit} />
                    {view === 'terrain' && (
                      <>
                        <Html position={[-1.08, 0.06, EARTH_LANE - 0.88]} zIndexRange={[5, 1]}>
                          <span className="lane-label earth-lane-label">Earth · Cricket pitch</span>
                        </Html>
                        <Html position={[-1.08, 0.06, MOON_LANE - 0.88]} zIndexRange={[5, 1]}>
                          <span className="lane-label moon-lane-label">Moon · Lunar terrain</span>
                        </Html>
                      </>
                    )}
                  </>
                )}
                {worlds.map((world) => (
                  <Arc key={world.name} world={world} metersPerUnit={metersPerUnit}
                    together={together} view={view} immersive={Boolean(session)} />
                ))}
                {worlds.map((world) => (
                  <FlightBall key={world.name} world={world} metersPerUnit={metersPerUnit}
                    time={time} ball={ball} />
                ))}
              </XR>
            </Canvas>
          )}
        </SceneBoundary>
      </div>
    </>
  );
}
