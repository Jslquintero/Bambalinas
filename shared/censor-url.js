const outputPath = '/output/censor';
const outputSuffix = '#tiktok.studio';

export const censorOutputPath = outputPath + outputSuffix;

export function censorOutputMatch(pathname) {
  return pathname.replace(/\/+$/, '') === outputPath;
}

export function censorOutputURL(base) {
  const url = new URL(outputPath + outputSuffix, base);
  if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) url.hostname = '127.0.0.1';
  return url.href;
}
