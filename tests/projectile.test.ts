import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateProjectile,
  EARTH_GRAVITY,
  MOON_GRAVITY,
} from '../src/physics/projectile.ts';

const defaultShot = { speed: 20, angleDegrees: 45 };

function assertNear(actual: number, expected: number, tolerance = 0.00001) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should be near ${expected}`);
}

test('matches reference measurements for the same shot on Earth and the Moon', () => {
  const earth = calculateProjectile({ ...defaultShot, gravity: EARTH_GRAVITY });
  const moon = calculateProjectile({ ...defaultShot, gravity: MOON_GRAVITY });

  assertNear(earth.range, 40.77472);
  assertNear(earth.flightTime, 2.88321);
  assertNear(earth.peakHeight, 10.19368);
  assertNear(moon.range, 246.91358);
  assertNear(moon.flightTime, 17.45943);
  assertNear(moon.peakHeight, 61.72840);
});

test('starts on the ground, reaches its peak halfway through, and stays at landing', () => {
  const flight = calculateProjectile({ ...defaultShot, gravity: EARTH_GRAVITY });
  const halfway = flight.positionAt(flight.flightTime / 2);

  assert.deepEqual(flight.positionAt(-1), { x: 0, y: 0 });
  assert.deepEqual(flight.positionAt(0), { x: 0, y: 0 });
  assertNear(halfway.x, flight.range / 2);
  assertNear(halfway.y, flight.peakHeight);
  assert.ok(flight.positionAt(flight.flightTime / 4).y < halfway.y);
  assert.ok(flight.positionAt((flight.flightTime * 3) / 4).y < halfway.y);
  assert.deepEqual(flight.positionAt(flight.flightTime), { x: flight.range, y: 0 });
  assert.deepEqual(flight.positionAt(20), { x: flight.range, y: 0 });
});

test('a shared clock keeps Earth at landing while the Moon is still in flight', () => {
  const earth = calculateProjectile({ ...defaultShot, gravity: EARTH_GRAVITY });
  const moon = calculateProjectile({ ...defaultShot, gravity: MOON_GRAVITY });

  assert.deepEqual(earth.positionAt(5), { x: earth.range, y: 0 });
  assert.ok(moon.positionAt(5).y > 0);
});

test('a vertical shot has zero horizontal travel throughout its flight', () => {
  const flight = calculateProjectile({ speed: 10, angleDegrees: 90, gravity: 10 });

  assert.equal(flight.flightTime, 2);
  assert.equal(flight.range, 0);
  assert.equal(flight.peakHeight, 5);
  assert.deepEqual(flight.positionAt(1), { x: 0, y: 5 });
});

test('horizontal and stationary launches from ground level land immediately', () => {
  const shots = [{ speed: 20, angleDegrees: 0 }, { speed: 0, angleDegrees: 45 }];

  for (const shot of shots) {
    const flight = calculateProjectile({ ...shot, gravity: EARTH_GRAVITY });
    assert.equal(flight.flightTime, 0);
    assert.equal(flight.peakHeight, 0);
    assert.deepEqual(flight.positionAt(1), { x: 0, y: 0 });
  }
});

test('rejects invalid launch parameters and non-finite elapsed time', () => {
  const valid = { ...defaultShot, gravity: EARTH_GRAVITY };
  const overrides = [
    { speed: -1 },
    { speed: Number.MAX_VALUE },
    { speed: Number.POSITIVE_INFINITY },
    { angleDegrees: -1 },
    { angleDegrees: 91 },
    { angleDegrees: Number.NaN },
    { gravity: 0 },
    { gravity: -1 },
    { gravity: Number.POSITIVE_INFINITY },
  ];

  for (const override of overrides) {
    assert.throws(() => calculateProjectile({ ...valid, ...override }), RangeError);
  }
  assert.throws(() => calculateProjectile(valid).positionAt(Number.NaN), RangeError);
});

test('position depends on elapsed time regardless of prior playback samples', () => {
  const flight = calculateProjectile({ ...defaultShot, gravity: MOON_GRAVITY });
  const direct = flight.positionAt(1);

  for (let frame = 0; frame < 60; frame += 1) {
    flight.positionAt(frame / 60);
  }
  assert.deepEqual(flight.positionAt(1), direct);
});
