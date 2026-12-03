const outputPath = '/output/intro-outro';
const outputSuffix = '#tiktok.studio';

export const introOutroOutputPath = outputPath + outputSuffix;

export function introOutroOutputMatch(pathname) {
  return pathname.replace(/\/+$/, '') === outputPath;
}

export function introOutroOutputURL(base) {
  const url = new URL(outputPath + outputSuffix, base);
  if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) url.hostname = '127.0.0.1';
  return url.href;
}
