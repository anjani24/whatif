import { Html, Line, OrbitControls, RoundedBox } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, memo, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CatmullRomCurve3, DoubleSide, Shape, Vector3, type Group, type PerspectiveCamera, type Vector3Tuple } from 'three';
import type { View } from './bench';
import { endName, partName, PROBES, sameEnd, terminalName, wireColor, wireNumber,
  type BenchAction, type BenchLocation, type OverlayLayer, type PlayableBench } from './playableBench';
import type { Contact, Part, Reading, Wire } from './sandbox';
import { Workshop } from './Workshop';
import { circuitWarning, currentText, flowDirection, voltageText } from './inspection';

const fixtures: Record<Part['kind'], { postY: number; postZ: number; space: number; pad: Vector3Tuple; labelY: number }> = {
  battery: { postY: 0.76, postZ: -0.30, space: 0.36, pad: [1.69, 0.016, 1.25], labelY: 0.98 },
  bulb: { postY: 0.34, postZ: 0.06, space: 0.38, pad: [1.47, 0.016, 1.24], labelY: 1.25 },
  fan: { postY: 0.36, postZ: 0.17, space: 0.43, pad: [1.73, 0.016, 1.37], labelY: 1.85 },
  switch: { postY: 0.35, postZ: 0.11, space: 0.44, pad: [1.40, 0.016, 1.17], labelY: 0.95 },
  resistor: { postY: 0.34, postZ: 0.12, space: 0.42, pad: [1.40, 0.016, 1.14], labelY: 0.76 },
  led: { postY: 0.34, postZ: 0.12, space: 0.39, pad: [1.40, 0.016, 1.14], labelY: 1.08 },
};
const PART_SCALE = 0.83;
const TERMINALS = [0, 1] as const;
const partPosition = (slot: number): Vector3Tuple => [(slot % 4 - 1.5) * 1.70, 0.016, slot < 4 ? 0.30 : -1.11];

function CameraRig({ view, location }: { view: View; location: BenchLocation }) {
  const { camera, size } = useThree();
  const target = useMemo(() => new Vector3(0, 0.22, -0.10), []);

  useLayoutEffect(() => {
    const cam = camera as PerspectiveCamera;
    const aspect = size.width / Math.max(size.height, 1);
    const narrow = Math.min(3.4, Math.max(1, (aspect < 1 ? 1.52 : 1.3) / aspect));
    cam.up.set(0, 1, 0);
    cam.fov = 46;
    if (location === 'shelf') {
      const distance = Math.max(4.65, 4.5 / aspect);
      cam.position.set(3.20, 2.19, -5.15 + distance);
      cam.lookAt(3.07, 2.06, -5.15);
    } else if (view === 'pov') {
      cam.position.set(0, 2.56 + (narrow - 1) * 0.76, 5.42 * narrow);
      cam.lookAt(0, 0.30, -0.26);
    } else if (view === 'overhead') {
      cam.up.set(0, 0, -1);
      cam.position.set(0, 7.2 * narrow, 0);
      cam.lookAt(0, 0, 0);
    } else {
      cam.position.set(4.5 * narrow, 3.9 * narrow, 5.5 * narrow);
      cam.lookAt(target);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }, [camera, location, size.height, size.width, target, view]);

  return location === 'bench' && view === 'orbit' ? (
    <OrbitControls target={target} makeDefault enableDamping enablePan={false}
      minDistance={3.5} maxDistance={17} minAzimuthAngle={-1.04} maxAzimuthAngle={1.04}
      minPolarAngle={0.20} maxPolarAngle={1.33} />
  ) : null;
}

function TerminalPost({ x, y, z, positive, showMark }: {
  x: number; y: number; z: number; positive: boolean; showMark: boolean;
}) {
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, -0.055, 0]} castShadow>
        <cylinderGeometry args={[0.083, 0.098, 0.12, 24]} />
        <meshStandardMaterial color={positive ? '#b83436' : '#262b31'} metalness={0.08} roughness={0.4} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.047, 0.022, 10, 24]} />
        <meshStandardMaterial color="#caa77b" metalness={0.68} roughness={0.29} />
      </mesh>
      {showMark && (
        <group position={[0, -0.109, 0.18]}>
          <mesh><boxGeometry args={[0.135, 0.006, 0.026]} /><meshBasicMaterial color="#ece2cc" /></mesh>
          {positive && <mesh><boxGeometry args={[0.026, 0.006, 0.135]} /><meshBasicMaterial color="#ece2cc" /></mesh>}
        </group>
      )}
    </group>
  );
}

function Battery() {
  return (
    <>
      <RoundedBox position={[0, 0.32, -0.47]} args={[1.48, 0.55, 1.06]} radius={0.075} castShadow receiveShadow>
        <meshStandardMaterial color="#797d75" roughness={0.49} metalness={0.18} />
      </RoundedBox>
      <RoundedBox position={[0, 0.58, -0.47]} args={[1.51, 0.14, 1.09]} radius={0.052} castShadow>
        <meshStandardMaterial color="#252b2b" roughness={0.54} />
      </RoundedBox>
      <RoundedBox position={[0, 0.29, 0.068]} args={[0.85, 0.15, 0.014]} radius={0.012}>
        <meshStandardMaterial color="#c5a25e" roughness={0.77} />
      </RoundedBox>
    </>
  );
}

function Bulb({ powered, strength = 1 }: { powered: boolean; strength?: number }) {
  return (
    <>
      <RoundedBox position={[0, 0.133, -0.26]} args={[1.24, 0.18, 1.04]} radius={0.059} castShadow>
        <meshStandardMaterial color="#313839" roughness={0.56} />
      </RoundedBox>
      <mesh position={[0, 0.31, -0.47]} castShadow>
        <cylinderGeometry args={[0.25, 0.27, 0.21, 30]} />
        <meshStandardMaterial color="#2a2826" roughness={0.45} />
      </mesh>
      {[0.405, 0.44, 0.475].map((height) => (
        <mesh key={height} position={[0, height, -0.47]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.19, 0.025, 9, 30]} />
          <meshStandardMaterial color="#a67a43" metalness={0.52} roughness={0.34} />
        </mesh>
      ))}
      <mesh position={[0, 0.74, -0.47]} scale={[1, 1.14, 1]} renderOrder={2}>
        <sphereGeometry args={[0.285, 36, 22]} />
        <meshPhysicalMaterial color={powered ? '#ffc252' : '#bdd9d3'} roughness={0.12}
          transparent opacity={powered ? 0.64 : 0.26} depthWrite={false}
          emissive={powered ? '#ff9d23' : '#000000'} emissiveIntensity={powered ? 1.22 * strength : 0}
          metalness={0.05} clearcoat={1} />
      </mesh>
      <mesh position={[0, 0.57, -0.47]}>
        <cylinderGeometry args={[0.041, 0.071, 0.20, 14]} />
        <meshStandardMaterial color="#c1a37c" metalness={0.45} />
      </mesh>
      <mesh position={[0, 0.70, -0.47]} rotation={[0, 0, 0.18]}>
        <torusGeometry args={[0.092, 0.012, 7, 20, Math.PI]} />
        <meshStandardMaterial color={powered ? '#fff1ba' : '#8a6740'}
          emissive={powered ? '#ffca57' : '#000000'} emissiveIntensity={powered ? 3.5 * strength : 0} />
      </mesh>
      {powered && <pointLight position={[0, 0.76, -0.45]} color="#ffad4e" intensity={3.3 * strength} distance={3} decay={2} />}
    </>
  );
}

function Fan({ powered }: { powered: boolean }) {
  const rotor = useRef<Group>(null);
  const blade = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(0.05, 0.095);
    shape.quadraticCurveTo(-0.10, 0.24, -0.22, 0.38);
    shape.quadraticCurveTo(-0.13, 0.53, 0.13, 0.45);
    shape.quadraticCurveTo(0.27, 0.30, 0.12, 0.11);
    shape.closePath();
    return shape;
  }, []);

  useFrame((_, delta) => {
    if (rotor.current && powered) rotor.current.rotation.z -= Math.min(delta, 0.08) * 16.5;
  });

  return (
    <>
      <RoundedBox position={[0, 0.145, -0.25]} args={[1.5, 0.20, 1.15]} radius={0.069} castShadow receiveShadow>
        <meshStandardMaterial color="#354e5b" roughness={0.48} />
      </RoundedBox>
      <RoundedBox position={[0, 0.49, -0.43]} args={[0.22, 0.62, 0.25]} radius={0.07} castShadow>
        <meshStandardMaterial color="#42606e" />
      </RoundedBox>
      <group position={[0, 1.01, -0.34]} rotation={[-0.06, -0.09, 0]}>
        <mesh castShadow>
          <torusGeometry args={[0.58, 0.075, 14, 48]} />
          <meshStandardMaterial color="#2e4857" metalness={0.22} roughness={0.42} />
        </mesh>
        <mesh position={[0, 0, -0.12]}>
          <circleGeometry args={[0.566, 48]} />
          <meshStandardMaterial color="#1d2b33" roughness={1} />
        </mesh>
        <group ref={rotor} position={[0, 0, 0.014]}>
          {[0, 1, 2].map((part) => (
            <mesh key={part} rotation={[0, 0, part * 2 * Math.PI / 3]}>
              <shapeGeometry args={[blade]} />
              <meshStandardMaterial color="#97a9a9" metalness={0.22} roughness={0.48} side={DoubleSide} />
            </mesh>
          ))}
        </group>
        {[0.43, 0.31].map((size) => (
          <mesh key={size} position={[0, 0, 0.075]}>
            <torusGeometry args={[size, 0.009, 7, 48]} />
            <meshStandardMaterial color="#6d838f" metalness={0.35} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0.094]}>
          <sphereGeometry args={[0.127, 24, 12]} />
          <meshStandardMaterial color="#4c6977" metalness={0.14} />
        </mesh>
      </group>
    </>
  );
}

function Switch({ closed, toggle }: { closed: boolean; toggle: () => void }) {
  return (
    <>
      <RoundedBox position={[0, 0.135, -0.25]} args={[1.22, 0.18, 1.02]} radius={0.06} castShadow>
        <meshStandardMaterial color="#524838" roughness={0.63} />
      </RoundedBox>
      <RoundedBox position={[0, 0.34, -0.40]} args={[0.62, 0.24, 0.63]} radius={0.07} castShadow>
        <meshStandardMaterial color="#262d29" />
      </RoundedBox>
      <group position={[0, 0.43, -0.4]} rotation={[closed ? -0.72 : 0.72, 0, 0]}
        onClick={(event) => { event.stopPropagation(); toggle(); }}>
        <mesh position={[0, 0.14, 0]} castShadow>
          <cylinderGeometry args={[0.047, 0.067, 0.28, 16]} />
          <meshStandardMaterial color="#c8b382" metalness={0.54} />
        </mesh>
        <mesh position={[0, 0.28, 0]} castShadow>
          <sphereGeometry args={[0.115, 16, 12]} />
          <meshStandardMaterial color={closed ? '#4ba984' : '#cd8650'} />
        </mesh>
      </group>
    </>
  );
}

function Resistor() {
  return (
    <>
      <RoundedBox position={[0, 0.12, -0.25]} args={[1.15, 0.17, 0.89]} radius={0.05} castShadow>
        <meshStandardMaterial color="#344c45" />
      </RoundedBox>
      <group position={[0, 0.31, -0.28]} rotation={[0, 0, Math.PI / 2]}>
        <mesh castShadow><cylinderGeometry args={[0.11, 0.11, 1.0, 15]} /><meshStandardMaterial color="#c2ab80" /></mesh>
        {[-0.24, -0.08, 0.12].map((at, index) => (
          <mesh key={at} position={[0, at, 0]}>
            <cylinderGeometry args={[0.113, 0.113, 0.045, 15]} />
            <meshStandardMaterial color={['#33291f', '#b45731', '#594121'][index]} />
          </mesh>
        ))}
      </group>
    </>
  );
}

function Led({ state }: { state?: Reading['state'] }) {
  const on = state === 'powered' || state === 'overloaded';
  const color = state === 'overloaded' ? '#ff6c43' : on ? '#76ff7f' : '#35624e';
  return (
    <>
      <RoundedBox position={[0, 0.12, -0.25]} args={[1.12, 0.17, 0.86]} radius={0.05} castShadow>
        <meshStandardMaterial color="#284552" />
      </RoundedBox>
      <mesh position={[0, 0.37, -0.29]} castShadow>
        <cylinderGeometry args={[0.147, 0.175, 0.29, 24]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={on ? 1.6 : 0} />
      </mesh>
      <mesh position={[0, 0.51, -0.29]}>
        <sphereGeometry args={[0.148, 24, 14]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={on ? 1.6 : 0} roughness={0.26} />
      </mesh>
    </>
  );
}

const Fixture = memo(function Fixture({ part, slot, reading, overlays, inspected, selecting, reduceMotion, dispatch }: {
  part: Part; slot: number; reading: Reading | undefined; overlays: readonly OverlayLayer[];
  inspected: boolean; selecting: boolean; reduceMotion: boolean;
  dispatch: (action: BenchAction) => void;
}) {
  const device = part.kind;
  const layout = fixtures[device];
  const model = useRef<Group>(null);
  const progress = useRef(reduceMotion ? 1 : 0);
  const powered = reading?.state === 'powered';
  const current = reading?.currentA;
  const flow = overlays.includes('current') && current ? flowDirection(part, current) : null;
  const voltage = overlays.includes('voltage') && reading && voltageText(reading.voltageV);
  const warning = overlays.includes('connections') && circuitWarning(part, reading);
  const inspect = () => dispatch({ type: 'inspect', partId: part.id });

  useFrame((_, delta) => {
    if (!model.current || progress.current === 1) return;
    progress.current = Math.min(1, progress.current + delta * 4);
    const t = 1 - (1 - progress.current) ** 3;
    model.current.position.y = (1 - t) * 0.24;
    model.current.scale.setScalar(0.75 + 0.25 * t);
  });

  return (
    <group position={partPosition(slot)} scale={PART_SCALE} name={partName(part)}>
      <group position={[0, 0.05, -0.40]}>
        <RoundedBox args={layout.pad} radius={0.008}>
          <meshStandardMaterial color={inspected ? '#ffe2a2' : '#73d5c5'}
            emissive={inspected ? '#edaf54' : '#4cbaa7'} emissiveIntensity={0.57} />
        </RoundedBox>
        <RoundedBox position={[0, 0.008, 0]}
          args={[layout.pad[0] - 0.040, 0.015, layout.pad[2] - 0.040]} radius={0.006}>
          <meshStandardMaterial color="#2c454e" />
        </RoundedBox>
      </group>
      <group ref={model} scale={reduceMotion ? 1 : 0.75}
        onClick={(event) => { event.stopPropagation(); if (!selecting) inspect(); }}>
        {device === 'battery' && <Battery />}
        {device === 'bulb' && <Bulb powered={powered} strength={Math.min(1.6, Math.abs(current ?? 0) / 0.49)} />}
        {device === 'fan' && <Fan powered={powered} />}
        {device === 'resistor' && <Resistor />}
        {device === 'led' && <Led state={reading?.state} />}
        {part.kind === 'switch' && <Switch closed={part.closed}
          toggle={() => dispatch({ type: 'toggle', partId: part.id })} />}
        {[true, false].map((positive) => (
          <TerminalPost key={String(positive)} x={positive ? -layout.space : layout.space}
            y={layout.postY} z={layout.postZ} positive={positive} showMark={part.kind === 'battery'} />
        ))}
      </group>
      <Html center position={[0, layout.labelY, -0.44]} zIndexRange={[26, 24]} pointerEvents="none">
        <div className="bench-model-label">
          <div className="bench-model-actions">
            <button type="button" className="bench-part-tag" aria-label={`Inspect ${partName(part)}`}
              aria-pressed={inspected} onClick={inspect}>{partName(part)}</button>
            {part.kind === 'switch' && (
              <button type="button" className="bench-switch-hotspot" aria-label={`Toggle ${partName(part)}`}
                aria-pressed={part.closed} onClick={() => dispatch({ type: 'toggle', partId: part.id })}>
                <span>{part.closed ? 'Closed' : 'Open'}</span>
              </button>
            )}
          </div>
          <div className="bench-reading-chips" data-reading-part={part.id}>
            {flow && current && (
              <span className="bench-flow-chip" data-reading="current" aria-label={`${currentText(current)}, ${flow.label}`}>
                <b aria-hidden="true">{flow.fromA ? '→' : '←'}</b> {currentText(current)}
              </span>
            )}
            {voltage && <span data-reading="voltage" title={voltage}>{reading.voltageV === null ? 'V —' : voltage}</span>}
            {warning && <span className="bench-warning-chip" data-warning="true">{warning}</span>}
          </div>
        </div>
      </Html>
      {TERMINALS.map((terminal) => (
        <Html key={terminal} center position={[terminal === 0 ? -layout.space : layout.space, layout.postY + 0.095, layout.postZ]}
          zIndexRange={[32, 29]} pointerEvents="none">
          <button type="button" className={`bench-terminal-hotspot${selecting ? ' target' : ''}`}
            aria-label={`Connect to ${partName(part)} terminal ${terminalName(part, terminal)}`}
            title={`${partName(part)} · ${terminalName(part, terminal)}`}
            onClick={() => dispatch({ type: 'attach', contact: { partId: part.id, terminal } })}>
            {part.kind === 'battery' ? (terminal === 0 ? '+' : '−')
              : part.kind === 'led' ? (terminal === 0 ? 'A' : 'K') : endName(terminal)}
          </button>
        </Html>
      ))}
    </group>
  );
});

function endpoint(contact: Contact | null, end: number, wireSlot: number, parts: readonly Part[]) {
  if (!contact) {
    return new Vector3((wireSlot % 4 - 1.5) * 1.67 + (end ? 0.48 : -0.48),
      0.10, 1.04 + Math.floor(wireSlot / 4) * 0.30);
  }
  const partSlot = parts.findIndex((part) => part.id === contact.partId);
  const { space, postY, postZ } = fixtures[parts[partSlot].kind];
  const [x, y, z] = partPosition(partSlot);
  return new Vector3(x + (contact.terminal === 0 ? -space : space) * PART_SCALE,
    y + (postY + 0.046 + (wireSlot % 3) * 0.026) * PART_SCALE, z + postZ * PART_SCALE);
}

function Multimeter({ bench, display }: { bench: PlayableBench; display: string }) {
  const meter = bench.meter;
  if (!meter) return null;
  return (
    <>
      <group name="DC multimeter" position={[0, 0.16, -2.075]}>
        <RoundedBox args={[1.14, 0.32, 0.58]} radius={0.055} castShadow>
          <meshStandardMaterial color="#d39e40" roughness={0.55} />
        </RoundedBox>
        <RoundedBox position={[0, 0.157, 0.018]} args={[0.96, 0.045, 0.48]} radius={0.02}>
          <meshStandardMaterial color="#314241" roughness={0.6} />
        </RoundedBox>
        <Html center position={[0, 0.245, -0.10]} zIndexRange={[24, 20]} pointerEvents="none">
          <span className="dc-scene-reading">{display}</span>
        </Html>
      </group>
      {PROBES.map((probe, index) => {
        const contact = meter[probe];
        if (!contact) return null;
        const tip = endpoint(contact, 0, 0, bench.circuit.parts);
        const x = index ? 0.29 : -0.29;
        const color = index ? '#668290' : '#ef6558';
        return (
          <group key={probe}>
            <Line points={[[x, 0.27, -1.8], [x, 0.14, -1.64],
              [tip.x, 0.14, tip.z - 0.24 + index * 0.05], tip]}
              color={color} lineWidth={2.5} />
            <mesh position={[tip.x + (index ? 0.045 : -0.045), tip.y + 0.026, tip.z]}>
              <sphereGeometry args={[0.041, 12, 8]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

const Cable = memo(function Cable({ wire, slot, bench, dispatch }: {
  wire: Wire; slot: number; bench: PlayableBench; dispatch: (action: BenchAction) => void;
}) {
  const number = wireNumber(wire.id);
  const color = wireColor(wire.id, bench);
  const { parts } = bench.circuit;
  const curve = useMemo(() => {
    const [left, right] = wire.ends.map((terminal, index) => endpoint(terminal, index, slot, parts));
    if (!wire.ends[0] && !wire.ends[1]) {
      return new CatmullRomCurve3([left, new Vector3((left.x + right.x) / 2, 0.095, left.z + 0.07), right]);
    }
    const lane = 0.77 + (slot % 8) * 0.105;
    const mid = new Vector3((left.x + right.x) / 2, 0.105, lane + 0.11);
    const from = new Vector3(left.x, Math.max(0.11, left.y * 0.40), lane);
    const to = new Vector3(right.x, Math.max(0.11, right.y * 0.40), lane);
    return new CatmullRomCurve3([left, from, mid, to, right]);
  }, [parts, slot, wire]);
  return (
    <group name={`Wire ${number}`}>
      <mesh castShadow receiveShadow>
        <tubeGeometry args={[curve, 48, 0.036, 8, false]} />
        <meshStandardMaterial color={color.hex} roughness={0.47} />
      </mesh>
      {TERMINALS.map((index) => {
        const point = curve.getPoint(index);
        const end = wire.ends[index];
        return (
          <group key={index} position={point}>
            <group rotation={[0, 0, end ? 0 : (index ? -1 : 1) * Math.PI / 2]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.063, 0.058, 0.13, 15]} />
                <meshStandardMaterial color={color.hex} roughness={0.41} />
              </mesh>
              <mesh position={[0, end ? -0.074 : 0.085, 0]}>
                <cylinderGeometry args={[0.028, 0.028, 0.09, 13]} />
                <meshStandardMaterial color="#c8ad85" metalness={0.62} roughness={0.27} />
              </mesh>
            </group>
            {!end && (
              <Html center position={[0, 0.065, 0]} zIndexRange={[39, 34]} pointerEvents="none">
                <button type="button" className="bench-wire-hotspot" style={{ borderColor: color.hex }}
                  data-loose={bench.overlays.includes('connections') || undefined}
                  aria-label={`Select wire ${number} end ${endName(index)}`}
                  aria-pressed={sameEnd(bench.selected, { wireId: wire.id, end: index })}
                  onClick={() => dispatch({ type: 'select', end: { wireId: wire.id, end: index } })}>
                  W{number}{endName(index)}{bench.overlays.includes('connections') && <span aria-hidden="true"> Loose</span>}
                </button>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
});

const shelfItems = [
  { kind: 'battery', label: 'Battery', model: <Battery /> },
  { kind: 'bulb', label: 'Bulb', model: <Bulb powered={false} /> },
  { kind: 'fan', label: 'Fan', model: <Fan powered={false} /> },
  { kind: 'switch', label: 'Switch', model: <Switch closed={false} toggle={() => {}} /> },
  { kind: 'wire', label: 'Wire', model: (
    <group position={[0, 0.19, -0.05]} rotation={[1.02, 0, 0]}>
      {[0.28, 0.33, 0.38].map((radius) => (
        <mesh key={radius} castShadow>
          <torusGeometry args={[radius, 0.023, 9, 36]} />
          <meshStandardMaterial color="#dc6049" roughness={0.7} />
        </mesh>
      ))}
    </group>
  ) },
  { kind: 'meter', label: 'Multimeter', model: (
    <group rotation={[-0.46, 0, 0]}>
      <RoundedBox position={[0, 0.4, -0.15]} args={[0.63, 0.72, 0.22]} radius={0.05} castShadow>
        <meshStandardMaterial color="#d39e40" />
      </RoundedBox>
      <RoundedBox position={[0, 0.54, -0.02]} args={[0.49, 0.24, 0.04]} radius={0.02}>
        <meshStandardMaterial color="#314241" />
      </RoundedBox>
    </group>
  ) },
  { kind: 'resistor', label: 'Resistor', model: <Resistor /> },
  { kind: 'led', label: 'LED', model: <Led /> },
] as const;

function ToolShelf({ active, hasMeter, dispatch, labels }: {
  active: boolean; hasMeter: boolean; dispatch: (action: BenchAction) => void;
  labels: RefObject<HTMLDivElement>;
}) {
  return (
    <group position={[3.07, 0, -5.15]}>
      {shelfItems.map(({ kind, label, model }, index) => {
        const y = index < 4 ? 2.62 : 1.77;
        const disabled = kind === 'meter' && hasMeter;
        const add = () => {
          if (disabled) return;
          dispatch(kind === 'meter' ? { type: 'add_meter' } : { type: 'add', items: [kind] });
        };
        return (
          <group key={kind} position={[(index % 4 - 1.5) * 0.86, y, 0.09]}>
            <group position={[0, 0.06, 0]} scale={0.48}>{model}</group>
            {active && <>
              <mesh position={[0, 0.37, 0.24]} onClick={(event) => { event.stopPropagation(); add(); }}>
                <boxGeometry args={[0.79, 0.72, 0.39]} />
                <meshBasicMaterial visible={false} />
              </mesh>
              <Html portal={labels} center position={[0, -0.022, 0.34]} zIndexRange={[8, 7]}>
                <button type="button" className="shelf-tool" aria-label={`Take ${label.toLowerCase()} from shelf`}
                  disabled={disabled} onClick={add}>{label}</button>
              </Html>
            </>}
          </group>
        );
      })}
    </group>
  );
}

function Fallback() {
  return <div className="bench-fallback">The 3D view is unavailable. Use the commands and component status to run the circuit.</div>;
}

class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Fallback /> : this.props.children; }
}

export function BenchScene({ bench, readings, meterDisplay, dispatch }: {
  bench: PlayableBench; readings: ReadonlyMap<string, Reading>; meterDisplay: string; dispatch: (action: BenchAction) => void;
}) {
  const [lost, setLost] = useState(false);
  const shelfLabels = useRef<HTMLDivElement>(null!);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <div className="bench-scene" data-view={bench.view} data-location={bench.location}>
      <div ref={shelfLabels} className="shelf-labels" />
      <CanvasBoundary>
        {lost ? <Fallback /> : (
          <Canvas shadows dpr={[1, 1.6]} camera={{ fov: 46, near: 0.08, far: 38 }}
            aria-label="Interactive 3D circuit workbench" fallback={<Fallback />}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener('webglcontextlost', () => setLost(true), { once: true });
            }}>
            <CameraRig view={bench.view} location={bench.location} />
            <Workshop />
            <ToolShelf active={bench.location === 'shelf'} hasMeter={Boolean(bench.meter)} dispatch={dispatch} labels={shelfLabels} />
            {bench.circuit.parts.map((part, slot) => (
              <Fixture key={part.id} part={part} slot={slot} reading={readings.get(part.id)} overlays={bench.overlays}
                inspected={bench.location === 'bench' && bench.inspectedPartId === part.id}
                selecting={Boolean(bench.selected || bench.meter?.selected)} reduceMotion={reduceMotion} dispatch={dispatch} />
            ))}
            {bench.circuit.wires.map((wire, slot) =>
              <Cable key={wire.id} wire={wire} slot={slot} bench={bench} dispatch={dispatch} />)}
            <Multimeter bench={bench} display={meterDisplay} />
          </Canvas>
        )}
      </CanvasBoundary>
    </div>
  );
}
