export const EARTH_GRAVITY = 9.81;
export const MOON_GRAVITY = 1.62;

export type LaunchParameters = {
  speed: number;
  angleDegrees: number;
  gravity: number;
};

export type FlightPosition = {
  x: number;
  y: number;
};

export type ProjectileFlight = {
  flightTime: number;
  range: number;
  peakHeight: number;
  positionAt: (elapsedSeconds: number) => FlightPosition;
};

/** SI units, level ground, constant gravity and no air resistance. */
export function calculateProjectile({
  speed,
  angleDegrees,
  gravity,
}: LaunchParameters): ProjectileFlight {
  if (!Number.isFinite(speed) || speed < 0) {
    throw new RangeError('Launch speed must be finite and non-negative.');
  }
  if (!Number.isFinite(angleDegrees) || angleDegrees < 0 || angleDegrees > 90) {
    throw new RangeError('Launch angle must be between 0 and 90 degrees.');
  }
  if (!Number.isFinite(gravity) || gravity <= 0) {
    throw new RangeError('Gravity must be finite and positive.');
  }

  const angleRadians = angleDegrees * (Math.PI / 180);
  // A vertical shot has exactly zero horizontal speed.
  const horizontalSpeed = angleDegrees === 90 ? 0 : speed * Math.cos(angleRadians);
  const verticalSpeed = speed * Math.sin(angleRadians);
  const timeToPeak = verticalSpeed / gravity;
  const flightTime = 2 * timeToPeak;
  const range = horizontalSpeed * flightTime;
  const peakHeight = (verticalSpeed / 2) * timeToPeak;

  if (![flightTime, range, peakHeight].every(Number.isFinite)) {
    throw new RangeError('Launch parameters exceed the numeric range of this model.');
  }

  return {
    flightTime,
    range,
    peakHeight,
    positionAt(elapsedSeconds) {
      if (!Number.isFinite(elapsedSeconds)) {
        throw new RangeError('Elapsed time must be finite.');
      }
      if (elapsedSeconds <= 0) {
        return { x: 0, y: 0 };
      }
      if (elapsedSeconds >= flightTime) {
        return { x: range, y: 0 };
      }

      // Factored form of v_y·t − g·t²/2 avoids cancellation near landing.
      return {
        x: horizontalSpeed * elapsedSeconds,
        y: ((gravity / 2) * (flightTime - elapsedSeconds)) * elapsedSeconds,
      };
    },
  };
}
