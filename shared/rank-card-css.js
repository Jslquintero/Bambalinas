import parse from 'postcss/lib/parse';
import { validateThemeCSS } from './custom-themes.js';

export const rankStylesheetLimit = 48000;
export const validateRankStylesheet = css => validateThemeCSS(css, { maxLength:rankStylesheetLimit, allowLayers:true });

export function rankStylesheet(output, base) {
  if (typeof output?.stylesheet === 'string') return output.stylesheet;
  if (!output?.customCss) return base;
  const overrides = parse(output.customCss);
  overrides.walkRules(rule => {
    rule.selector = rule.selector.replace(/\.riot-([\w-]+)/g, (_, name) => '.rank-' + (name === 'rank' ? 'card' : name));
  });
  return '@layer rankBase {\n' + base + '}\n\n' + overrides;
}
