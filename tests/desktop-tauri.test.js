import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { defaults } from '../backend/settings.js';
import { defaultLikes } from '../modules/likes/config.js';

const pause = () => new Promise(resolve => setTimeout(resolve, 30));
const until = async (check, timeout = 2000) => {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeout) throw new Error('Timed out waiting for the expected state');
    await pause();
  }
};

test('Windows installer replaces the previous Stream Buddy installation', () => {
  const hook = fs.readFileSync(new URL('../src-tauri/windows/install.nsh', import.meta.url), 'utf8');
  assert.ok(hook.includes('!define LEGACY_PRODUCT "Stream Buddy"'));
  assert.ok(hook.includes('Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Stream Buddy'));
  assert.ok(hook.includes('ExecWait \'"$0\\uninstall.exe" /S _?=$0\''));
  assert.ok(hook.includes('Delete "$DESKTOP\\${LEGACY_PRODUCT}.lnk"'));
  assert.ok(hook.includes('Call CreateOrUpdateStartMenuShortcut'));
  assert.ok(hook.includes('Call CreateOrUpdateDesktopShortcut'));
  assert.ok(hook.includes('StrCpy $UpdateMode 0'));
  assert.ok(!hook.includes('RmDir /r "$LOCALAPPDATA\\Stream Buddy"'));
  assert.ok(!hook.includes('RMDir /r "$LOCALAPPDATA\\Stream Buddy"'));
});

test('Desktop download saves the scoreboard through the native command', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/likes', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  let stream;
  const calls = [];
  window.structuredClone = structuredClone;
  window.HTMLMediaElement.prototype.play = () => Promise.resolve();
  window.HTMLMediaElement.prototype.pause = () => {};
  window.HTMLMediaElement.prototype.load = () => {};
  window.EventSource = class { constructor() { stream = this; } close() {} };
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.__BAMBALINAS_DESKTOP__ = true;
  window.__TAURI_INTERNALS__ = {
    invoke: async (command, args) => {
      calls.push({ command, args });
      return command === 'save_download_file' ? 'C:\\Descargas\\scoreboard-likes.json' : undefined;
    },
  };
  window.fetch = async url => {
    if (url === '/api/likes/export') {
      return { ok: true, json: async () => ({ channel: 'ana', updatedAt: 1, users: [{ id: '1', name: 'Ana', likes: 12 }] }) };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  };
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  window.eval(fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8'));
  await until(() => stream);

  stream.onmessage({ data: JSON.stringify({
    token: 'test', settings: defaults, tts: { resources: {}, queued: 0 }, events: [],
    tools: { layout: {}, ads: {}, likes: { config: structuredClone(defaultLikes), ranking: [], total: 0, participants: 0 } },
  }) });
  await until(() => window.document.querySelector('.likes-settings'));

  const download = [...window.document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Descargar scoreboard');
  assert.ok(download);
  assert.equal(download.disabled, false);
  download.click();
  await until(() => calls.some(call => call.command === 'save_download_file'));
  const save = calls.find(call => call.command === 'save_download_file');
  assert.equal(save.args.filename, 'scoreboard-likes.json');
  assert.deepEqual(JSON.parse(save.args.content), { channel: 'ana', updatedAt: 1, users: [{ id: '1', name: 'Ana', likes: 12 }] });
});

test('Desktop output links open a local preview window instead of the browser', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://127.0.0.1:17900/likes', runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  let stream;
  const calls = [];
  window.structuredClone = structuredClone;
  window.HTMLMediaElement.prototype.play = () => Promise.resolve();
  window.HTMLMediaElement.prototype.pause = () => {};
  window.HTMLMediaElement.prototype.load = () => {};
  window.EventSource = class { constructor() { stream = this; } close() {} };
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.__BAMBALINAS_DESKTOP__ = true;
  window.__TAURI_INTERNALS__ = { invoke: async (command, args) => { calls.push({ command, args }); } };
  window.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  window.eval(fs.readFileSync(new URL('../dist' + html.match(/src="([^"]+\.js)"/)[1], import.meta.url), 'utf8'));
  await until(() => stream);

  stream.onmessage({ data: JSON.stringify({
    token: 'test', settings: defaults, tts: { resources: {}, queued: 0 }, events: [],
    network: { address: '192.168.1.30', port: 17900 },
    tools: { layout: {}, ads: {}, likes: { config: structuredClone(defaultLikes), ranking: [], total: 0, participants: 0 } },
  }) });
  await until(() => window.document.querySelector('.likes-settings'));

  const open = [...window.document.querySelectorAll('a')].find(link => link.textContent.trim() === 'Abrir salida');
  assert.ok(open);
  assert.equal(open.getAttribute('href'), 'http://192.168.1.30:17900/?likes-output=1#tiktok.studio');
  open.click();
  await until(() => calls.some(call => call.command === 'open_output_window'));
  const openCall = calls.find(call => call.command === 'open_output_window');
  assert.equal(openCall.args.url, 'http://127.0.0.1:17900/?likes-output=1#tiktok.studio');
});
