import {
  calculateProjectile,
  EARTH_GRAVITY,
  MOON_GRAVITY,
} from '../physics/projectile.ts';

export const BALL_PRESETS = {
  tennis: { name: 'Tennis ball', massGrams: 60, color: '#d4ef53' },
  cricket: { name: 'Cricket ball', massGrams: 160, color: '#c52b49' },
  football: { name: 'Football', massGrams: 450, color: '#f6f4ed' },
} as const;

export type BallId = keyof typeof BALL_PRESETS;

export const WORLDS = [
  { name: 'Earth', gravity: EARTH_GRAVITY, color: '#78baff', dashed: false },
  { name: 'Moon', gravity: MOON_GRAVITY, color: '#ffcc74', dashed: true },
] as const;

export function compareWorlds(speed: number, angleDegrees: number, ball: BallId) {
  const massKg = BALL_PRESETS[ball].massGrams / 1000;

  return WORLDS.map((world) => ({
    ...world,
    flight: calculateProjectile({ speed, angleDegrees, gravity: world.gravity }),
    weightNewtons: massKg * world.gravity,
  }));
}

export type WorldResult = ReturnType<typeof compareWorlds>[number];

export function advancePlayback(elapsed: number, seconds: number, rate: number, duration: number) {
  return Math.min(duration, elapsed + seconds * rate);
}
