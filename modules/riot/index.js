import fs from 'node:fs';
import path from 'node:path';
import { rankCardUrl } from '../../shared/routes.js';
import { googleFontId } from '../../shared/google-fonts.js';
import { validateThemeCSS } from '../../shared/custom-themes.js';
import { validateRankStylesheet } from '../../shared/rank-card-css.js';
import { rankThemes, valorantServers } from '../../shared/riot-rank.js';
import { parseEnv } from 'node:util';
import { parseRankConfig, queryRank, primaryRankOutput, rankFormats, rankGames, statLabels, outputQueue, valorantRanks } from '../../shared/riot-rank.js';

function localRiotOptions(root) {
  let local = {};
  if (root) {
    try { local = parseEnv(fs.readFileSync(path.join(root, '.env'), 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw new Error('No se pudo leer el archivo .env de Stream Buddy.'); }
  }
  const key = process.env.RIOT_API_KEY || local.RIOT_API_KEY;
  const worker = process.env.RIOT_RANK_WORKER_URL || local.RIOT_RANK_WORKER_URL;
  return { key, worker: worker || (key ? undefined : 'https://stream-buddy-rank.streambuddy.workers.dev') };
}

export function createRiotModule({ root, dataDir, changed }) {
  const file = path.join(dataDir, 'riot-rank.json');
  let outputs = [];
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    outputs = (data.outputs || [primaryRankOutput]).map(item => {
      if (item.config) return item;
      const queue = outputQueue(item, data.config.queue);
      const region = item.game === 'valorant' ? ({la1:'latam',la2:'latam',na1:'na',br1:'br',kr:'kr',jp1:'ap',sg2:'ap',tw2:'ap',vn2:'ap',oc1:'ap'}[data.config.region] || 'eu') : data.config.region;
      return { ...item, config: { ...data.config, region, queue }, game: item.game || (queue === 'RANKED_TFT' ? 'tft' : 'lol'),
        rank: data.ranks?.[queue] || (queue === data.config.queue ? data.rank : null), updatedAt: data.updatedAt || 0 };
    });
  } catch { /* New profiles start without outputs. */ }
  const requests = new Map();
  const attempts = new Map();
  const errors = new Map();
  let closed = false;
  function persist(next) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify({ outputs: next }));
    fs.renameSync(file + '.tmp', file);
    outputs = next;
    changed();
  }
  function find(id) { return outputs.find(item => item.id === id); }
  async function refreshOne(id, force = false) {
    const item = find(id);
    if (!item) throw new Error('La salida ya no existe.');
    if (closed || !item.config.riotId || item.game === 'valorant' || requests.has(id)) return;
    if (!force && Date.now() - (attempts.get(id) || item.updatedAt || 0) < 300000) return;
    const token = Symbol();
    requests.set(id, token); attempts.set(id, Date.now()); errors.delete(id); changed();
    try {
      const { worker, key } = localRiotOptions(root);
      let rank;
      if (worker) {
        const url = new URL('/rank', worker);
        url.search = new URLSearchParams(item.config);
        if (force) url.searchParams.set('refresh','1');
        const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'No se pudo consultar el Worker.');
        rank = await response.json();
        if (typeof rank?.tier !== 'string') throw new Error('Respuesta de rango incompleta.');
      } else {
        rank = await queryRank(item.config, key);
      }
      if (!closed && requests.get(id) === token) persist(outputs.map(row => row.id === id ? { ...row, rank, updatedAt: Date.now() } : row));
    } catch (error) {
      if (!closed && requests.get(id) === token) errors.set(id, error.message);
    } finally {
      if (requests.get(id) === token) { requests.delete(id); changed(); }
    }
  }
  function saveOutput(input) {
    const { id } = input;
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(id)) throw new Error('Salida no válida.');
    const old = find(id);
    const game = input.game || old?.game || 'lol';
    if (!Object.hasOwn(rankGames,game)) throw new Error('Juego no válido.');
    const queue = outputQueue({game,queue:input.queue || old?.config.queue}, 'RANKED_SOLO_5x5');
    const account = { ...old?.config, ...input.config, queue };
    const config = parseRankConfig({ ...account, region: game === 'valorant' ? 'la1' : account.region });
    if (game === 'valorant') {
      if (!Object.hasOwn(valorantServers,account.region)) throw new Error('Selecciona un servidor de Valorant.');
      config.region = account.region;
    }
    const format = input.format || old?.format || 'horizontal';
    if (!Object.hasOwn(rankFormats,format)) throw new Error('Formato no válido.');
    const reset = !old || game !== old.game || Object.keys(config).some(k => config[k] !== old.config[k]);
    const item = { ...old, id, game, config, queue, name: input.config ? config.riotId : old.name, format };
    if (reset) Object.assign(item,{rank:null,updatedAt:0});
    if (Object.hasOwn(rankThemes,input.theme)) item.theme = input.theme;
    if (input.fontFamily !== undefined) {
      if (!['theme','sans','serif','mono','arial','georgia','verdana','trebuchet','impact','courier'].includes(input.fontFamily) && !googleFontId(input.fontFamily)) throw new Error('Fuente no válida.');
      item.fontFamily = input.fontFamily;
    }
    if (input.customCss !== undefined) item.customCss = validateThemeCSS(input.customCss);
    if (input.stylesheet !== undefined) {
      if (input.stylesheet === null) delete item.stylesheet;
      else item.stylesheet = validateRankStylesheet(input.stylesheet);
      delete item.customCss;
    }
    if (typeof input.cssEnabled === 'boolean') item.cssEnabled = input.cssEnabled;
    if (Array.isArray(input.visibleStats)) item.visibleStats = Object.keys(statLabels).filter(k => input.visibleStats.includes(k));
    if ([5,10].includes(input.historyLimit)) item.historyLimit = input.historyLimit;
    if (typeof input.championIcons === 'boolean') item.championIcons = input.championIcons;
    if (game === 'valorant') {
      item.manualRank = valorantRanks.includes(input.manualRank) ? input.manualRank : old?.manualRank || valorantRanks[0];
      if (input.manualStats) item.manualStats = Object.fromEntries(Object.keys(statLabels).filter(k => typeof input.manualStats[k] === 'string').map(k => [k,input.manualStats[k].slice(0,80)]));
    }
    persist(old ? outputs.map(row => row.id === id ? item : row) : [...outputs,item]);
    if (reset) { requests.delete(id); errors.delete(id); void refreshOne(id,true); }
  }
  return {
    state() {
      const primary = find(primaryRankOutput.id) || outputs[0];
      return { outputs: outputs.map(item => ({...item,pending:requests.has(item.id),error:errors.get(item.id)||''})), config: primary?.config || {}, rank:primary?.rank, error:errors.get(primary?.id)||'', available:true,running:true,url:primary ? rankCardUrl(primary.id) : '' };
    },
    saveOutput, refreshOne, refresh: (id = primaryRankOutput.id) => find(id) && refreshOne(id),
    remove(id) { persist(outputs.filter(item => item.id !== id)); requests.delete(id); attempts.delete(id); errors.delete(id); },
    save(config) { const old = find(primaryRankOutput.id); saveOutput({id:primaryRankOutput.id, game:config.queue === 'RANKED_TFT' ? 'tft':'lol', queue:config.queue, config}); if(old) void refreshOne(primaryRankOutput.id,true); },
    health() {}, async start() {}, close() { closed = true; requests.clear(); },
  };
}
