import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../web/src/components/viewer-counter-studio.jsx', import.meta.url), 'utf8');

test('viewer counter studio holds the required UI contract', () => {
  assert.match(source, /export function ViewerCounterOutput/);
  assert.match(source, /useStudio\('viewerCounter'\)/);
  assert.doesNotMatch(source, /useStudio\('viewer-counter'\)/);
  assert.match(source, /export function ViewerCounterBoard/);
  assert.match(source, /export function ViewerCounterStudio/);
  assert.match(source, /<ModuleHeader module="viewerCounter"/);
  assert.match(source, /<ModuleTourButton module="viewerCounter"\/>/);
  assert.match(source, /<OutputLinks/);
  assert.doesNotMatch(source, /navigator\.clipboard/);
  assert.match(source, /<SocialPlatformIcon platform=\{entry\.id\} size=\{config\.iconSize\}\/>/);
  assert.match(source, /viewer-counter-label-/);
  assert.match(source, /data-text-effect=\{config\.textEffect \|\| 'solid'\}/);
  assert.match(source, /<NotificationFontResource family=\{config\.fontFamily\}\/>/);
  assert.match(source, /<TypographyPicker[\s\S]*?fonts=\{fonts\}/);
  assert.match(source, /<TextEffectSettings settings=\{merged\}/);
  assert.match(source, /<WidgetCssEditor/);
  // Vista previa igual que Top likes: AutoFitPreview y toggle «Ver ejemplo» en la cabecera.
  assert.match(source, /<AutoFitPreview width=\{Math\.min\(previewWidth, 900\)\} className="viewer-counter-preview">/);
  assert.doesNotMatch(source, /ViewerCounterPreview/);
  assert.match(source, /label="Ver ejemplo"/);
  assert.match(source, /key=\{demo \? 'demo' : 'live'\}/);
  // Selector de plataformas del usuario y fila con un item por plataforma.
  assert.match(source, /viewer-counter-platforms-grid/);
  assert.match(source, /viewerCounterPlatforms\.map\(id =>/);
  assert.match(source, /togglePlatform/);
  assert.match(source, /platforms=\{visiblePlatforms\}/);
  // Color real de cada plataforma siempre en el icono, sin interruptor y sin teñir el número.
  assert.match(source, /viewerCounterPlatformColors\[entry\.id\]/);
  assert.doesNotMatch(source, /brandColors/);
  assert.doesNotMatch(source, /'--sb-fx-1': brand/);
  assert.doesNotMatch(source, /Color del icono/);
  assert.match(source, /viewerCounterDirections\.map/);
  assert.match(source, /viewer-counter-dir-/);
  // Apariencia: tarjetas de color y controles deslizantes con la jerarquía del estándar.
  assert.match(source, /<ModuleIntro/);
  assert.match(source, /<OverlayColors settings=\{merged\}/);
  assert.match(source, /<ColorField label="Color del número"/);
  assert.match(source, /<RangeField/);
  assert.match(source, /<SwitchList>/);
  assert.match(source, /viewerCounterAnimations\.map/);
  assert.match(source, /viewer-counter-animation-grid/);
  assert.match(source, /animation=\{config\.numberAnimation \|\| 'pop'\}/);
  assert.match(source, /<ViewerCount/);
  // Ejemplo animado en un archivo motion, como en los demás módulos.
  assert.match(source, /from '\.\/viewer-counter-motion'/);
  assert.match(source, /useViewerDemo\(demo, viewerCounterSample\(visiblePlatforms, merged\)\)/);
  assert.match(source, /viewersByPlatform=\{demo \? previewByPlatform : realByPlatform\}/);
});

test('viewer counter motion module provides the animated example like the other widgets', () => {
  const motion = fs.readFileSync(new URL('../web/src/components/viewer-counter-motion.jsx', import.meta.url), 'utf8');
  assert.match(motion, /export const viewerSample = \{/);
  assert.match(motion, /export function viewerCounterSample\(/);
  assert.match(motion, /export function useViewerDemo\(active, initial\)/);
  assert.match(motion, /setInterval\(/);
  assert.match(motion, /clearInterval\(timer\)/);
  // Número animado: varias animaciones (contar, salto, odómetro, voltear, deslizar).
  assert.match(motion, /export function ViewerCount\(/);
  assert.match(motion, /requestAnimationFrame\(/);
  assert.match(motion, /is-bumping/);
  assert.match(motion, /function OdometerNumber\(/);
  assert.match(motion, /viewer-counter-reel-track/);
  assert.match(motion, /mode === 'odometer'/);
  // La salida siempre muestra el ejemplo animado mientras no haya datos reales.
  assert.match(source, /const preview = !hasReal;/);
  assert.match(source, /const outputRows = useViewerDemo\(preview, viewerCounterSample\(tool\?\.platforms, config\)\)/);
  // La salida se ancla siempre en la esquina superior izquierda.
  assert.match(source, /<div className="viewer-counter-stage top-left">/);
  assert.doesNotMatch(source, /viewer-counter-live-card|viewerCounter-live|Espectadores ahora/);
  const css = fs.readFileSync(new URL('../web/src/components/viewer-counter.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /viewer-counter-preview-stage/);
  assert.match(css, /\.viewer-counter-preview\s*\{[^}]*min-height:\s*220px/);
  // La vista previa acompaña al scroll como el resto de monitores del editor.
  assert.doesNotMatch(css, /\.viewer-counter-editor\.editor-workspace \.viewer-counter-monitor\s*\{[^}]*position:\s*static/);
  // Fila o columna y animación del número.
  assert.match(css, /\.viewer-counter-board\.viewer-counter-dir-row\s*\{[^}]*flex-direction:\s*row/);
  assert.match(css, /\.viewer-counter-board\.viewer-counter-dir-column\s*\{[^}]*flex-direction:\s*column/);
  assert.match(css, /\.viewer-counter-value\.is-bumping\s*\{[^}]*animation:\s*viewer-counter-bump/);
  assert.match(css, /@keyframes viewer-counter-bump/);
  assert.match(css, /@keyframes viewer-counter-flip/);
  assert.match(css, /@keyframes viewer-counter-slide/);
  assert.match(css, /\.viewer-counter-reel-track\s*\{[^}]*transition:\s*transform/);
  assert.match(css, /\.viewer-counter-board\.viewer-counter-shadow\[data-text-effect="solid"\] \.viewer-counter-value\.has-odometer\s*\{[^}]*text-shadow:\s*none/);
  assert.match(css, /\.viewer-counter-board\.viewer-counter-shadow\[data-text-effect="solid"\] \.viewer-counter-value\.has-odometer\s*\{[^}]*filter:\s*drop-shadow/);
  assert.match(css, /\.viewer-counter-animation-grid/);
  // Las medidas ya no usan rejillas auto-fit locales; se reutilizan los componentes compartidos.
  assert.doesNotMatch(css, /\.viewer-counter-colors-row/);
  assert.doesNotMatch(css, /\.viewer-counter-style-row/);
  assert.doesNotMatch(source, /type="color"/);
  // Color real solo en el icono.
  assert.match(css, /\.viewer-counter-item\[data-platform="tiktok"\] \.viewer-counter-icon\s*\{[^}]*#25f4ee/);
  assert.match(css, /\.viewer-counter-item\[data-platform="twitch"\] \.viewer-counter-icon\s*\{[^}]*#9146ff/);
  assert.doesNotMatch(css, /viewer-counter-value\.is-brand/);
});

test('viewer counter lays icons in a row with each number around its own icon (grid areas, not absolute)', () => {
  const css = fs.readFileSync(new URL('../web/src/components/viewer-counter.css', import.meta.url), 'utf8');
  assert.match(css, /\.viewer-counter-board\s*\{[^}]*flex-direction:\s*row/);
  assert.match(css, /\.viewer-counter-item\s*\{[^}]*display:\s*grid/);
  assert.match(css, /grid-template-areas:\s*"num" "icon"/);
  assert.match(css, /grid-template-areas:\s*"icon" "num"/);
  assert.match(css, /grid-template-areas:\s*"num icon"/);
  assert.match(css, /grid-template-areas:\s*"icon num"/);
  assert.match(css, /\.viewer-counter-icon\s*\{[^}]*grid-area:\s*icon/);
  assert.match(css, /\.viewer-counter-value\s*\{[^}]*grid-area:\s*num/);
  // El número no debe volver a posicionarse en absoluto ni el board apilarse en columna.
  assert.doesNotMatch(css, /\.viewer-counter-value\s*\{[^}]*position:\s*absolute/);
  assert.doesNotMatch(css, /\.viewer-counter-board\s*\{[^}]*flex-direction:\s*column/);
  assert.doesNotMatch(css, /--counter-space/);
});

test('viewer counter config exposes selectable platforms and number positions around each icon', async () => {
  const config = await import('../modules/viewer-counter/config.js');
  assert.deepEqual(config.viewerCounterPositions.map(([id]) => id), ['top', 'bottom', 'left', 'right']);
  assert.deepEqual(config.viewerCounterPlatforms, ['tiktok', 'twitch']);
  assert.deepEqual(config.viewerCounterPlatformNames, { tiktok: 'TikTok', twitch: 'Twitch' });
  assert.deepEqual(config.viewerCounterPlatformColors, { tiktok: '#25f4ee', twitch: '#9146ff' });
  assert.deepEqual(config.defaultViewerCounter.platforms, ['tiktok', 'twitch']);
  assert.deepEqual(config.viewerCounterDirections, [['row', 'Fila'], ['column', 'Columna']]);
  assert.deepEqual(config.viewerCounterAnimations.map(([id]) => id), ['none', 'count', 'pop', 'odometer', 'flip', 'slide']);
  assert.equal(config.defaultViewerCounter.direction, 'row');
  assert.equal(config.defaultViewerCounter.numberAnimation, 'pop');
  assert.equal(config.defaultViewerCounter.iconSize, 96);
  assert.equal(config.defaultViewerCounter.color, '#ffffff');
  assert.equal(config.defaultViewerCounter.labelPosition, 'right');
  assert.equal(config.defaultViewerCounter.position, 'top-left');
  assert.equal(config.viewerCounterOutputPath, '/?viewer-counter-output=1#tiktok.studio');
});

test('viewer counter lives in the rankings family', async () => {
  const families = fs.readFileSync(new URL('../web/src/lib/module-families.js', import.meta.url), 'utf8');
  assert.match(families, /id: 'rankings'.*'viewerCounter'/);
  assert.doesNotMatch(families, /id: 'scenes'.*'viewerCounter'/);
});
