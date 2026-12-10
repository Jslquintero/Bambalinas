import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activateTab, pause, setup, until, widget } from './spotify-ui-helpers.js';

test('Spotify output renders song, hides pauses and clears immediately on connection loss', async t => {
  const f = await setup(t, '/output/music'), page = f.window.document;
  const doc = { querySelector: selector => widget(page)?.querySelector(selector), documentElement:page.documentElement };
  await until(() => doc.querySelector('.music-title'));
  assert.equal(doc.querySelector('.music-title').textContent, 'Canción de prueba');
  assert.ok(doc.documentElement.classList.contains('spotify-output')); assert.equal(doc.querySelector('.sidebar'), null);
  f.spotify.playback.playing = false; await f.publish(); await until(() => !doc.querySelector('.music-now'));
  f.spotify.config.hideWhenPaused = false; await f.publish(); await until(() => doc.querySelector('.music-now'));
  assert.ok(doc.querySelector('.music-now'));
  f.getStream().onerror(); await pause(); await until(() => !doc.querySelector('.music-now'));
  assert.equal(doc.querySelector('.music-now'), null);
  await f.publish(); await until(() => doc.querySelector('.music-now'));
  assert.ok(doc.querySelector('.music-now'));
  f.spotify.error = 'Sin conexión con Spotify'; await f.publish(); await until(() => !doc.querySelector('.music-now'));
  assert.equal(doc.querySelector('.music-now'), null);
  f.spotify.error = ''; f.spotify.playback = null; await f.publish(); await until(() => !doc.querySelector('.music-now'));
  assert.equal(doc.querySelector('.music-now'), null);
});

for (const source of ['aimp', 'windows']) test(`Local output shows artwork without naming the ${source} source`, async t => {
  const f = await setup(t, '/output/music', 'local');
  f.spotify.playback.source = source;
  f.spotify.playback.image = 'data:image/png;base64,aGVsbG8=';
  await f.publish();
  await until(() => widget(f.window.document)?.querySelector('img.music-cover')?.getAttribute('src') === f.spotify.playback.image);
  const output = widget(f.window.document);
  assert.doesNotMatch(output.querySelector('.music-now').textContent, /AIMP|Spotify|Windows/i);
  assert.equal(output.querySelector('.music-title').tagName, 'SPAN');
  assert.equal(output.querySelector('img.music-cover').getAttribute('src'), f.spotify.playback.image);
});

test('Spotify vertical design previews, autosaves and uses a portrait canvas in the output', async t => {
  const panel = await setup(t, '/music'), doc = panel.window.document;
  const vertical = [...doc.querySelectorAll('button')].find(button => button.textContent === 'Vertical');
  assert.ok(vertical);
  vertical.click();
  await until(() => widget(doc)?.querySelector('.player-vertical'));
  assert.equal(vertical.getAttribute('aria-pressed'), 'true');
  assert.match(doc.querySelector('.spotify-preview-panel').textContent, /288 × 424 px/);
  await until(() => panel.requests.some(request => request.url === '/api/spotify/save'));
  const config = JSON.parse(panel.requests.find(request => request.url === '/api/spotify/save').body);
  assert.equal(config.playerStyle, 'vertical');

  const output = await setup(t, '/output/music'), page = output.window.document;
  output.spotify.config = config;
  await output.publish();
  await until(() => widget(page)?.querySelector('.player-vertical'));
  const stage = page.querySelector('.spotify-stage');
  assert.equal(stage.style.width, '288px');
  assert.equal(stage.style.height, '424px');
  assert.ok(widget(page).querySelector('.player-vertical [role="progressbar"]'));
});

test('Spotify CD Retro is available as both a layout and a theme', async t => {
  const panel = await setup(t, '/music'), doc = panel.window.document;
  const button = [...doc.querySelectorAll('button')].find(button => button.textContent === 'CD Retro');
  const theme = doc.querySelector('option[value="cd-retro"]').closest('select');
  button.click();
  await until(() => widget(doc)?.querySelector('.player-cd-retro.music-cd-retro'));
  theme.value = 'cd-retro';
  theme.dispatchEvent(new panel.window.Event('change', {bubbles:true}));
  await until(() => panel.requests.some(request => request.url === '/api/spotify/save' && JSON.parse(request.body).theme === 'cd-retro'));
  const config = JSON.parse(panel.requests.filter(request => request.url === '/api/spotify/save').at(-1).body);
  assert.equal(config.playerStyle, 'cd-retro');
  assert.equal(config.theme, 'cd-retro');

  const output = await setup(t, '/output/music');
  output.spotify.config = config;
  await output.publish();
  const shadow = () => widget(output.window.document);
  await until(() => shadow()?.querySelector('.player-cd-retro.music-cd-retro'));
  assert.deepEqual([...shadow().querySelectorAll('.music-cd-label')].map(label => label.textContent), ['Pista', 'Artista']);
  assert.equal(output.window.document.querySelector('.spotify-stage').style.height, '264px');
  output.spotify.config.playerStyle = 'vertical';
  await output.publish();
  await until(() => shadow()?.querySelector('.player-vertical.music-cd-retro'));
});

test('Spotify title marquee is configurable in both directions', async t => {
  const f = await setup(t, '/music'), doc = f.window.document;
  await activateTab(f.window, 'Diseño');
  const select = [...doc.querySelectorAll('.spotify-settings select')].find(item => item.labels[0].firstChild.textContent === 'Movimiento del título');
  assert.ok(select);
  select.value = 'right-to-left';
  select.dispatchEvent(new f.window.Event('change', { bubbles: true }));
  await until(() => f.requests.some(request => request.url === '/api/spotify/save' && JSON.parse(request.body).titleMotion === 'right-to-left'));
  assert.ok(widget(doc).querySelector('.music-title-marquee.is-marquee.marquee-rtl'));
  select.value = 'left-to-right';
  select.dispatchEvent(new f.window.Event('change', { bubbles: true }));
  await until(() => f.requests.some(request => request.url === '/api/spotify/save' && JSON.parse(request.body).titleMotion === 'left-to-right'));
  assert.ok(widget(doc).querySelector('.music-title-marquee.is-marquee.marquee-ltr'));

  const output = await setup(t, '/output/music');
  output.spotify.config = { ...output.spotify.config, titleMotion: 'right-to-left' };
  await output.publish();
  await until(() => widget(output.window.document)?.querySelector('.music-title-marquee.is-marquee.marquee-rtl'));
  assert.equal(widget(output.window.document).querySelectorAll('.music-title').length, 1);
});
