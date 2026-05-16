export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const inverseLerp = (a, b, value) => clamp((value - a) / (b - a));

export function distance(a, b) {
  if (!a || !b) return Infinity;
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function midpoint(a, b) {
  return {
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
    z: ((a.z || 0) + (b.z || 0)) * 0.5,
  };
}

export function smoothValue(previous, next, amount) {
  if (!previous) return next;
  return {
    x: lerp(previous.x, next.x, amount),
    y: lerp(previous.y, next.y, amount),
    z: lerp(previous.z || 0, next.z || 0, amount),
  };
}

export function normalizeLandmark(point, width, height) {
  return {
    x: (1 - point.x) * width,
    y: point.y * height,
    z: point.z || 0,
  };
}

export class Cooldown {
  constructor(times) {
    this.times = times;
    this.last = new Map();
  }

  ready(name, now = performance.now()) {
    const delay = this.times[name] ?? 1000;
    return now - (this.last.get(name) ?? -Infinity) > delay;
  }

  trigger(name, now = performance.now()) {
    this.last.set(name, now);
  }
}
