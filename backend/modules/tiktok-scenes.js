import fs from 'node:fs';
import path from 'node:path';
import { shortcutFromKeycode } from '../../shared/scene-keys.js';

export const tiktokOrientations = ['vertical', 'horizontal', 'dual'];

export function parseTikTokScenes(data) {
  const state = data?.SourceService?.state;
  if (!state || !Array.isArray(state.scenes)) return null;
  const groups = new Map(tiktokOrientations.map(orientation => [orientation, []]));
  for (const scene of state.scenes) {
    if (!scene || typeof scene.name !== 'string' || !scene.name) continue;
    const orientation = tiktokOrientations.includes(scene.orientation) ? scene.orientation : 'vertical';
    groups.get(orientation).push(scene);
  }
  const hotkeys = new Map();
  const saved = data?.StreamSetting?.state?.hotkeys;
  for (const item of Array.isArray(saved) ? saved : []) {
    const match = /^Switch to Scene:(\d+)$/.exec(item?.key || '');
    if (!match) continue;
    const hotkey = shortcutFromKeycode(item.keycode);
    if (hotkey && !hotkeys.has(Number(match[1]))) hotkeys.set(Number(match[1]), hotkey);
  }
  const scenes = [];
  for (const orientation of tiktokOrientations) {
    groups.get(orientation).forEach((scene, index) => scenes.push({
      id: scene.id,
      name: scene.name,
      orientation,
      hotkey: hotkeys.get(index) ?? null,
    }));
  }
  return { currentId: typeof state.currentScene === 'string' ? state.currentScene : null, scenes };
}

let cached = { target: null, stamp: '', value: null, at: 0 };

export function readTikTokScenes(file, force = false) {
  const target = file || (process.env.APPDATA && path.join(process.env.APPDATA, 'TikTok LIVE Studio', 'TTStore', 'services.json'));
  if (!target) return null;
  try {
    const stat = fs.statSync(target);
    const stamp = stat.mtimeMs + ':' + stat.size;
    if (!force && target === cached.target && stamp === cached.stamp && Date.now() - cached.at < 5000) return cached.value;
    const value = parseTikTokScenes(JSON.parse(fs.readFileSync(target, 'utf8')));
    cached = { target, stamp, value, at: Date.now() };
    return value;
  } catch {
    return target === cached.target ? cached.value : null;
  }
}
