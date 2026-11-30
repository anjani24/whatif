import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import type { Group, Mesh, MeshBasicMaterial } from 'three';
import { Quaternion, Vector3 } from 'three';
import { reagents, shelf } from './sandbox';
import type { Reagent, Sandbox } from './sandbox';
import { LabGlove, LabPlayer, PlayerHands } from './LabPlayer';

export const formula = (text: string) => text.replace(/[0-9]/g, (digit) => '₀₁₂₃₄₅₆₇₈₉'[Number(digit)]);

const bottleColors = [
  '#c8e6f2', '#78bad8', '#9d9fc6', '#dbb0d7', '#b1bdd0', '#e1ddd0',
  '#dabb72', '#9aceb7', '#488ad3', '#ded3ac', '#b0c2bb', '#b9bfc5',
];
const gasBottles = new Set<Reagent>(['O2', 'N2', 'H2', 'CO2']);
const solidBottles = new Set<Reagent>(['NaCl', 'NaHCO3', 'Mg']);
const clearLiquids = ['H2O', 'HCl', 'NaOH', 'C2H5OH', 'Na2SO4'];

type Position = [number, number, number];
type SceneProps = {
  bench: Sandbox;
  held?: Reagent;
  setHeld: (id: Reagent | undefined) => void;
  onDeposit: (id: Reagent) => void;
};
type LabControls = {
  reachable: Set<Reagent>;
  vesselReach: boolean;
  pourInputs: Set<'keyboard' | 'button' | 'vessel'>;
};

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function bottleHeight(id: Reagent) {
  return gasBottles.has(id) ? 0.65 : 0.47;
}

function BottleModel({ id, index, open = false }: { id: Reagent; index: number; open?: boolean }) {
  const gas = gasBottles.has(id);
  const height = bottleHeight(id);
  return (
    <>
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[gas ? 0.21 : 0.27, gas ? 0.22 : 0.29, height, 24]} />
        <meshStandardMaterial color={bottleColors[index]} roughness={gas ? 0.38 : 0.24} metalness={gas ? 0.35 : 0.08} />
      </mesh>
      <mesh position={[0, height + 0.045, 0]}>
        <cylinderGeometry args={[0.12, gas ? 0.19 : 0.25, 0.09, 24]} />
        <meshStandardMaterial color={bottleColors[index]} roughness={0.3} />
      </mesh>
      <mesh position={[0, height + 0.13, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.11, 24, 1, open]} />
        <meshStandardMaterial color={gas ? '#acbabc' : '#283d43'} roughness={0.4} />
      </mesh>
      <mesh position={[0, height + 0.187, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.107, 0.022, 8, 24]} />
        <meshStandardMaterial color={open ? '#b1c5c6' : '#536b6e'} metalness={0.32} roughness={0.33} />
      </mesh>
      <mesh position={[0, height * 0.48, gas ? 0.225 : 0.29]}>
        <boxGeometry args={[0.24, 0.18, 0.012]} />
        <meshStandardMaterial color="#e7ece5" />
      </mesh>
    </>
  );
}

function Bottle({ id, index, position, onGrab }: {
  id: Reagent;
  index: number;
  position: Position;
  onGrab: (id: Reagent) => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <group position={position}>
      <group
        scale={hovered ? 1.09 : 1}
        onClick={(event) => { if (event.delta <= 4) { event.stopPropagation(); onGrab(id); } }}
        onPointerOver={(event) => { event.stopPropagation(); setHovered(true); }}
        onPointerOut={() => setHovered(false)}
      >
        <BottleModel id={id} index={index} />
      </group>
    </group>
  );
}

function ease(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function HeldBottle({ reagent, origin, vessel, controls, onDeposit }: {
  reagent: Reagent;
  origin: Position;
  vessel: Position;
  controls: RefObject<LabControls>;
  onDeposit: SceneProps['onDeposit'];
}) {
  const bottle = useRef<Group>(null);
  const stream = useRef<Group>(null);
  const ripple = useRef<Mesh>(null);
  const heldTime = useRef(0);
  const delivered = useRef(false);
  const rippleAge = useRef(1);
  const pose = useMemo(() => ({
    carry: new Vector3(),
    rotation: new Quaternion(),
    tilt: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -2.08),
  }), []);
  const gas = gasBottles.has(reagent);
  const solid = solidBottles.has(reagent);
  const color = reagent === 'CuSO4' ? '#67beff' : solid ? '#efe4c9' : '#c7f5ff';
  const landing = new Vector3(vessel[0], vessel[1] + 0.63, vessel[2]);
  const above = landing.clone().add(new Vector3(-0.55, 1.37, 0));
  const flowStart = 0.28;
  const fallTime = 0.26;
  const doseArrival = flowStart + fallTime;

  useFrame(({ camera, size }, delta) => {
    if (!bottle.current || !stream.current || !ripple.current) return;
    const input = controls.current;
    const holding = input.pourInputs.size > 0;
    const tilting = holding && input.vesselReach && (!delivered.current || heldTime.current > 0);
    const step = Math.min(delta, 0.08);
    if (!holding) delivered.current = false;
    heldTime.current = tilting ? Math.min(0.95, heldTime.current + step) : 0;
    const time = heldTime.current;
    const tilt = ease(time / flowStart);
    const movement = 1 - Math.exp(-22 * step);
    const narrow = size.width < 620;
    pose.carry.set(narrow ? 0.24 : 0.42, narrow ? -0.41 : -0.34, -1.12).applyMatrix4(camera.matrixWorld);
    pose.carry.lerp(above, tilt);
    if (!bottle.current.visible) {
      bottle.current.position.set(...origin);
      bottle.current.visible = true;
    }
    bottle.current.position.lerp(pose.carry, movement);
    pose.rotation.copy(camera.quaternion).slerp(pose.tilt, tilt);
    bottle.current.quaternion.slerp(pose.rotation, movement);
    bottle.current.scale.setScalar(0.63 + 0.37 * tilt);

    const lip = bottleHeight(reagent) + 0.187;
    const mouthX = above.x - Math.sin(-2.08) * lip;
    const mouthY = above.y + Math.cos(-2.08) * lip;
    stream.current.children.forEach((particle, index) => {
      const phase = (time - flowStart - index * 0.02) / fallTime;
      particle.visible = tilting && phase >= 0 && phase < 1;
      if (!particle.visible) return;
      const spread = Math.sin(index * 4.6) * (gas ? 0.15 : 0.055) * phase;
      particle.position.set(
        mouthX + (landing.x - mouthX) * phase + spread,
        mouthY + (landing.y - mouthY) * phase * phase,
        landing.z + Math.cos(index * 3.1) * spread,
      );
    });

    if (tilting && !delivered.current && time >= doseArrival) {
      delivered.current = true;
      rippleAge.current = 0;
      onDeposit(reagent);
    }
    rippleAge.current += step;
    const rippleProgress = rippleAge.current / 0.42;
    ripple.current.visible = !gas && rippleProgress < 1;
    if (ripple.current.visible) {
      ripple.current.scale.setScalar(0.25 + rippleProgress * 1.6);
      (ripple.current.material as MeshBasicMaterial).opacity = 0.68 * (1 - rippleProgress);
    }
  });

  return (
    <>
      <group ref={bottle} visible={false}>
        <BottleModel id={reagent} index={reagents.indexOf(reagent)} open />
        <group position={[-0.22, 0.12, 0.12]} rotation={[0.18, 0.65, -0.48]} scale={2}>
          <LabGlove gripping />
        </group>
      </group>
      <group ref={stream}>
        {Array.from({ length: 16 }, (_, index) => (
          <mesh key={index} visible={false} renderOrder={2}>
            <icosahedronGeometry args={[gas ? 0.043 : solid ? 0.031 : 0.028, 1]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3}
              transparent={!solid} opacity={gas ? 0.46 : 0.9} depthWrite={solid} />
          </mesh>
        ))}
      </group>
      <mesh ref={ripple} position={landing} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2} visible={false}>
        <ringGeometry args={[0.22, 0.25, 32]} />
        <meshBasicMaterial color={color} transparent depthWrite={false} />
      </mesh>
    </>
  );
}

function Bubbles({ fill, results }: { fill: number; results: Sandbox['results'] }) {
  const bubbles = useRef<Group>(null);
  const age = useRef(0);
  useLayoutEffect(() => { age.current = 0; }, [results]);
  useFrame((_, delta) => {
    age.current += delta;
    if (!bubbles.current) return;
    bubbles.current.visible = age.current < 4;
    bubbles.current.children.forEach((bubble, index) => {
      const phase = (age.current * (1.1 + index % 3 * 0.13) + index / 12) % 1;
      bubble.position.y = 0.15 + phase * (fill + 0.33);
      bubble.position.x = ((index * 7 % 13) / 13 - 0.5) * 0.7 + Math.sin(phase * 7 + index) * 0.035;
      bubble.scale.setScalar(0.45 + phase * 0.65);
    });
  });
  return (
    <group ref={bubbles}>
      {Array.from({ length: 12 }, (_, index) => (
        <mesh key={index} position={[0, 0.15, ((index * 5 % 11) / 11 - 0.5) * 0.65]}>
          <sphereGeometry args={[0.065, 10, 8]} />
          <meshStandardMaterial color="#d4ffff" emissive="#5e9caa" emissiveIntensity={0.3}
            transparent opacity={0.75} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Vessel({ bench, position, ready, startPour }: {
  bench: Sandbox;
  position: Position;
  ready: boolean;
  startPour: () => void;
}) {
  const contents = bench.contents;
  const blueLiquid = Boolean(contents.CuSO4);
  const liquid = blueLiquid || clearLiquids.some((id) => contents[id] > 0) || Boolean(contents['Cu(OH)2']);
  const precipitate = Boolean(contents['Cu(OH)2']);
  const whiteSolid = Boolean(contents.MgO);
  const fill = 0.52;
  return (
    <group position={position} onPointerDown={(event) => {
      if (!ready || event.button !== 0) return;
      event.stopPropagation();
      startPour();
    }}>
      <mesh position={[0, -0.08, 0]}>
        <cylinderGeometry args={[0.84, 0.9, 0.14, 32]} />
        <meshStandardMaterial color="#233f46" metalness={0.23} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.065, 0]}>
        <cylinderGeometry args={[0.62, 0.62, 0.11, 40]} />
        <meshStandardMaterial color="#a4d3d1" transparent opacity={0.48} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.72, 0]} renderOrder={3}>
        <cylinderGeometry args={[0.67, 0.62, 1.34, 48, 1, true]} />
        <meshStandardMaterial color="#b7e4e4" transparent opacity={0.2} depthWrite={false} side={2} />
      </mesh>
      <mesh position={[0, 1.39, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.67, 0.032, 10, 48]} />
        <meshStandardMaterial color={ready ? '#a4f7d8' : '#c8f1e9'} transparent opacity={0.65}
          emissive={ready ? '#62d8af' : '#000000'} emissiveIntensity={0.35} />
      </mesh>
      {[0.34, 0.55, 0.76, 0.97, 1.18].map((height, index) => (
        <mesh key={height} position={[0.25, height, 0.61]} renderOrder={4}>
          <boxGeometry args={[index % 2 ? 0.13 : 0.2, 0.015, 0.011]} />
          <meshBasicMaterial color="#d9f6ee" transparent opacity={0.72} depthWrite={false} />
        </mesh>
      ))}
      {liquid && (
        <mesh position={[0, 0.11 + fill / 2, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.623, 0.604, fill, 40]} />
          <meshStandardMaterial color={blueLiquid ? '#298bd2' : '#a4e0da'} transparent
            opacity={blueLiquid ? 0.68 : 0.27} depthWrite={false} roughness={0.35} />
        </mesh>
      )}
      {(precipitate || whiteSolid) && (
        <group>
          {Array.from({ length: 20 }, (_, index) => {
            const angle = index * 2.4;
            const radius = 0.5 * Math.sqrt((index + 1) / 20);
            return (
              <mesh key={index} position={[Math.cos(angle) * radius, 0.13 + index % 4 * 0.045, Math.sin(angle) * radius]}>
                <icosahedronGeometry args={[0.065 + index % 3 * 0.023, 0]} />
                <meshStandardMaterial color={precipitate ? '#87caff' : '#f2f1e9'} roughness={0.95} />
              </mesh>
            );
          })}
        </group>
      )}
      {bench.results.some((result) => result.effect === 'gas') && <Bubbles fill={fill} results={bench.results} />}
    </group>
  );
}

function Workbench({ bench, held, onDeposit, onGrab, tags, resetView, touchKeys, controls, nearVessel, setNearVessel }: {
  bench: Sandbox;
  held?: Reagent;
  onDeposit: SceneProps['onDeposit'];
  onGrab: (id: Reagent) => void;
  tags: RefObject<(HTMLButtonElement | null)[]>;
  resetView: number;
  touchKeys: RefObject<Set<string>>;
  controls: RefObject<LabControls>;
  nearVessel: boolean;
  setNearVessel: (ready: boolean) => void;
}) {
  const { size } = useThree();
  const narrow = size.width < 620;
  const columns = narrow ? 4 : 6;
  const rows = reagents.length / columns;
  const shelfWidth = columns * 0.94 + 0.38;
  const shelfX = narrow ? 0 : -1.28;
  const shelfTop = narrow ? 2.36 : 0.73;
  const vesselPosition: Position = narrow ? [0, -2.06, 0.5] : [3.03, -0.94, 0.5];
  const slots: Position[] = reagents.map((_, index) => [
    shelfX + (index % columns - (columns - 1) / 2) * 0.94,
    shelfTop - Math.floor(index / columns) * 1.14,
    0.1,
  ]);
  const rim = useRef(new Vector3());

  useFrame(({ camera }) => {
    const reach = controls.current;
    const { x, z } = camera.position;
    reach.reachable.clear();
    slots.forEach(([slotX, , slotZ], index) => {
      if (Math.hypot(x - slotX, z - slotZ) <= 4.7) reach.reachable.add(reagents[index]);
    });
    const target = rim.current.set(vesselPosition[0], vesselPosition[1] + 1.4, vesselPosition[2]).project(camera);
    const ready = Math.hypot(x - vesselPosition[0], z - vesselPosition[2]) <= 3.45
      && target.z >= -1 && target.z <= 1 && Math.abs(target.x) <= 0.91 && Math.abs(target.y) <= 0.88;
    if (ready !== reach.vesselReach) {
      reach.vesselReach = ready;
      setNearVessel(ready);
    }
  }, -0.5);

  return (
    <>
      <LabPlayer narrow={narrow} slots={slots} tags={tags} resetView={resetView} touchKeys={touchKeys} />
      <PlayerHands narrow={narrow} carrying={Boolean(held)} />
      <color attach="background" args={['#23383b']} />
      <hemisphereLight args={['#e7f1fc', '#667b68', 1.45]} />
      <directionalLight position={[-3, 6, 5]} intensity={2.1} color="#fff0d8" />
      <pointLight position={[4, 1, 3]} intensity={15} color="#87bbca" />
      <mesh position={[0, 0, -1.25]}>
        <boxGeometry args={[25, 12, 0.2]} />
        <meshStandardMaterial color="#344c50" roughness={0.9} />
      </mesh>
      <mesh position={[0, -2.76, 7]}>
        <boxGeometry args={[15, 0.14, 18]} />
        <meshStandardMaterial color="#546569" roughness={0.82} />
      </mesh>
      {[-7.3, 7.3].map((x) => (
        <mesh key={x} position={[x, 1.25, 7]}>
          <boxGeometry args={[0.22, 8, 18]} />
          <meshStandardMaterial color="#3e5359" roughness={0.92} />
        </mesh>
      ))}
      {Array.from({ length: rows }, (_, row) => (
        <group key={row} position={[shelfX, shelfTop - row * 1.14 - 0.09, 0]}>
          <mesh>
            <boxGeometry args={[shelfWidth, 0.17, 1]} />
            <meshStandardMaterial color="#725c48" roughness={0.76} />
          </mesh>
          <mesh position={[0, -0.073, 0.505]}>
            <boxGeometry args={[shelfWidth, 0.035, 0.02]} />
            <meshStandardMaterial color="#444f4d" metalness={0.25} roughness={0.56} />
          </mesh>
        </group>
      ))}
      {reagents.map((id, index) => id !== held && (
        <Bottle key={id} id={id} index={index} position={slots[index]} onGrab={onGrab} />
      ))}
      <group position={[0, narrow ? -2.27 : -1.15, 0.25]}>
        <mesh>
          <boxGeometry args={[narrow ? 5.2 : 10.5, 0.22, 1.9]} />
          <meshStandardMaterial color="#697770" roughness={0.66} />
        </mesh>
        <mesh position={[0, -0.27, 0.65]}>
          <boxGeometry args={[narrow ? 5.1 : 10.3, 0.38, 0.55]} />
          <meshStandardMaterial color="#273c42" metalness={0.23} roughness={0.55} />
        </mesh>
      </group>
      <Vessel bench={bench} position={vesselPosition} ready={Boolean(held) && nearVessel}
        startPour={() => controls.current.pourInputs.add('vessel')} />
      {held && (
        <HeldBottle key={held} reagent={held} origin={slots[reagents.indexOf(held)]} vessel={vesselPosition}
          controls={controls} onDeposit={onDeposit} />
      )}
    </>
  );
}

export function StarterScene({ bench, held, setHeld, onDeposit }: SceneProps) {
  const tags = useRef<(HTMLButtonElement | null)[]>([]);
  const workshop = useRef<HTMLDivElement>(null);
  const controls = useRef<LabControls>({ reachable: new Set(), vesselReach: false, pourInputs: new Set() });
  const touchKeys = useRef(new Set<string>());
  const [resetView, setResetView] = useState(0);
  const [nearVessel, setNearVessel] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const input = controls.current.pourInputs;
    const movement = touchKeys.current;
    function releasePointer() {
      input.delete('button');
      input.delete('vessel');
      movement.clear();
    }
    function releaseKey(event: KeyboardEvent) {
      if (event.code === 'KeyE') input.delete('keyboard');
    }
    function cancel() {
      input.clear();
      movement.clear();
    }
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('keyup', releaseKey);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('pointerup', releasePointer);
      window.removeEventListener('pointercancel', releasePointer);
      window.removeEventListener('keyup', releaseKey);
      window.removeEventListener('blur', cancel);
    };
  }, []);

  function focusScene() {
    workshop.current?.querySelector('canvas')?.focus({ preventScroll: true });
  }

  function grab(id: Reagent) {
    focusScene();
    if (held === id) return;
    if (held) {
      setMessage(`Put back ${shelf[held]} before grabbing another bottle.`);
      return;
    }
    if (!controls.current.reachable.has(id)) {
      setMessage(`Move closer to grab ${shelf[id]}.`);
      return;
    }
    controls.current.pourInputs.clear();
    setMessage('');
    setHeld(id);
  }

  function putBack() {
    controls.current.pourInputs.clear();
    setMessage('');
    setHeld(undefined);
    focusScene();
  }

  const hint = held
    ? nearVessel ? `Holding ${shelf[held]}. Hold E or press and hold the vessel to pour.`
      : `Holding ${shelf[held]}. Carry it closer and look at the vessel.`
    : 'Walk to the shelf and click a bottle to grab it.';
  const fallback = (
    <div className="chem-bottles chem-scene-fallback">
      {reagents.map((id) => (
        <button key={id} type="button" onClick={() => onDeposit(id)}>
          <span className="chem-formula">{formula(id)}</span> {shelf[id]}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <div className="chem-workshop" ref={workshop} onKeyDown={(event) => {
        if (!(event.target instanceof HTMLCanvasElement) || !held) return;
        if (event.code === 'KeyE') {
          event.preventDefault();
          controls.current.pourInputs.add('keyboard');
        }
        if (event.code === 'KeyR' && !event.repeat) putBack();
      }} onBlur={(event) => {
        if (event.target instanceof HTMLCanvasElement) controls.current.pourInputs.delete('keyboard');
      }}>
        <SceneBoundary fallback={fallback}>
          <Canvas camera={{ position: [0, 1.95, 7.8], fov: 32, near: 0.08, far: 45 }}
            dpr={[1, 1.6]} fallback={fallback}>
            <Workbench bench={bench} onGrab={grab} tags={tags} resetView={resetView} held={held}
              onDeposit={onDeposit} controls={controls} nearVessel={nearVessel}
              setNearVessel={setNearVessel} touchKeys={touchKeys} />
          </Canvas>
          {reagents.map((id, index) => (
            <button key={id} ref={(tag) => { tags.current[index] = tag; }} className="chem-bottle-tag" type="button"
              data-held={held === id || undefined}
              aria-label={`Grab ${shelf[id]}`} title={shelf[id]} onClick={() => grab(id)}>{formula(id)}</button>
          ))}
        </SceneBoundary>
      </div>
      <div className="chem-player-controls">
        <span>Click the scene to focus · Drag to look · WASD or arrow keys to move</span>
        <div className="chem-touch-move" role="group" aria-label="Walk">
          {([['KeyW', '↑', 'Walk forward'], ['KeyA', '←', 'Walk left'], ['KeyS', '↓', 'Walk back'], ['KeyD', '→', 'Walk right']]).map(([key, arrow, label]) => (
            <button key={key} type="button" aria-label={label}
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                touchKeys.current.add(key);
              }}
              onLostPointerCapture={() => touchKeys.current.delete(key)}>{arrow}</button>
          ))}
        </div>
        <button type="button" onClick={() => setResetView((value) => value + 1)}>Recenter view</button>
      </div>
      <div className="chem-player-controls chem-hand-controls">
        <p aria-live="polite">{message || hint}</p>
        {held && (
          <div className="chem-hand-actions">
            <button type="button" disabled={!nearVessel}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                controls.current.pourInputs.add('button');
              }}
              onLostPointerCapture={() => controls.current.pourInputs.delete('button')}
              onKeyDown={(event) => {
                if (event.code !== 'Space' && event.code !== 'Enter') return;
                event.preventDefault();
                controls.current.pourInputs.add('button');
              }}
              onKeyUp={(event) => {
                if (event.code === 'Space' || event.code === 'Enter') controls.current.pourInputs.delete('button');
              }}
              onBlur={() => controls.current.pourInputs.delete('button')}>Hold to pour</button>
            <button type="button" onClick={putBack}>Put back (R)</button>
          </div>
        )}
      </div>
    </>
  );
}
