import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activateTab, pause, setup, until, widget } from './spotify-ui-helpers.js';

test('Spotify panel preserves draft during updates and saves design; copies output', async t => {
  const f = await setup(t, '/music'), doc = f.window.document;
  await until(() => doc.querySelector('.spotify-settings'));
  assert.equal(doc.querySelector('.nav-item[aria-current="page"]').textContent, 'Canción actual');
  assert.equal(doc.querySelector('.breadcrumb strong').textContent, 'Canción actual');
  assert.equal(doc.querySelector('.spotify-source details').open, true);
  const input = doc.querySelector('.spotify-source input');
  Object.getOwnPropertyDescriptor(f.window.HTMLInputElement.prototype, 'value').set.call(input, 'b'.repeat(32));
  input.dispatchEvent(new f.window.Event('input', { bubbles: true })); await pause(); await f.publish();
  assert.equal(input.value, 'b'.repeat(32));
  const click = async text => { const button = [...doc.querySelectorAll('button')].find(b => b.textContent === text); assert.ok(button, text); button.click(); await pause(); };
  await until(() => f.requests.some(r => r.url === '/api/spotify/save'));
  assert.equal(JSON.parse(f.requests.find(r => r.url === '/api/spotify/save').body).clientId, 'b'.repeat(32));
  let copied; Object.defineProperty(f.window.navigator, 'clipboard', { value: { writeText: async text => { copied = text; } } });
  await click('Copiar salida'); assert.equal(copied, 'http://127.0.0.1:17900/output/music#tiktok.studio');
  f.state.network = { address: '192.168.1.30', port: 18001 };
  await f.publish();
  await click('Copiar salida'); assert.equal(copied, 'http://192.168.1.30:18001/output/music#tiktok.studio');
  f.state.network.address = '';
  await f.publish();
  await click('Copiar salida'); assert.equal(copied, 'http://127.0.0.1:17900/output/music#tiktok.studio');
  await click('Desconectar Spotify'); assert.ok(f.requests.some(r => r.url === '/api/spotify/disconnect' && r.headers['X-Studio'] === 'csrf'));
});
test('local Spotify panel activates without Client ID or authorization redirect', async t => {
  const f = await setup(t, '/music', 'local'), doc = f.window.document;
  await until(() => doc.querySelector('.spotify-local-help'));
  assert.equal(doc.querySelector('.spotify-source details').open, true);
  assert.equal(doc.querySelector('input[placeholder="Client ID de tu app de Spotify"]'), null);
  const button = [...doc.querySelectorAll('button')].find(b => b.textContent === 'Activar lectura local');
  assert.equal(button.disabled, false); button.click(); await pause();
  assert.equal(JSON.parse(f.requests.find(r => r.url === '/api/spotify/save').body).mode, 'local');
  assert.ok(f.requests.some(r => r.url === '/api/spotify/connect'));
  assert.equal(f.window.location.pathname, '/music');
});
test('Spotify Web API mode explains what it does and opens the developer links in the desktop browser', async t => {
  const calls = [];
  const f = await setup(t, '/music', 'api', null, calls), doc = f.window.document;
  await until(() => doc.querySelector('.spotify-source summary'));
  assert.equal(doc.querySelector('.spotify-source details').open, true);
  const form = doc.querySelector('.spotify-form');
  assert.match(form.textContent, /cualquier dispositivo/);
  assert.match(form.textContent, /no reproduce ni controla tu música/);
  assert.match(form.textContent, /Web API/);
  assert.match(form.textContent, /Users Management/);
  assert.ok(doc.querySelector('a[href="https://developer.spotify.com/dashboard"]'));
  await pause();
  const link = doc.querySelector('a[href="https://developer.spotify.com/dashboard"]');
  const event = new f.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
  link.dispatchEvent(event);
  const externalCalls = () => calls.filter(call => call.command === 'open_external_url');
  await until(() => externalCalls().length === 1);
  assert.equal(event.defaultPrevented, true);
  assert.equal(externalCalls()[0].args.url, 'https://developer.spotify.com/dashboard');
});
test('Spotify CSS is live, isolated, saved per skin and can be reset', async t => {
  const f = await setup(t, '/music'), doc = f.window.document;
  await activateTab(f.window, 'Avanzado');
  await until(() => doc.querySelector('textarea[aria-label="CSS personalizado"]'));
  const getEditor = () => doc.querySelector('textarea[aria-label="CSS personalizado"]');
  const editor = getEditor();
  const css = '.music-title { color: rgb(255, 0, 0); } body { display:none; }';
  Object.getOwnPropertyDescriptor(f.window.HTMLTextAreaElement.prototype,'value').set.call(editor, css);
  editor.dispatchEvent(new f.window.Event('input',{bubbles:true})); await pause();
  assert.equal(widget(doc).querySelector('[data-spotify-custom-css]').textContent,css);
  assert.equal(doc.querySelector('[data-spotify-custom-css]'),null);
  const click = async label => { [...doc.querySelectorAll('button')].find(b => b.textContent === label).click(); await pause(); };
  await activateTab(f.window, 'Diseño');
  await click('Gallery');
  await activateTab(f.window, 'Avanzado');
  assert.equal(getEditor().value, '');
  await activateTab(f.window, 'Diseño');
  await click('Compact');
  await activateTab(f.window, 'Avanzado');
  assert.equal(getEditor().value, css);
  await until(() => f.requests.some(r => r.url === '/api/spotify/save'));
  assert.equal(JSON.parse(f.requests.find(r => r.url === '/api/spotify/save').body).customCss.compact,css);
  await click('Restaurar CSS de este diseño'); assert.equal(getEditor().value,'');
  assert.equal(widget(doc).querySelector('[data-spotify-custom-css]').textContent,'');
  await click('Insertar CSS actual');
  assert.match(getEditor().value, /\.music-now\.player-compact/);
  assert.doesNotMatch(getEditor().value, /\.player-gallery/);
  assert.ok(getEditor().value.length <= getEditor().maxLength);
  assert.equal(widget(doc).querySelector('[data-spotify-custom-css]').textContent, getEditor().value);
  assert.match(doc.querySelector('.spotify-settings .css-reference').textContent, /--card-background/);
});

test('Spotify automatically saves actions and recovers pending changes after reload', async t => {
  const f = await setup(t,'/music'), doc = f.window.document;
  f.getStream().onerror(); await pause();
  await activateTab(f.window, 'Carátula');
  [...doc.querySelectorAll('button')].find(b=>b.textContent==='Vinilo').click(); await pause();
  const pending = f.window.localStorage.getItem('live-studio.spotify.pending.v1');
  assert.equal(JSON.parse(pending).config.coverStyle,'vinyl');
  assert.equal(f.requests.filter(r=>r.url==='/api/spotify/save').length,0);
  const restored = await setup(t,'/music','api',pending);
  await until(()=>restored.requests.some(r=>r.url==='/api/spotify/save'));
  assert.equal(JSON.parse(restored.requests.find(r=>r.url==='/api/spotify/save').body).coverStyle,'vinyl');
  await until(()=>restored.window.localStorage.getItem('live-studio.spotify.pending.v1')===null);
  await until(()=>[...restored.window.document.querySelectorAll('[role="status"]')].some(e=>e.textContent.includes('guardados automáticamente')));
});

test('Spotify autosaves output design, cover, effects, theme and animations without a save button', async t => {
  const f = await setup(t,'/music'), doc=f.window.document;
  const button = text => [...doc.querySelectorAll('button')].find(b=>b.textContent===text);
  const toggle = text => [...doc.querySelectorAll('label')].find(label => label.textContent === text).control;
  const select = (label, value) => {
    const control = [...doc.querySelectorAll('.spotify-settings select')].find(item => item.labels[0].firstChild.textContent === label);
    control.value = value;
    control.dispatchEvent(new f.window.Event('change', { bubbles: true }));
  };
  const actions = [
    ['Diseño', () => button('Gallery').click(), 'playerStyle', 'gallery'],
    ['Carátula', () => button('Vinilo').click(), 'coverStyle', 'vinyl'],
    ['Carátula', () => toggle('Brillo alrededor de la carátula').click(), 'coverGlow', true],
    ['Carátula', () => toggle('Carátula desenfocada como fondo').click(), 'coverBlur', true],
    ['Diseño', () => select('Tema', 'gradient'), 'theme', 'gradient'],
    ['Visibilidad', () => select('Animación de entrada', 'fade'), 'revealAnimation', 'fade'],
  ];
  for (const [tab, action, key, value] of actions) {
    await activateTab(f.window, tab);
    const count=f.requests.filter(r=>r.url==='/api/spotify/save').length;
    action();
    await until(()=>f.requests.filter(r=>r.url==='/api/spotify/save').length>count);
    assert.equal(JSON.parse(f.requests.filter(r=>r.url==='/api/spotify/save').at(-1).body)[key],value);
    await until(()=>f.window.localStorage.getItem('live-studio.spotify.pending.v1')===null);
    await pause();
  }
  assert.equal(button('Guardar ajustes de Spotify'),undefined);
});

test('Spotify preview tests both transitions without changing the broadcast settings', async t => {
  const { window, spotify, publish, requests } = await setup(t, '/music');
  const doc = window.document;
  const preview = doc.querySelector('.spotify-preview-panel');
  const button = text => [...preview.querySelectorAll('button')].find(item => item.textContent === text);
  assert.match(preview.textContent, /Reproducción detectada/);
  spotify.playback = null;
  await publish();
  assert.match(preview.textContent, /Canción de ejemplo/);
  button('Probar salida').click();
  await until(() => widget(doc).querySelector('.music-motion.exit'));
  await until(() => !widget(doc).querySelector('.music-now'));
  assert.equal(button('Probar salida').disabled, true);
  button('Probar entrada').click();
  await until(() => widget(doc).querySelector('.music-motion.enter'));
  assert.equal(button('Probar salida').disabled, false);
  assert.equal(requests.some(request => request.url === '/api/spotify/save'), false);
});
