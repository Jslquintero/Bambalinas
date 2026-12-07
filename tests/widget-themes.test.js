import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyActivityWidgetTheme,
  applySimpleWidgetTheme,
  applySocialWidgetTheme,
  applySpotifyWidgetTheme,
  createWidgetTheme,
  parseWidgetTheme,
  riotThemePatch,
  validateWidgetTheme,
  widgetThemeAppearance,
  widgetThemeFileName,
} from '../shared/widget-themes.js';
import { defaultActivity } from '../modules/activity/config.js';
import { defaultLikes } from '../modules/likes/config.js';
import { defaultSocial } from '../modules/social/config.js';
import { appearanceDefaults } from '../shared/spotify.js';

const css = '.widget-board { color: red; }';
const widgetStyles = [
  ['activity', 'default'],
  ['likes', 'classic'],
  ['gifters', 'classic'],
  ['auction', 'classic'],
  ['banners', 'corporate'],
  ['social', 'clean'],
  ['spotify', 'compact'],
  ['riot', 'original'],
];

test('widget themes use one format for every CSS-enabled widget', () => {
  for (const [widget, style] of widgetStyles) {
    const theme = createWidgetTheme({ widget, style, name: 'Tema de prueba', css });
    assert.equal(theme.format, 'bambalinas-widget-theme');
    assert.equal(theme.version, 1);
    assert.equal(theme.widget, widget);
    assert.equal(theme.style, style);
    assert.equal(theme.css, css);
    assert.equal(theme.name, 'Tema de prueba');
    assert.deepEqual(validateWidgetTheme(theme, { expectedWidget: widget }), theme);
  }
});

test('widget themes import JSON with BOM and raw CSS files', () => {
  const theme = createWidgetTheme({ widget: 'likes', style: 'classic', name: 'Neón', css });
  const imported = parseWidgetTheme('\uFEFF' + JSON.stringify(theme), { widget: 'likes', style: 'classic', name: 'archivo' });
  assert.equal(imported.name, 'Neón');
  assert.equal(imported.css, css);
  const raw = parseWidgetTheme(css, { widget: 'likes', style: 'classic', name: 'CSS suelto' });
  assert.equal(raw.widget, 'likes');
  assert.equal(raw.name, 'CSS suelto');
  assert.equal(raw.style, 'classic');
  assert.deepEqual(raw.appearance, { style: 'classic' });
});

test('widget themes reject incompatible files before applying anything', () => {
  const theme = createWidgetTheme({ widget: 'likes', style: 'classic', name: 'Tema', css });
  assert.throws(() => validateWidgetTheme(theme, { expectedWidget: 'spotify' }), /Top likes/);
  assert.throws(() => validateWidgetTheme({ ...theme, version: 2 }, { expectedWidget: 'likes' }), /versión/i);
  assert.throws(() => validateWidgetTheme({ ...theme, widget: 'desconocido' }), /desconocido/i);
  assert.throws(() => validateWidgetTheme({ ...theme, css: '.likes-board {' }, { expectedWidget: 'likes' }), /CSS/i);
  assert.throws(() => validateWidgetTheme({ ...theme, appearance: { ads: [] } }, { expectedWidget: 'likes' }), /no compatible/i);
  assert.throws(() => validateWidgetTheme({ ...theme, appearance: { style: 'cards' } }, { expectedWidget: 'likes' }), /no coincide/i);
  assert.throws(() => parseWidgetTheme('{ roto', { widget: 'likes' }), /JSON/i);
});

test('legacy RGB reflection themes migrate to the prism text effect', () => {
  const theme = createWidgetTheme({ widget: 'likes', style: 'classic', name: 'Viejo RGB', css, appearance: { style: 'classic', rgbNames: true } });
  assert.equal(theme.appearance.textEffect, 'prism');
  assert.equal(theme.appearance.rgbNames, undefined);
});

test('widget theme file names are readable and safe', () => {
  const theme = createWidgetTheme({ widget: 'likes', style: 'classic', name: 'Neón rosa / edición 2', css });
  assert.equal(widgetThemeFileName(theme), 'likes-classic-neon-rosa-edicion-2.bmtheme.json');
});

test('widget themes accept the previous Stream Buddy format', () => {
  const theme = createWidgetTheme({ widget: 'likes', style: 'classic', name: 'Tema', css });
  const legacy = { ...theme, format: 'stream-buddy-widget-theme' };
  assert.deepEqual(validateWidgetTheme(legacy, { expectedWidget: 'likes' }), theme);
});

test('appearance only includes visual settings and never content or accounts', () => {
  const appearance = widgetThemeAppearance('likes', {
    ...defaultLikes,
    title: 'Mi título privado',
    ads: [{ id: 'anuncio' }],
    customCss: '.private {}',
  });
  assert.equal(appearance.width, defaultLikes.width);
  assert.equal(appearance.customCss, undefined);
  assert.equal(appearance.title, undefined);
  assert.equal(appearance.ads, undefined);
});

test('activity themes apply appearance and CSS while preserving the feed content', () => {
  const current = { ...defaultActivity, title: 'Mi actividad', placeholder: 'Esperando…', background: '#000000', fontSize: 14 };
  const theme = createWidgetTheme({
    widget: 'activity', style: 'default', name: 'Cálido', css,
    appearance: widgetThemeAppearance('activity', { ...current, background: '#112233', fontSize: 20, showTime: true, timeFormat: '12', showPlatform: false }),
  });
  const next = applyActivityWidgetTheme(current, theme);
  assert.equal(next.title, 'Mi actividad');
  assert.equal(next.placeholder, 'Esperando…');
  assert.equal(next.background, '#112233');
  assert.equal(next.fontSize, 20);
  assert.equal(next.showTime, true);
  assert.equal(next.showPlatform, false);
  assert.equal(next.timeFormat, '12');
  assert.equal(next.customCss, css);
  assert.equal(next.cssEnabled, true);
});

test('simple widget themes apply CSS, style and appearance but preserve content', () => {
  const current = { ...defaultLikes, title: 'Mi top', limit: 7, customCss: '.old {}', cssEnabled: false };
  const theme = createWidgetTheme({
    widget: 'likes', style: 'cards', name: 'Tarjetas', css,
    appearance: widgetThemeAppearance('likes', { ...current, style: 'cards', width: 380, showTitle: false }),
  });
  const next = applySimpleWidgetTheme('likes', current, theme);
  assert.equal(next.title, 'Mi top');
  assert.equal(next.limit, 7);
  assert.equal(next.style, 'cards');
  assert.equal(next.width, 380);
  assert.equal(next.showTitle, false);
  assert.equal(next.customCss, css);
  assert.equal(next.cssEnabled, true);
});

test('spotify themes update only the selected player style', () => {
  const current = { ...appearanceDefaults, customCss: { compact: '.compact {}', gallery: '.old {}' } };
  const theme = createWidgetTheme({
    widget: 'spotify', style: 'gallery', name: 'Galería', css,
    appearance: widgetThemeAppearance('spotify', { ...current, playerStyle: 'gallery', coverStyle: 'vinyl' }),
  });
  const next = applySpotifyWidgetTheme(current, theme);
  assert.equal(next.playerStyle, 'gallery');
  assert.equal(next.coverStyle, 'vinyl');
  assert.equal(next.customCss.compact, '.compact {}');
  assert.equal(next.customCss.gallery, css);
  assert.equal(next.cssEnabled, true);
});

test('social themes apply to one channel and preserve the other channels', () => {
  const current = structuredClone(defaultSocial);
  const before = current.channels.find(channel => channel.id === 'instagram');
  const theme = createWidgetTheme({
    widget: 'social', style: 'neon', name: 'Neón', css,
    appearance: widgetThemeAppearance('social', { ...current, style: 'neon', width: 500, layout: 'slim' }),
  });
  const next = applySocialWidgetTheme(current, 'instagram', theme);
  const instagram = next.channels.find(channel => channel.id === 'instagram');
  assert.equal(instagram.design.style, 'neon');
  assert.equal(instagram.design.width, 500);
  assert.equal(instagram.layout, 'slim');
  assert.equal(instagram.design.customCss.neon, css);
  assert.equal(instagram.design.cssEnabled, true);
  assert.deepEqual(next.channels.find(channel => channel.id === 'tiktok'), current.channels.find(channel => channel.id === 'tiktok'));
});

test('riot themes become a complete stylesheet patch', () => {
  const theme = createWidgetTheme({
    widget: 'riot', style: 'aurora', name: 'Aurora', css,
    appearance: { format: 'vertical', visibleStats: ['kda', 'winrate'], historyLimit: 10, championIcons: false },
  });
  assert.deepEqual(riotThemePatch(theme), {
    theme: 'aurora',
    format: 'vertical',
    visibleStats: ['kda', 'winrate'],
    historyLimit: 10,
    championIcons: false,
    stylesheet: css,
    cssEnabled: true,
  });
});

test('banner themes respect the 4 000 character limit', () => {
  assert.throws(() => createWidgetTheme({ widget: 'banners', style: 'corporate', name: 'Largo', css: 'x'.repeat(4001) }), /4/);
});
