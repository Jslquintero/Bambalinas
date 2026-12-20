export const maxLineAngle = 360;

export function normalizeLineAngle(value) {
  const angle = Number.isFinite(value) ? value : 0;
  return ((angle % maxLineAngle) + maxLineAngle) % maxLineAngle;
}

// Devuelve el semiancho y semialto en píxeles de la cuerda que pasa por el centro
// de la caja con el ángulo indicado (0° horizontal, 90° vertical, sentido horario).
export function lineChord(angle, width, height) {
  const radians = normalizeLineAngle(angle) * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const maxX = Math.abs(cos) < 1e-9 ? Infinity : width / Math.abs(cos);
  const maxY = Math.abs(sin) < 1e-9 ? Infinity : height / Math.abs(sin);
  const length = Math.min(maxX, maxY);
  return { dx: cos * length / 2, dy: sin * length / 2 };
}
