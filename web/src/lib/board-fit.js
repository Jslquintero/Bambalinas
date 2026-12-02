export function fitFontSize(baseSize, naturalHeight, availableHeight, minimum = 6) {
  if (!(naturalHeight > availableHeight)) return baseSize;
  return Math.max(minimum, baseSize * (availableHeight / Math.max(1, naturalHeight)));
}
