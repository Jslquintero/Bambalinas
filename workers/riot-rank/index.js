import { parseRankConfig, queryRank } from '../../shared/riot-rank.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/rank') return new Response(null, { status: 404 });
    if (request.method !== 'GET') return new Response(null, { status: 405 });
    let config;
    try { config = parseRankConfig(Object.fromEntries(url.searchParams)); }
    catch (error) { return Response.json({ error: error.message }, { status: 400 }); }
    const cacheKey = new Request(url.origin + '/rank?' + new URLSearchParams(config));
    const cached = await caches.default.match(cacheKey);
    if (cached && url.searchParams.get('refresh') !== '1') return cached;
    try {
      const rank = await queryRank(config, env.RIOT_API_KEY);
      const response = Response.json(rank, { headers: { 'Cache-Control': 'public, max-age=300' } });
      await caches.default.put(cacheKey, response.clone());
      return response;
    } catch (error) { return Response.json({ error: error.message }, { status: 502 }); }
  },
};
