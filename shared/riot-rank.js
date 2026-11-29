export const regions = {
  la1: 'americas', la2: 'americas', na1: 'americas', br1: 'americas',
  euw1: 'europe', eun1: 'europe', tr1: 'europe', ru: 'europe', me1: 'europe',
  kr: 'asia', jp1: 'asia', oc1: 'sea', sg2: 'sea', tw2: 'sea', vn2: 'sea',
};
export const queues = { RANKED_SOLO_5x5: 'LoL · Solo/Dúo', RANKED_FLEX_SR: 'LoL · Flexible', RANKED_TFT: 'TFT · Clasificatoria' };
export const rankFormats = {
  horizontal: 'Horizontal', compact: 'Compacto', vertical: 'Vertical', broadcast: 'Marcador',
  glass: 'Cristal', dashboard: 'Panel estadístico', ribbon: 'Cinta', pennant: 'Estandarte',
  split: 'Panel doble', ledger: 'Ficha de jugador',
};
export const rankThemes = { original: 'Original', transparent: 'Transparente', frost: 'Vidrio con blur', midnight: 'Medianoche', aurora: 'Aurora', league: 'League of Legends' };
export const statLabels = { kda: 'K/D/A · última partida', average: 'KDA medio · recientes', recent: 'Historial reciente', winrate: 'Porcentaje de victorias', total: 'Partidas · temporada', wins: 'Victorias totales', losses: 'Derrotas totales', position: 'Puesto medio · recientes', top4: 'Top 4 · recientes' };
export function statFields(game) {
  return Object.keys(statLabels).filter(key => game === 'tft' ? !['kda','average'].includes(key) : !['position','top4'].includes(key));
}
export const tftStatLabels = { ...statLabels, wins:'Primeros puestos', losses:'Puestos del 2.º al 8.º', winrate:'Porcentaje de primeros puestos' };
export function tftHistoryStats(recent, limit) {
  const places = (recent || '').split(/\s+/).filter(place => /^[1-8]º$/.test(place)).slice(0,limit).map(place => Number(place[0]));
  if (!places.length) return {};
  return {
    recent:places.map(place => place + 'º').join(' '),
    position:(places.reduce((sum,place) => sum + place,0) / places.length).toFixed(1),
    top4:places.filter(place => place <= 4).length + '/' + places.length,
  };
}
const matches = new Map();
async function recentGames(get, host, queue, puuid) {
  const tft = queue === 'RANKED_TFT';
  const base = tft ? '/tft/match/v1/matches/' : '/lol/match/v5/matches/';
  const filter = tft ? '' : '&queue=' + (queue === 'RANKED_FLEX_SR' ? 440 : 420);
  // TFT lists all modes together. Inspect a bounded set of IDs until ten ranked games are found.
  const ids = await get(host, base + 'by-puuid/' + puuid + '/ids?count=' + (tft ? 32 : 10) + filter);
  const games = [];
  for (let offset = 0; offset < ids.length && games.length < 10; offset += 4) {
    const batch = await Promise.all(ids.slice(offset, offset + 4).map(async id => {
      const key = base + id + ':' + puuid;
      if (matches.has(key)) return matches.get(key);
      const { info } = await get(host, base + encodeURIComponent(id));
      const p = info.participants.find(player => player.puuid === decodeURIComponent(puuid));
      const game = !p || (tft && (info.queue_id !== 1100 || !Number.isInteger(p.placement) || p.placement < 1 || p.placement > 8)) ? null : tft ? { placement: p.placement } : { champion: p.championName, win: p.win, kills: p.kills, deaths: p.deaths, assists: p.assists };
      if (matches.size >= 1000) matches.delete(matches.keys().next().value);
      matches.set(key, game);
      return game;
    }));
    games.push(...batch.filter(Boolean));
  }
  if (!games.length) return {};
  if (tft) return tftHistoryStats(games.map(p => p.placement + 'º').join(' '),10);
  const last = games[0];
  return { history: games.map(({champion,win}) => ({champion,win})), recent: games.map(p => p.win ? 'V' : 'D').join(' '), kda: [last.kills,last.deaths,last.assists].join('/'), average: (games.reduce((n,p) => n + (p.kills+p.assists)/Math.max(1,p.deaths),0)/games.length).toFixed(2) };
}
export const primaryRankOutput = { id: 'principal', name: 'Salida principal', format: 'horizontal' };
export const rankGames = { lol: 'League of Legends', tft: 'Teamfight Tactics', valorant: 'Valorant' };
export const valorantServers = { na:true, latam:true, br:true, eu:true, ap:true, kr:true };
export const valorantRanks = ['Sin clasificar', ...['Hierro','Bronce','Plata','Oro','Platino','Diamante','Ascendente','Inmortal'].flatMap(tier => [1,2,3].map(n => tier + ' ' + n)), 'Radiante'];
export function outputQueue(output, defaultQueue) {
  if (output.game === 'tft') return 'RANKED_TFT';
  if (output.game === 'lol') return output.queue || 'RANKED_SOLO_5x5';
  return defaultQueue;
}

export function parseRankConfig(input) {
  const riotId = String(input?.riotId ?? '').trim();
  if (!/^[^#\p{C}]{1,32}#[^#\s]{1,8}$/u.test(riotId)) throw new Error('Escribe tu Riot ID con su etiqueta, por ejemplo Jugador#LAN.');
  const { region, queue } = input;
  if (!Object.hasOwn(regions, region) || !Object.hasOwn(queues, queue)) throw new Error('Selecciona una región y una cola válidas.');
  return { riotId, region, queue };
}

export async function queryRank(config, key, request = fetch) {
  if (!key) throw new Error('Falta configurar la clave de Riot.');
  const { riotId, region, queue } = parseRankConfig(config);
  async function get(host, path) {
    const response = await request('https://' + host + '.api.riotgames.com' + path, {
      headers: { 'X-Riot-Token': key }, redirect: 'manual', signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const messages = { 401: 'Riot no pudo autenticar la solicitud (HTTP 401). Revisa la clave de API.', 403: 'Riot rechazó la clave. Comprueba su validez.', 404: 'Riot no encontró la cuenta en esa región.', 429: 'Límite de Riot alcanzado. Espera a la próxima actualización.' };
      throw new Error(messages[response.status] || `Riot no está disponible (HTTP ${response.status}).`);
    }
    return response.json();
  }
  const account = await get(regions[region], '/riot/account/v1/accounts/by-riot-id/' + riotId.split('#').map(encodeURIComponent).join('/'));
  if (!account.puuid) throw new Error('Respuesta de cuenta incompleta.');
  const path = queue === 'RANKED_TFT' ? '/tft/league/v1/by-puuid/' : '/lol/league/v4/entries/by-puuid/';
  const puuid = encodeURIComponent(account.puuid);
  const profilePath = queue === 'RANKED_TFT' ? '/tft/summoner/v1/summoners/by-puuid/' : '/lol/summoner/v4/summoners/by-puuid/';
  const [entries, profile] = await Promise.all([
    get(region, path + puuid),
    get(region, profilePath + puuid).catch(() => null),
  ]);
  const entry = entries.find(item => item.queueType === queue);
  const rank = entry ? { tier: entry.tier, division: entry.rank, lp: entry.leaguePoints } : { tier: 'UNRANKED' };
  if (Number.isSafeInteger(profile?.profileIconId) && profile.profileIconId >= 0) rank.profileIconId = profile.profileIconId;
  if (Number.isSafeInteger(profile?.summonerLevel) && profile.summonerLevel > 0) rank.level = profile.summonerLevel;
  const stats = {};
  if (Number.isInteger(entry?.wins) && Number.isInteger(entry?.losses)) {
    const total = entry.wins + entry.losses;
    Object.assign(stats, { wins: entry.wins, losses: entry.losses, total });
    if (total) stats.winrate = (100 * entry.wins / total).toFixed(1) + '%';
  }
  try { Object.assign(stats, await recentGames(get, regions[region], queue, puuid)); }
  catch { /* Match history can be rate limited independently of rank. */ }
  rank.stats = stats;
  return rank;
}
