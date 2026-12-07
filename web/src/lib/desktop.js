function invoke(command, args) {
  const call = typeof window !== 'undefined' ? window.__TAURI_INTERNALS__?.invoke : null;
  if (typeof call !== 'function') throw new Error('Esta función solo está disponible en la aplicación de Windows.');
  return call(command, args);
}

export function isDesktopApp() {
  return typeof window !== 'undefined'
    && Boolean(window.__STREAM_BUDDY_DESKTOP__)
    && typeof window.__TAURI_INTERNALS__?.invoke === 'function';
}

export function canControlWindow() {
  return typeof window !== 'undefined'
    && typeof window.__TAURI_INTERNALS__?.invoke === 'function';
}

export async function startOutputDrag() {
  if (!canControlWindow()) return false;
  await invoke('start_output_drag');
  return true;
}

export async function closeCurrentOutputWindow() {
  if (!canControlWindow()) return false;
  await invoke('close_current_output');
  return true;
}

export async function saveDownloadFile(filename, content) {
  return invoke('save_download_file', { filename, content: String(content) });
}

export async function checkUpdate(manual = false) {
  if (!isDesktopApp()) return null;
  return invoke('check_updates', { manual });
}

export async function installUpdate() {
  return invoke('install_update');
}

// Rust no puede usar la API de eventos oficial sin añadir @tauri-apps/api al
// frontend, así que el splash y las actualizaciones usan CustomEvent.
export function onDesktopEvent(name, handler) {
  if (typeof window === 'undefined') return () => {};
  const event = 'stream-buddy:' + name;
  const listener = message => handler(message.detail);
  window.addEventListener(event, listener);
  return () => window.removeEventListener(event, listener);
}

export function outputPreviewURL(url) {
  const target = new URL(url, window.location.href);
  const panel = new URL(window.location.href);
  if (target.protocol === 'http:' || target.protocol === 'https:') {
    target.protocol = panel.protocol;
    target.host = panel.host;
  }
  return target.href;
}

export async function openOutput(url) {
  if (!isDesktopApp()) return false;
  await invoke('open_output_window', { url: outputPreviewURL(url) });
  return true;
}

export async function openOverlayWindow(url, options) {
  if (!isDesktopApp()) return false;
  await invoke('open_output_window', { url: outputPreviewURL(url), options });
  return true;
}

export async function updateOverlayWindow(url, options) {
  if (!canControlWindow()) return false;
  await invoke('update_output_window', { url: outputPreviewURL(url), options });
  return true;
}

export async function syncOutputClickThrough(url, rect) {
  if (!canControlWindow()) return false;
  return invoke('sync_output_click_through', { url: outputPreviewURL(url), rect });
}

export async function closeOverlayWindow(url) {
  if (!isDesktopApp()) return false;
  await invoke('close_output_window', { url: outputPreviewURL(url) });
  return true;
}

export async function openExternal(url) {
  const target = new URL(url, window.location.href);
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return false;
  if (!isDesktopApp()) return false;
  await invoke('open_external_url', { url: target.href });
  return true;
}
