import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';

export const pause = () => new Promise(resolve => setTimeout(resolve, 20));
export const widget = doc => doc.querySelector('.spotify-surface')?.shadowRoot;

export async function until(check) {
  for (let i = 0; i < 100; i++) { if (check()) return; await pause(); }
  assert.ok(check(), 'La interfaz no respondió a tiempo');
}

export async function activateTab(window, name) {
  const tab = [...window.document.querySelectorAll('.spotify-tabs [role="tab"]')].find(item => item.textContent === name);
  assert.ok(tab, name);
  tab.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, button: 0 }));
  await until(() => tab.getAttribute('aria-selected') === 'true');
}

export async function setup(t, pathname, mode = 'api', pending = null, desktopCalls = null) {
  let dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900' + pathname, runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => { dom.window.close(); dom = null; }); const { window } = dom;
  if (pending) window.localStorage.setItem('live-studio.spotify.pending.v1',pending);
  let stream, latest = null, offline = false, polls = 0; const requests = [];
  window.__STREAM_BUDDY_POLL_MS__ = 20;
  window.EventSource = class { constructor() { stream = this; } close() {} };
  window.fetch = async (url, options = {}) => {
    if (String(url).startsWith('/api/output')) { polls += 1; if (offline) throw new Error('sin conexión'); return { ok: true, status: 200, headers: { get: () => null }, json: async () => structuredClone(latest ?? { tools: {} }) }; }
    requests.push({ url, ...options });
    return { ok: true, json: async () => ({ ok: true }) };
  };
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (desktopCalls) {
    window.__STREAM_BUDDY_DESKTOP__ = true;
    window.__TAURI_INTERNALS__ = { invoke: async (command, args) => { desktopCalls.push({ command, args }); return null; } };
  }
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8'), asset = html.match(/src="([^"]+\.js)"/)[1];
  window.eval(fs.readFileSync(new URL('../dist' + asset, import.meta.url), 'utf8'));
  await until(() => stream || polls > 0);
  const spotify = { running: true, connected: true, config: { mode, enabled: true, clientId: 'a'.repeat(32), hideWhenPaused: true, theme: 'dark' }, url: '/output/music#tiktok.studio', playback: { title: 'Canción de prueba', artist: 'Artista', playing: true, progress: 1000, duration: 200000, updatedAt: Date.now() } };
  const state = { token: 'csrf', settings: defaults, tools: { spotify, layout: {}, ads: {} }, tts: { resources: {} }, events: [] };
  const publish = async () => { latest = state; offline = false; if (stream) stream.onmessage({ data: JSON.stringify(state) }); await pause(40); };
  await publish(); return { window, state, spotify, publish, requests, getStream: () => stream ?? { onerror: () => { offline = true; } } };
}
