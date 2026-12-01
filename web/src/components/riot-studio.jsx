import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { rankStylesheet, rankStylesheetLimit, validateRankStylesheet } from '../../../shared/rank-card-css';
import { googleFontOptions, NotificationFonts, NotificationFontResource, notificationFontStack, systemFonts } from './notification-fonts';
import { ToggleRow } from './fields';
import rankStyles from './rank-card.css?raw';
import './rank-card.css';
import { queues, regions, primaryRankOutput, rankFormats, rankGames, outputQueue, valorantRanks } from '../../../shared/riot-rank';
import { useStudio } from '../hooks/use-studio';
import { useOutputOrigin } from '../hooks/use-output-origin';
import { Button, Card, Dialog, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from './ui';
import { rankCardUrl } from '../../../shared/routes';
import { statLabels, tftStatLabels, tftHistoryStats, statFields, rankThemes, valorantServers } from '../../../shared/riot-rank';
import { OutputLinks } from './output-controls';
import { ModuleHeader } from './module-header';
import { ModuleTourButton } from './module-tour';
import { riotThemePatch, widgetThemeAppearance } from '../../../shared/widget-themes';
import { WidgetThemeTools } from './widget-theme-tools';
import './riot.css';
import { Code2, MonitorPlay, Palette, Pencil, Plus, Trash2 } from 'lucide-react';
import './editor-tabs.css';

const serverNames = { la1:'LAN', la2:'LAS', na1:'NA', euw1:'EUW', eun1:'EUNE' };
const tiers = { IRON: 'Hierro', BRONZE: 'Bronce', SILVER: 'Plata', GOLD: 'Oro', PLATINUM: 'Platino', EMERALD: 'Esmeralda', DIAMOND: 'Diamante', MASTER: 'Maestro', GRANDMASTER: 'Gran Maestro', CHALLENGER: 'Aspirante', UNRANKED: 'Sin clasificar' };
const colors = { GOLD: '#e6be67', EMERALD: '#59d4a1', DIAMOND: '#a9a4ff', BRONZE: '#dd996b', PLATINUM: '#79d3db' };
const emblems = import.meta.glob('../assets/riot-ranks/*.png', { eager: true, import: 'default' });
function useDragonVersion() {
  const [version, setVersion] = useState('16.23.1');
  useEffect(() => {
    const controller = new AbortController();
    fetch('https://ddragon.leagueoflegends.com/api/versions.json', { signal: controller.signal })
      .then(response => response.ok && response.json())
      .then(versions => { if (/^\d+\.\d+\.\d+$/.test(versions?.[0])) setVersion(versions[0]); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return version;
}
function ProfileIcon({ id }) {
  const version = useDragonVersion();
  const [failed, setFailed] = useState('');
  const src = 'https://ddragon.leagueoflegends.com/cdn/' + version + '/img/profileicon/' + id + '.png';
  return src !== failed && <img className="rank-profile-icon" src={src} alt="" onError={() => setFailed(src)}/>;
}
function gameTool(tool, output) {
  if (output.config) return {config: output.game === 'valorant' ? {...output.config,queue:'valorant'} : output.config, rank: output.game === 'valorant' ? {tier:output.manualRank,stats:output.manualStats} : output.rank};
  if (!tool || !output.game) return tool;
  const queue = outputQueue(output, tool.config.queue);
  if (output.game === 'valorant') return { config: { ...tool.config, queue: 'valorant' }, rank: { tier: output.manualRank, stats: output.manualStats } };
  return { config: { ...tool.config, queue }, rank: tool.ranks?.[queue] || (queue === tool.config.queue ? tool.rank : null) };
}
function StatControls({ output, queue, change, disabled }) {
  const game = output.game || (queue === 'RANKED_TFT' ? 'tft' : 'lol');
  const labels = game === 'tft' ? tftStatLabels : statLabels;
  const selected = output.visibleStats || [];
  return <fieldset className="rank-stat-controls"><legend>Estadísticas visibles</legend>{statFields(game).map(key => <div key={key}>
    <label><span>{labels[key]}</span><Switch aria-label={labels[key]} disabled={disabled} checked={selected.includes(key)} onCheckedChange={on => change({visibleStats: on ? [...selected,key] : selected.filter(item => item !== key)})}/></label>
    {key === 'recent' && selected.includes(key) && <div className="rank-history-options" role="group" aria-label={labels.recent}>
      <label>Partidas a mostrar
        <select className="input" disabled={disabled} value={output.historyLimit || 10} onChange={e => change({historyLimit:Number(e.target.value)})}>
          <option value="5">5 partidas</option><option value="10">10 partidas</option>
        </select>
      </label>
      {game === 'lol' && <label>Iconos de campeones<Switch aria-label="Iconos de campeones" disabled={disabled} checked={output.championIcons !== false} onCheckedChange={championIcons => change({championIcons})}/></label>}
    </div>}
    {game === 'valorant' && selected.includes(key) && <input aria-label={labels[key] + ' (manual)'} placeholder="Valor manual" maxLength={80} defaultValue={output.manualStats?.[key] || ''} onBlur={e => { if (e.target.value !== (output.manualStats?.[key] || '')) change({manualStats:{...output.manualStats,[key]:e.target.value}}); }}/>}
  </div>)}
  </fieldset>;
}
function MatchHistory({ history, championIcons }) {
  const version = useDragonVersion();
  const wins = history.filter(game => game.win).length;
  return <><div className="rank-history-summary"><b data-outcome="win">{wins} V</b><b data-outcome="loss">{history.length-wins} D</b><b>{Math.round(100*wins/history.length)} %</b></div>
    <ol className="rank-history" data-icons={championIcons} aria-label="Partidas, de más reciente a más antigua">{history.map(({champion,win},index) => {
      const result = win ? 'Victoria' : 'Derrota';
      const name = champion === 'FiddleSticks' ? 'Fiddlesticks' : champion;
      const label = (name || 'Campeón desconocido') + ' · ' + result;
      return <li key={index} data-outcome={win ? 'win' : 'loss'} aria-label={label} title={label}>
        {championIcons && name && <img key={version+name} src={'https://ddragon.leagueoflegends.com/cdn/'+version+'/img/champion/'+encodeURIComponent(name)+'.png'} alt="" onError={event => { event.currentTarget.hidden=true; }}/>}
        <i aria-hidden="true">{win ? 'V' : 'D'}</i></li>;
    })}</ol></>;
}
function StyledRankCard({ css, children }) {
  const host = useRef(null);
  const [root, setRoot] = useState(null);
  useLayoutEffect(() => { setRoot(host.current.shadowRoot || host.current.attachShadow({mode:'open'})); }, []);
  return <div className="rank-css-surface" ref={host}>{root && createPortal(<>
    <style>{css}</style>{children}
  </>,root)}</div>;
}
function RankCard({ tool, format = 'horizontal', theme = 'original', visibleStats = [], historyLimit = 10, championIcons = true, fontFamily = 'theme', customCss, stylesheet, cssEnabled = true }) {
  const rank = tool?.rank;
  if (!rank) return null;
  const crest = emblems['../assets/riot-ranks/' + rank.tier.toLowerCase() + '.png'];
  const hasIcon = Number.isSafeInteger(rank.profileIconId);
  const portrait = format === 'vertical';
  const tft = tool.config.queue === 'RANKED_TFT';
  const labels = tft ? tftStatLabels : statLabels;
  const stats = tft ? { ...rank.stats, ...tftHistoryStats(rank.stats?.recent, historyLimit) } : rank.stats;
  const recentCount = stats?.recent?.trim().split(/\s+/).length;
  const historyLabel = tft && recentCount ? (recentCount === 1 ? 'Última clasificatoria' : 'Últimas ' + recentCount + ' clasificatorias') : 'Últimas ' + historyLimit + ' partidas';
  const record = ['wins','losses','winrate'].filter(key => portrait && !tft && visibleStats.includes(key) && rank.stats?.[key] != null);
  const details = visibleStats.filter(key => !record.includes(key) && (!tft || stats?.[key] != null));
  const card = <article className="rank-card" data-format={format} data-theme={theme} data-font={fontFamily} style={{ '--tier-color': colors[rank.tier] || '#cadee6', '--selected-font':fontFamily === 'theme' ? undefined : notificationFontStack(fontFamily) }}>
    {(crest || hasIcon) && <div className="rank-crest" data-framed={Boolean(crest)}>
      {crest && <img className="rank-emblem" src={crest} alt=""/>}
      {hasIcon && <ProfileIcon id={rank.profileIconId}/>}
      {portrait && rank.level && <b className="rank-level" aria-label={'Nivel '+rank.level}>{rank.level}</b>}
    </div>}
    <div className="rank-nameplate"><div className="rank-player" title={tool.config.riotId}>{portrait ? tool.config.riotId.split('#')[0] : tool.config.riotId}</div>
    <strong>{tft && rank.tier === 'UNRANKED' ? 'Sin rango de temporada' : tiers[rank.tier] || rank.tier} {['I','II','III','IV'].includes(rank.division) && !['MASTER','GRANDMASTER','CHALLENGER'].includes(rank.tier) && rank.division} {rank.lp != null && <span>· {rank.lp} LP</span>}</strong>
    {!portrait && <small>{queues[tool.config.queue] || 'Valorant'}</small>}
    {record.length > 0 && <div className="rank-record">{record.map(key => <b key={key} data-outcome={key === 'wins' ? 'win' : key === 'losses' ? 'loss' : undefined} title={statLabels[key]}>{rank.stats[key]}{key === 'wins' ? ' V' : key === 'losses' ? ' D' : ''}</b>)}</div>}</div>
    {details.length > 0 && <dl className="rank-stat-grid">{details.map(key => <div key={key} data-stat={key}><dt>{key === 'recent' ? historyLabel : labels[key]}</dt><dd>{key === 'recent'
      ? rank.stats?.history?.length ? <MatchHistory history={rank.stats.history.slice(0,historyLimit)} championIcons={championIcons}/> : stats?.recent?.trim().split(/[\s,;]+/).slice(0,historyLimit).join(' ') || '—'
      : stats?.[key] ?? '—'}</dd></div>)}</dl>}
  </article>;
  const css = cssEnabled ? rankStylesheet({stylesheet,customCss},rankStyles) : rankStyles;
  return <><NotificationFontResource family={fontFamily}/>{css !== rankStyles ? <StyledRankCard css={css}>{card}</StyledRankCard> : card}</>;
}

export function RiotOutput() {
  const { state } = useStudio('riot');
  useEffect(() => {
    document.documentElement.classList.add('rank-output');
    return () => document.documentElement.classList.remove('rank-output');
  }, []);
  const tool = state?.tools.riot;
  const id = new URLSearchParams(location.search).get('design') || primaryRankOutput.id;
  const output = (tool?.outputs || [primaryRankOutput]).find(item => item.id === id);
  return output && <RankCard tool={gameTool(tool, output)} {...output}/>;
}

function RankPreview({ tool, ...design }) {
  const sample = { rank: { tier: 'GOLD', division: 'IV', lp: 62, profileIconId:685, level:101, stats:{wins:82,losses:42,winrate:'66.1%'} }, config: { ...tool.config, riotId: tool.config.riotId || 'Jugador#LAN' } };
  return <><div className="rank-preview" aria-label="Vista previa"><RankCard tool={tool.rank ? tool : sample} {...design}/></div>
    {!tool.rank && <small className="help">Vista previa con un rango de ejemplo.</small>}</>;
}

function OutputEditor({ initial, tool, api, close }) {
  const dialog = useRef(null);
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    if (await api('riot/output', {id:draft.id,game:draft.game,config:draft.config})) close(draft.id);
    else setSaving(false);
  }
  return <dialog ref={dialog} className="rank-dialog" aria-labelledby="rank-design-title" onCancel={event => { event.preventDefault(); if (!saving) close(); }}>
    <form onSubmit={save}>
      <h2 id="rank-design-title">{rankGames[draft.game] || 'Diseño de salida'}</h2>
      <label>Cuenta de Riot<input required autoFocus placeholder="Jugador#LAN" value={draft.config.riotId} onChange={e => setDraft({...draft, config:{...draft.config,riotId:e.target.value}})}/></label>
      <label>Servidor<select value={draft.config.region} onChange={e => setDraft({...draft,config:{...draft.config,region:e.target.value}})}>{Object.keys(draft.game === 'valorant' ? valorantServers : regions).map(id => <option key={id} value={id}>{serverNames[id] || id.toUpperCase()}</option>)}</select></label>
      <div className="actions"><Button type="button" variant="outline" disabled={saving} onClick={close}>Cancelar</Button><Button type="submit" disabled={saving || !draft.config.riotId.trim()}>Guardar cuenta</Button></div>
    </form>
  </dialog>;
}

function useDialogDismiss(open, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const key = event => { if (event.key === 'Escape') close.current(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);
}

function DeleteOutputDialog({ output, deleting, onCancel, onConfirm }) {
  useDialogDismiss(Boolean(output), onCancel);
  if (!output) return null;
  const name = output.config.riotId || output.name || rankGames[output.game];
  return <Dialog open onClose={onCancel} className="rank-confirm" backdropClassName="rank-confirm-backdrop" aria-labelledby="rank-delete-title">
    <span className="rank-confirm-icon"><Trash2 size={20}/></span>
    <h2 id="rank-delete-title">Eliminar salida</h2>
    <p>La salida de «{name}» dejará de aparecer en el directo. Esta acción no se puede deshacer.</p>
    <div className="rank-confirm-actions">
      <Button variant="outline" onClick={onCancel} disabled={deleting}>Cancelar</Button>
      <Button variant="destructive" onClick={onConfirm} disabled={deleting}>{deleting ? 'Eliminando…' : 'Eliminar salida'}</Button>
    </div>
  </Dialog>;
}

function ThemePicker({output,change,disabled}) {
  return <label>Tema de la tarjeta<select className="input" disabled={disabled} value={output.theme || 'original'} onChange={event => change({theme:event.target.value})}>{Object.entries(rankThemes).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>;
}
function legacyOutput(tool, item) {
  if (item.config) return item;
  const base = tool.config || { riotId:'', region:'la1', queue:'RANKED_SOLO_5x5' };
  const queue = outputQueue(item,base.queue);
  return { ...item, game:item.game || (queue === 'RANKED_TFT' ? 'tft' : 'lol'),
    config:{ ...base, queue }, rank:tool.ranks?.[queue] || (queue === base.queue ? tool.rank : null) };
}
export function RiotStudio({ tool, api, notice, fonts, online }) {

  const [editing, setEditing] = useState(null);
  const [picking, setPicking] = useState(false);
  const [tab, setTab] = useState('outputs');
  const [selected, setSelected] = useState(primaryRankOutput.id);
  const legacy = Object.hasOwn(tool,'ranks') || tool.outputs?.some(item => !item.config);
  const outputs = (tool.outputs || []).map(item => legacyOutput(tool,item));
  const preview = outputs.find(output => output.id === selected) || outputs[0];
  const [cssDrafts, setCssDrafts] = useState({});
  const savedCss = rankStylesheet(preview,rankStyles);
  useEffect(() => {
    if (!preview || cssDrafts[preview.id] !== savedCss) return;
    setCssDrafts(current => {
      const next = {...current};
      delete next[preview.id];
      return next;
    });
  }, [preview?.id, savedCss, cssDrafts]);
  const css = cssDrafts[preview?.id] ?? savedCss;
  let cssError = '';
  try { validateRankStylesheet(css); } catch (error) { cssError = error.message; }
  const origin = useOutputOrigin();
  function riotApi(action, body) {
    if (legacy) {
      notice('Para guardar cambios, reinicia Stream Buddy con Iniciar.cmd.', { type:'warning' });
      return Promise.resolve(false);
    }
    return api(action, body);
  }
  const outputUrl = preview && origin + rankCardUrl(preview.id);
  const [changingFormat, setChangingFormat] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const removing = outputs.find(output => output.id === removingId) || null;
  async function updateDesign(patch) {
    setChangingFormat(true);
    const result = await riotApi('riot/output', { id:preview.id, ...patch });
    setChangingFormat(false);
    return result;
  }
  async function removeOutput() {
    if (!removing || deleting) return;
    setDeleting(true);
    const removed = await riotApi('riot/delete', { id:removing.id });
    setDeleting(false);
    if (removed !== false) setRemovingId(null);
  }
  return <section className="rank-editor spotify-studio"><ModuleHeader module="riot" guide="riot-heading" title="Tarjeta de rango"
    subtitle="Configura la tarjeta de clasificación que aparecerá en tu directo."
    actions={<>
      <ModuleTourButton module="riot"/>
      {preview && <OutputLinks size="sm" iconSize={14} url={outputUrl} notice={notice}/>}
    </>}/>
    {legacy && <Card role="status">Estás viendo tus salidas guardadas. Vuelve a iniciar Stream Buddy con Iniciar.cmd para activar la edición de cuentas por salida.</Card>}
    <div className="spotify-workspace"><Card className="spotify-preview-panel" aria-label="Vista previa y enlace de salida" data-guide="riot-preview">
      <div className="rank-list-heading"><h2>Vista previa</h2><span className="rank-format-tag">{rankFormats[preview?.format]}</span></div>
      {preview ? <><RankPreview tool={gameTool(tool, preview)} {...preview} stylesheet={cssError ? savedCss : css}/>
      <div className="spotify-broadcast" data-guide="riot-output"><h3>Enlace para el directo</h3><p className="help">Usa la salida «{preview.name}» como fuente de navegador en TikTok LIVE Studio.</p>
      <details><summary>Ver URL</summary><code>{outputUrl}</code></details></div></> : <p>Añade una salida para ver su tarjeta.</p>}</Card>
    <Card className="spotify-settings" data-guide="riot-settings"><h2>Ajustes del widget</h2>
    <Tabs value={tab} onValueChange={setTab} className="editor-tabs"><TabsList className="tabs-list editor-tabs-list spotify-tabs" aria-label="Ajustes de rango"><TabsTrigger value="outputs"><MonitorPlay size={15} aria-hidden="true"/><span>Salidas</span></TabsTrigger><TabsTrigger value="design" disabled={!preview}><Palette size={15} aria-hidden="true"/><span>Diseño</span></TabsTrigger><TabsTrigger value="advanced" disabled={!preview}><Code2 size={15} aria-hidden="true"/><span>Avanzado</span></TabsTrigger></TabsList>
    <TabsContent value="outputs"><div className="rank-list-heading"><h3>Salidas por juego</h3><Button size="sm" aria-expanded={picking} onClick={() => setPicking(!picking)}><Plus size={14}/>Añadir salida</Button></div>
    {picking && <fieldset className="rank-game-picker"><legend>Elige el juego</legend>{Object.entries(rankGames).filter(([game]) => game !== 'valorant').map(([game, name]) => <Button key={game} size="sm" variant="outline" onClick={() => {
      setPicking(false);
      setEditing({ id: crypto.randomUUID(), game, config:{riotId:'',region:game === 'valorant' ? 'latam' : 'la1'} });
    }}>{name}</Button>)}</fieldset>}
    <ul className="rank-list">{outputs.map(item => <li key={item.id} data-game={item.game} data-selected={preview.id === item.id}>
      <button type="button" className="rank-select-row" aria-pressed={preview.id === item.id} onClick={() => setSelected(item.id)}><strong>{item.config.riotId || item.name}</strong><small>{rankGames[item.game]} · {serverNames[item.config.region] || item.config.region.toUpperCase()} · {rankFormats[item.format]}</small></button>
      {item.game === 'valorant'
        ? <Button size="sm" variant="outline" onClick={() => { setSelected(item.id); setTab('design'); }}>Editar estadísticas</Button>
        : <Button size="sm" variant="outline" disabled={item.pending} onClick={() => void riotApi('riot/refresh',{id:item.id})}>{item.pending ? 'Actualizando…' : 'Actualizar'}</Button>}
      <Button size="sm" variant="outline" onClick={() => setRemovingId(item.id)}>Eliminar</Button>
      {item.error && <small role="alert">{item.error}</small>}
      <Button size="sm" variant="outline" className="rank-edit-row" onClick={() => { setSelected(item.id); setEditing(item); }} aria-label={'Editar ' + item.name}><Pencil size={14}/>Editar</Button>
    </li>)}</ul></TabsContent>
    <TabsContent value="design">{preview && <div className="spotify-form"><label>Salida<select className="input" value={preview.id} onChange={event => setSelected(event.target.value)}>{outputs.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      {preview.game === 'lol' && <label>Cola<select className="input" value={preview.config.queue} onChange={e => updateDesign({queue:e.target.value})}>{Object.entries(queues).filter(([id]) => id !== 'RANKED_TFT').map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
      {preview.game === 'valorant' && <label>Rango manual<select className="input" value={preview.manualRank} onChange={e => updateDesign({manualRank:e.target.value})}>{valorantRanks.map(name => <option key={name}>{name}</option>)}</select></label>}
      <fieldset className="spotify-choices"><legend>Formato de la tarjeta</legend><div>{Object.entries(rankFormats).map(([id,label]) =>
        <button type="button" key={id} disabled={changingFormat} aria-pressed={preview.format === id} onClick={() => updateDesign({format:id})}><span className={'spotify-mini mini-' + id} aria-hidden="true"><i/><b/><em/></span><span>{label}</span></button>)}</div></fieldset>
      <ThemePicker output={preview} disabled={changingFormat} change={updateDesign}/>
      <label>Fuente del texto<select className="input" disabled={changingFormat} value={preview.fontFamily || 'theme'} onChange={e => updateDesign({fontFamily:e.target.value})}>
        <option value="theme">Fuente del diseño</option>
        {[...systemFonts, ...googleFontOptions(fonts,preview.fontFamily)].map(([id,name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <NotificationFonts fonts={fonts} api={api} online={online && !legacy} select={fontFamily => updateDesign({fontFamily})}/>
      <StatControls key={preview.id} output={preview} queue={preview.config.queue} disabled={changingFormat} change={updateDesign}/></div>}
    </TabsContent>
    <TabsContent value="advanced">{preview && <div className="spotify-form">
      <h3>CSS de {preview.name}</h3>
      <ToggleRow label="Aplicar CSS personalizado" checked={preview.cssEnabled !== false} onCheckedChange={cssEnabled => updateDesign({cssEnabled})}/>
      <label>Hoja de estilos de la tarjeta
        <textarea className="rank-css-editor" rows={22} value={css} maxLength={rankStylesheetLimit} spellCheck={false} autoCapitalize="off"
          onChange={event => setCssDrafts({...cssDrafts,[preview.id]:event.target.value})}/>
      </label>
      <p className="help">Edita las reglas generales en .rank-card y las de cada formato o tema en los selectores data-format y data-theme. Guarda para aplicar los cambios al directo.</p>
      {cssError && <p role="alert">{cssError}</p>}
      <div className="actions"><Button disabled={changingFormat || !!cssError || css === savedCss} onClick={() => updateDesign({stylesheet:css === rankStyles ? null : css})}>Guardar CSS</Button>
        <Button variant="outline" disabled={css === rankStyles} onClick={() => setCssDrafts({...cssDrafts,[preview.id]:rankStyles})}>Restaurar CSS original</Button></div>
      <WidgetThemeTools widget="riot" style={preview.theme || 'original'} css={css} appearance={widgetThemeAppearance('riot', preview)}
        hasCss={Boolean(preview.stylesheet || preview.customCss)} notice={notice}
        onImport={async theme => {
          const saved = await updateDesign(riotThemePatch(theme));
          if (saved === false) throw new Error('No se pudo guardar el tema en esta salida.');
          setCssDrafts(current => { const next = {...current}; delete next[preview.id]; return next; });
        }}/>
    </div>}</TabsContent></Tabs></Card></div>
    <DeleteOutputDialog output={removing} deleting={deleting} onCancel={() => setRemovingId(null)} onConfirm={removeOutput}/>
    {editing && <OutputEditor initial={editing} tool={tool} api={riotApi} close={id => { if (typeof id === 'string') setSelected(id); setEditing(null); }}/>}
    <small>Stream Buddy no cuenta con el respaldo de Riot Games ni refleja los puntos de vista u opiniones de Riot Games o de quienes participan oficialmente en la producción o gestión de sus propiedades. Riot Games y todas sus propiedades asociadas son marcas comerciales o marcas registradas de Riot Games, Inc.</small>
  </section>;
}
