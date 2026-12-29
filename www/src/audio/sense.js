// Turning readings from the planet into something between 0 and 1.
export const n = (v, other = 0) => (Number.isFinite(v) ? v : other);
export const ramp = (v, a, b) => Math.min(1, Math.max(0, (n(v, a) - a) / (b - a)));
