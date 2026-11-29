import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { queryRank, parseRankConfig } from '../shared/riot-rank.js';
import { createRiotModule } from '../modules/riot/index.js';

const config = { riotId: 'José Dos#LAN', region: 'la1', queue: 'RANKED_SOLO_5x5' };

test('Riot migrates accounts per output and preserves independent changes and deletions', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sb-riot-migrate-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const outputs = ['principal','segunda'].map(id => ({id,name:id,format:'glass',theme:'aurora'}));
  writeFileSync(join(dir,'riot-rank.json'), JSON.stringify({outputs,config,rank:{tier:'GOLD'},updatedAt:100}));
  const context = {dataDir:dir,changed(){}};
  const tool = createRiotModule(context);
  assert.deepEqual(tool.state().outputs.map(row => row.config.riotId),[config.riotId,config.riotId]);
  tool.saveOutput({id:'segunda',game:'valorant',config:{riotId:'Otra#TAG',region:'eu'}});
  const restored = createRiotModule(context);
  const [first,second] = restored.state().outputs;
  assert.equal(first.config.riotId,config.riotId);
  assert.equal(first.rank.tier,'GOLD');
  assert.equal(second.config.riotId,'Otra#TAG');
  assert.equal(second.theme,'aurora');
  restored.remove(first.id);
  restored.remove(second.id);
  assert.deepEqual(createRiotModule(context).state().outputs,[]);
});

test('Riot selects platform, regional host and queue for LoL and TFT', async () => {
  for (const [queue, path] of [['RANKED_SOLO_5x5','/lol/league/v4/entries/by-puuid/abc'],['RANKED_TFT','/tft/league/v1/by-puuid/abc']]) {
    const urls = [];
    const rank = await queryRank({ ...config, queue }, 'test', async (url, options) => {
      urls.push(url);
      assert.equal(options.redirect, 'manual');
      assert.equal(options.headers['X-Riot-Token'], 'test');
      if (url.includes('/summoners/')) return Response.json({ profileIconId: 685 });
      if (url.includes('/ids?')) return Response.json(['match-1']);
      if (url.endsWith('/match-1')) return Response.json({ info: { queue_id: 1100, participants: [{ puuid:'abc', championName:'Ahri', placement:2, kills:5, deaths:0, assists:7, win:true }] } });
      return Response.json(urls.length === 1 ? { puuid: 'abc' } : [{ queueType: queue, tier: 'GOLD', rank: 'IV', leaguePoints: 0, wins:6, losses:4 }]);
    });
    const profilePath = queue === 'RANKED_TFT' ? '/tft/summoner/v1/' : '/lol/summoner/v4/';
    assert.deepEqual(urls.slice(0,3), ['https://americas.api.riotgames.com/riot/account/v1/accounts/by-riot-id/Jos%C3%A9%20Dos/LAN', 'https://la1.api.riotgames.com' + path, 'https://la1.api.riotgames.com' + profilePath + 'summoners/by-puuid/abc']);
    const recent = queue === 'RANKED_TFT' ? { recent:'2º', position:'2.0', top4:'1/1' } : { history:[{champion:'Ahri',win:true}], recent:'V', kda:'5/0/7', average:'12.00' };
    assert.deepEqual(rank, { tier: 'GOLD', division: 'IV', lp: 0, profileIconId: 685, stats:{wins:6, losses:4, total:10, winrate:'60.0%', ...recent} });
  }
  assert.throws(() => parseRankConfig({ ...config, region: 'constructor' }));
});

test('Riot keeps the last rank across failures and profile restarts', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'sb-rank-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const oldUrl = process.env.RIOT_RANK_WORKER_URL;
  process.env.RIOT_RANK_WORKER_URL = 'https://test.invalid';
  t.after(() => { if (oldUrl === undefined) delete process.env.RIOT_RANK_WORKER_URL; else process.env.RIOT_RANK_WORKER_URL = oldUrl; });
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async () => ++requests === 1 ? Response.json({ tier: 'UNRANKED' }) : Response.json({ error: 'Temporal' }, { status: 502 }));
  const context = { dataDir: dir, changed() {} };
  const tool = createRiotModule(context);
  tool.save(config);
  await new Promise(resolve => setImmediate(resolve));
  await tool.refresh();
  assert.equal(requests, 1);
  tool.save(config);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(tool.state().error, /Temporal/);
  assert.deepEqual(createRiotModule(context).state().rank, { tier: 'UNRANKED' });
  tool.close();
});
