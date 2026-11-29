import { backgroundFields } from '../../../shared/layout.js';

// Resize each axis around the opposite edge. Moving leaves automatic dimensions intact.
export function transformBackground(bounds, handle, dx, dy, step = 1) {
  const patch = {};
  const snap = value => Math.round(value / step) * step;
  for (const [axis, size, near, far, delta] of [
    ['x', 'width', 'w', 'e', dx], ['y', 'height', 'n', 's', dy],
  ]) {
    if (!delta) continue;
    const start = bounds[axis], end = start + bounds[size];
    const position = backgroundFields.find(field => field.key === axis);
    const dimension = backgroundFields.find(field => field.key === size);
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    if (handle === 'move') {
      patch[axis] = clamp(snap(start + delta), position.min, position.max);
    } else if (handle.includes(near)) {
      patch[axis] = clamp(snap(start + delta), Math.max(position.min, end - dimension.max), Math.min(position.max, end - dimension.min));
      patch[size] = end - patch[axis];
    } else if (handle.includes(far)) {
      patch[size] = clamp(snap(end + delta) - start, dimension.min, dimension.max);
    }
  }
  return patch;
}
