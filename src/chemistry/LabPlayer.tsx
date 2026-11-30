import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { Euler, Matrix4, Vector3 } from 'three';
import type { Group, PerspectiveCamera } from 'three';

export type BottleSlot = [number, number, number];
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

export function LabPlayer({ narrow, slots, tags, resetView, touchKeys }: {
  narrow: boolean;
  slots: BottleSlot[];
  tags: RefObject<(HTMLButtonElement | null)[]>;
  resetView: number;
  touchKeys: RefObject<Set<string>>;
}) {
  const { camera, gl, size } = useThree();
  const keys = useRef(new Set<string>());
  const angles = useRef(new Euler(0, 0, 0, 'YXZ'));
  const projection = useRef({ camera: new Matrix4(), lens: new Matrix4(), point: new Vector3(), dirty: true });

  useLayoutEffect(() => {
    const lens = camera as PerspectiveCamera;
    lens.fov = narrow ? 42 : 32;
    lens.position.set(0, narrow ? 2.2 : 1.95, narrow ? 9.45 : 7.8);
    lens.lookAt(0, narrow ? 0.07 : -0.25, 0);
    angles.current.setFromQuaternion(lens.quaternion, 'YXZ');
    lens.updateProjectionMatrix();
    projection.current.dirty = true;
  }, [camera, narrow, resetView]);

  useEffect(() => {
    const surface = gl.domElement;
    surface.tabIndex = 0;
    surface.setAttribute('aria-label', 'First-person lab. Drag to look. Move with W, A, S, D or arrow keys.');
    let pointer: { id: number; x: number; y: number; distance: number } | undefined;

    function keyDown(event: KeyboardEvent) {
      if (!movementKeys.has(event.code)) return;
      event.preventDefault();
      keys.current.add(event.code);
    }
    function keyUp(event: KeyboardEvent) {
      keys.current.delete(event.code);
    }
    function stop() {
      keys.current.clear();
      pointer = undefined;
    }
    function pointerDown(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0) return;
      surface.focus({ preventScroll: true });
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0 };
    }
    function pointerMove(event: PointerEvent) {
      if (!pointer || pointer.id !== event.pointerId) return;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      pointer.distance += Math.hypot(dx, dy);
      if (pointer.distance > 4) {
        angles.current.y -= dx * 0.004;
        angles.current.x = Math.max(-1.05, Math.min(0.68, angles.current.x - dy * 0.004));
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    }
    function pointerUp(event: PointerEvent) {
      if (pointer?.id === event.pointerId) pointer = undefined;
    }

    surface.addEventListener('keydown', keyDown);
    surface.addEventListener('blur', stop);
    surface.addEventListener('pointerdown', pointerDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('pointermove', pointerMove);
    window.addEventListener('pointerup', pointerUp);
    window.addEventListener('pointercancel', pointerUp);
    window.addEventListener('blur', stop);
    return () => {
      surface.removeEventListener('keydown', keyDown);
      surface.removeEventListener('blur', stop);
      surface.removeEventListener('pointerdown', pointerDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('pointermove', pointerMove);
      window.removeEventListener('pointerup', pointerUp);
      window.removeEventListener('pointercancel', pointerUp);
      window.removeEventListener('blur', stop);
    };
  }, [gl]);

  useFrame((_, delta) => {
    const facing = angles.current;
    camera.quaternion.setFromEuler(facing);
    const down = (key: string, arrow: string) => keys.current.has(key) || keys.current.has(arrow) || touchKeys.current.has(key);
    const forward = Number(down('KeyW', 'ArrowUp')) - Number(down('KeyS', 'ArrowDown'));
    const right = Number(down('KeyD', 'ArrowRight')) - Number(down('KeyA', 'ArrowLeft'));
    if (forward || right) {
      const pace = Math.min(delta, 0.05) * 3.3 / Math.hypot(forward, right);
      const x = camera.position.x + (right * Math.cos(facing.y) - forward * Math.sin(facing.y)) * pace;
      const z = camera.position.z - (forward * Math.cos(facing.y) + right * Math.sin(facing.y)) * pace;
      camera.position.x = Math.max(-5.2, Math.min(5.2, x));
      camera.position.z = Math.max(2.35, Math.min(13.25, z));
    }
    camera.updateMatrixWorld();

    const previous = projection.current;
    if (!previous.dirty && previous.camera.equals(camera.matrixWorld) && previous.lens.equals(camera.projectionMatrix)) return;
    previous.dirty = false;
    previous.camera.copy(camera.matrixWorld);
    previous.lens.copy(camera.projectionMatrix);
    slots.forEach(([x, y, z], index) => {
      const label = tags.current[index];
      if (!label) return;
      const point = previous.point.set(x, y - 0.13, z + 0.27).project(camera);
      const shown = point.z >= -1 && point.z <= 1 && Math.abs(point.x) < 0.97 && Math.abs(point.y) < 0.96;
      label.style.visibility = shown ? 'visible' : 'hidden';
      label.style.left = `${(point.x + 1) * 50}%`;
      label.style.top = `${(1 - point.y) * 50}%`;
    });
  }, -1);

  useLayoutEffect(() => { projection.current.dirty = true; }, [size.width, size.height]);
  return null;
}

export function LabGlove({ side = 1, gripping = false }: { side?: number; gripping?: boolean }) {
  return (
    <group scale={[side, 1, 1]}>
      <mesh position={[0, -0.13, 0.015]}>
        <capsuleGeometry args={[0.062, 0.18, 5, 12]} />
        <meshStandardMaterial color="#253a42" roughness={0.78} />
      </mesh>
      <mesh position={[0, -0.012, 0]}>
        <cylinderGeometry args={[0.069, 0.066, 0.05, 12]} />
        <meshStandardMaterial color="#4b928e" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.052, -0.012]} scale={[1, 1.17, 0.62]}>
        <sphereGeometry args={[0.075, 16, 12]} />
        <meshStandardMaterial color="#75b9a9" roughness={0.4} />
      </mesh>
      {[0.055, 0.076, 0.072, 0.054].map((length, index) => (
        <mesh key={index} position={[(index - 1.5) * 0.03, 0.12 + length / 4, gripping ? -0.036 : -0.016]}
          rotation={[gripping ? -0.77 : -0.18, 0, (1.5 - index) * 0.08]}>
          <capsuleGeometry args={[0.016, length, 4, 8]} />
          <meshStandardMaterial color="#87c5b5" roughness={0.44} />
        </mesh>
      ))}
      <mesh position={[-0.067, 0.055, 0.01]} rotation={[-0.2, 0, 0.68]}>
        <capsuleGeometry args={[0.019, 0.055, 4, 8]} />
        <meshStandardMaterial color="#77b9ab" roughness={0.44} />
      </mesh>
    </group>
  );
}

export function PlayerHands({ narrow, carrying }: { narrow: boolean; carrying: boolean }) {
  const { camera, size } = useThree();
  const rig = useRef<Group>(null);
  const pose = useRef(new Vector3());
  const offset = useRef(new Vector3());
  useFrame(({ clock }) => {
    if (!rig.current) return;
    const width = Math.min(0.59, (size.width / size.height) * (narrow ? 0.26 : 0.19));
    const height = narrow ? -0.345 : -0.255;
    const sway = Math.sin(clock.elapsedTime * 1.8) * 0.005;
    rig.current.position.copy(camera.position);
    rig.current.quaternion.copy(camera.quaternion);
    const left = rig.current.children[0];
    const right = rig.current.children[1];
    left.position.copy(pose.current.set(-width, height + sway, -0.97));
    right.position.copy(offset.current.set(width, height - sway - (carrying ? 0.21 : 0), -0.97));
  });
  return (
    <group ref={rig}>
      <group rotation={[-0.48, 0.28, -0.65]}><LabGlove /></group>
      <group rotation={[-0.48, -0.28, 0.65]}><LabGlove side={-1} /></group>
    </group>
  );
}
