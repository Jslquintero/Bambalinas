import { useOutputOrigin } from '../hooks/use-output-origin';
import { boardStyle, resolveWidth } from '../lib/widget-css';
import { WidgetCssEditor } from './css-reference';
import { EditorTabs } from './editor-tabs';
import { downloadFile } from '../lib/download-file';
import { DownloadButton } from './ui/download-button';
import { OutputLinks } from './output-controls';
import { ModuleHeader } from './module-header';
import { ModuleTourButton } from './module-tour';
import { createPortal } from 'react-dom';
import boardCSS from './auction.css?raw';
import effectsCSS from './text-effects.css?raw';
import { validateThemeCSS } from '../../../shared/custom-themes';
import { applySimpleWidgetTheme, widgetThemeAppearance } from '../../../shared/widget-themes';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Code2, Crown, Gavel, Play, RotateCcw, Ruler, SkipForward, Sparkles, Square, Timer, Trophy } from 'lucide-react';
import { Badge, Button, Card, Input, Select } from './ui';
import { Field, NumberSettings, OverlayColors, Toggle, WidthSetting } from './fields';
import { TextEffectSettings } from './text-effects';
import { useStudio } from '../hooks/use-studio';
import { useOutputBoard } from '../hooks/use-output-board';
import { useNotificationSettings } from '../hooks/use-notification-settings';
import { cycleSample } from '../lib/sample-rows';
import { defaultAuction, validateAuction, auctionOutputPath, safeAvatar, auctionStyles, auctionPresets } from '../../../modules/auction/config';
import './auction.css';
import { EditorViewSwitch } from './editor-view-switch';
import { AutoFitPreview } from './auto-fit-preview';
import './editor-workspace.css';
import './auction-editor.css';
import { AuctionAmount, useAuctionClock, useAuctionMotion, useAuctionDemo, auctionSample } from './auction-motion';

const storage = { key: 'live-studio.auction.pending.v1', validate: validateAuction, migrate: validateAuction, action: 'auction/save' };
const statusText = { idle: 'Sin iniciar', live: 'En vivo', ended: 'Cerrada' };
const number = value => Number(value || 0).toLocaleString('es');

function AuctionAvatar({ user }) {
  const [failed, setFailed] = useState('');
  const src = safeAvatar(user.avatar);
  return <span className="auction-avatar">{src && failed !== src ? <img src={src} alt={'Foto de ' + user.name} referrerPolicy="no-referrer" onError={() => setFailed(src)}/> : <span aria-label={'Sin foto de ' + user.name}>{Array.from(user.name || '?')[0].toUpperCase()}</span>}</span>;
}

function AuctionCSSSurface({ css, children }) {
  const host = useRef(null), [root, setRoot] = useState(null);
  useLayoutEffect(() => setRoot(host.current.shadowRoot || host.current.attachShadow({ mode: 'open' })), []);
  return <div className="auction-css-surface" ref={host}>{root && createPortal(<><style>{boardCSS}</style><style>{effectsCSS}</style><style>{css}</style>{children}</>, root)}</div>;
}

export function AuctionBoard(props) {
  const config = { ...defaultAuction, ...props.config };
  let css = ''; try { if (config.cssEnabled) css = validateThemeCSS(config.customCss); } catch {}
  const board = <AuctionBoardContent {...props} config={config}/>;
  return css ? <AuctionCSSSurface css={css}>{board}</AuctionCSSSurface> : board;
}

function AuctionBoardContent({ config, ranking = [], total = 0, participants = 0, leader, winner, status = 'idle', round = 0, itemTitle, endsAt, preview = false, previewWidth }) {
  const clock = useAuctionClock(status, endsAt);
  const list = useAuctionMotion(JSON.stringify([config.enabled, config.limit, config.width, config.fontSize, config.style, status, round, ranking.map(user => [user.id, user.name, user.diamonds])]));
  const layout = useOutputBoard(config, { previewWidth, active: config.enabled || preview, signature: JSON.stringify([config.limit, status, round, ranking.map(user => [user.id, user.name, user.diamonds])]) });
  if (!config.enabled && !preview) return null;
  const rows = ranking.slice(0, config.limit), top = leader || rows[0] || null;
  return <section ref={layout.ref} className={'auction-board auction-style-' + config.style + (config.pulseLeader ? ' auction-pulse-leader' : '')} data-text-effect={config.textEffect || 'solid'} aria-label="Subasta en directo"
    style={boardStyle('auction', { ...config, width: layout.width, fontSize: layout.fontSize })}>
    {config.showTitle && <header className="auction-head">
      <Gavel aria-hidden="true"/>
      <div><strong className="auction-title sb-text-fx">{config.title}</strong><span className="auction-round">{round > 0 ? 'Ronda ' + round : 'Subasta'}</span></div>
      <span className={'auction-status auction-status-' + status}>{statusText[status]}</span>
    </header>}
    {config.showItem && <div className="auction-lot"><span className="auction-lot-label">{round > 0 ? 'Lote ' + round : 'Lote'}</span><strong className="auction-lot-name">{itemTitle || config.itemTitle}</strong></div>}
    <div className={'auction-current' + (top ? ' has-leader' : '')}>
      {top && <Crown className="auction-current-crown" role="img" aria-label="Mejor puja"/>}
      {top ? <>
        <AuctionAvatar user={top}/>
        <span><span className="auction-current-label">Mejor puja</span><strong className="auction-winner sb-text-fx">{top.name}</strong></span>
        <strong className="auction-value"><AuctionAmount value={top.diamonds}/><small>◆</small></strong>
      </> : <p className="auction-empty">{status === 'ended' ? 'La subasta terminó sin pujas.' : 'Esperando la primera puja…'}</p>}
    </div>
    {config.showTimer && <div className={'auction-clock' + (clock.over ? ' is-over' : '')}>
      <Timer aria-hidden="true"/><span>{status === 'live' ? 'Tiempo restante' : status === 'ended' ? 'Subasta cerrada' : 'Inicia la subasta'}</span><strong>{clock.label}</strong>
    </div>}
    {status === 'ended' && winner && <p className="auction-sold"><Trophy aria-hidden="true"/>Gana {winner.name} con {number(winner.diamonds)} ◆</p>}
    {config.showRanking && rows.length > 0 && <ol ref={list}>{rows.map((user, index) => <li key={user.id} data-user-id={user.id} className={index === 0 ? 'is-leader' : ''}>
      <span className="auction-rank">{index + 1}</span>
      <AuctionAvatar user={user}/>
      <span className="auction-name">{user.name}</span>
      <strong className="auction-bid">{number(user.diamonds)} ◆</strong>
    </li>)}</ol>}
    {config.showTotal && <footer className="auction-total">{number(total)} diamantes · {number(participants)} pujas</footer>}
  </section>;
}

export function AuctionOutput() {
  const { state, online } = useStudio('auction');
  const tool = state?.tools?.auction;
  useEffect(() => { document.documentElement.classList.add('auction-output'); document.documentElement.style.colorScheme = 'normal'; return () => { document.documentElement.classList.remove('auction-output'); document.documentElement.style.removeProperty('color-scheme'); }; }, []);
  const preview = tool?.config?.previewInOutput && tool.status === 'idle' && !(tool?.ranking?.length);
  const previewRows = preview ? cycleSample(auctionSample, tool?.config?.limit ?? 5, ['diamonds', 'gifts']) : null;
  return <div className={'auction-stage ' + (tool?.config?.position || 'top-right')}>{online && tool && <AuctionBoard config={tool.config}
    ranking={previewRows || tool.ranking}
    total={previewRows ? previewRows.reduce((sum, user) => sum + Number(user.diamonds || 0), 0) : tool.total}
    participants={previewRows ? previewRows.length : tool.participants}
    leader={previewRows ? previewRows[0] : tool.leader}
    winner={tool.winner} status={tool.status} round={tool.round} itemTitle={tool.itemTitle} endsAt={tool.endsAt}/>}</div>;
}

export function AuctionStudio({ tool, api, notice, online, connected }) {
  const outputOrigin = useOutputOrigin();
  const { config, setConfig, dirty, saving, error } = useNotificationSettings(tool.config, tool.revision, api, online, storage);
  const [reset, setReset] = useState(false), [mobileView, setMobileView] = useState('editor'), [designTab, setDesignTab] = useState('size');
  const demo = Boolean(config.previewInOutput);
  const demoSeed = useMemo(() => cycleSample(auctionSample, config.limit, ['diamonds', 'gifts']), [config.limit]);
  const demoRows = useAuctionDemo(demo, demoSeed);
  const [previewEndsAt, setPreviewEndsAt] = useState(0);
  useEffect(() => {
    if (demo) setPreviewEndsAt(Number(config.duration) > 0 ? Date.now() + Number(config.duration) * 1000 : 0);
  }, [demo, config.duration]);
  const demoTotal = demoRows.reduce((sum, row) => sum + Number(row.diamonds || 0), 0);
  const status = tool.status || 'idle';
  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));
  const act = async (action, message) => { if (await api(action)) notice(message); };
  const url = new URL(auctionOutputPath, outputOrigin).href;
  const ranking = demo ? demoRows : tool.ranking || [];
  const leader = demo ? demoRows[0] : tool.leader;
  const total = demo ? demoTotal : tool.total || 0;
  const participants = demo ? demoRows.length : tool.participants || 0;
  const previewWidth = config.widthMode === 'percent' ? 1920 : Number(config.width) || 560;

  return <div className="auction-editor editor-workspace">
    <ModuleHeader module="auction" guide="auction-header" title="Subasta"
      subtitle="Los espectadores pujan con regalos y compiten por el primer puesto de cada ronda."
      connected={connected}
      statusText={connected ? 'Recibiendo pujas del LIVE.' : 'Conecta TikTok para recibir pujas.'}
      actions={<>
        <ModuleTourButton module="auction"/>
        <OutputLinks notice={notice} url={url} message="Enlace de Subasta copiado." iconSize={15} size="sm"/>
      </>}/>
    <EditorViewSwitch view={mobileView} change={setMobileView} editorLabel="Diseño" monitorLabel="Vista previa y control"/>
    <div className="editor-workspace-grid" data-view={mobileView}>
      <Card className="auction-settings editor-workspace-settings" data-guide="auction-design">
        <div className="auction-editor-heading"><h2>Diseño de la subasta</h2><Toggle name="enabled" label="Mostrar subasta en el directo" settings={config} update={update}/></div>
        <div className="auction-editor-fields">
          <Field label="Estilo">{id => <Select id={id} value={config.style || 'classic'} onChange={event => {
            const style = event.target.value;
            setConfig(current => {
              const { width, fontSize, color, widthMode, widthPercent, ...preset } = auctionPresets[style];
              return { ...current, ...preset, style };
            });
          }}>{auctionStyles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
          <Field label="Posición">{id => <Select id={id} value={config.position} onChange={event => update('position', event.target.value)}>{[['top-left', 'Arriba · izquierda'], ['top-center', 'Arriba · centro'], ['top-right', 'Arriba · derecha'], ['bottom-left', 'Abajo · izquierda'], ['bottom-center', 'Abajo · centro'], ['bottom-right', 'Abajo · derecha']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
          <Field label="Título">{id => <Input id={id} value={config.title} maxLength={80} onChange={event => update('title', event.target.value)}/>}</Field>
          <Field label="Título del lote">{id => <Input id={id} value={config.itemTitle} maxLength={80} onChange={event => update('itemTitle', event.target.value)}/>}</Field>
          <NumberSettings fields={[['duration', 'Duración · segundos', 0, 7200], ['limit', 'Pujas visibles', 1, 10]]} settings={config} update={update}/>
          <p className="help" style={{ gridColumn: '1 / -1', margin: 0 }}>Duración 0 significa sin límite. Al iniciar una ronda se borran las pujas anteriores.</p>
        </div>
        <div className="auction-editor-fields auction-display-options">
          <Toggle name="showTitle" label="Mostrar título" settings={{ ...defaultAuction, ...config }} update={update}/>
          <Toggle name="showItem" label="Mostrar lote" settings={{ ...defaultAuction, ...config }} update={update}/>
          <Toggle name="showTimer" label="Mostrar tiempo restante" settings={{ ...defaultAuction, ...config }} update={update}/>
          <Toggle name="showRanking" label="Mostrar lista de pujas" settings={{ ...defaultAuction, ...config }} update={update}/>
          <Toggle name="showTotal" label="Mostrar total de diamantes" settings={{ ...defaultAuction, ...config }} update={update}/>
        </div>
        <OverlayColors settings={config} update={update}/>
        <EditorTabs
          label="Ajustes de diseño de la subasta"
          value={designTab}
          onChange={setDesignTab}
          className="auction-tabs"
          tabs={[
            {
              id: 'size',
              label: 'Medidas',
              icon: Ruler,
              content: <div className="auction-tab-body">
                <div className="form-row"><WidthSetting settings={config} update={update}/></div>
                <NumberSettings fields={[['fontSize', 'Tamaño de texto · px', 16, 96], ['opacity', 'Opacidad del fondo · %', 0, 100], ['borderOpacity', 'Opacidad del borde · %', 0, 100], ['radius', 'Bordes redondeados · px', 0, 80]]} settings={config} update={update}/>
                <p className="help">Si no caben todas las filas, el texto se reduce automáticamente; el ancho se mantiene.</p>
                <Button variant="outline" size="sm" onClick={() => setConfig(current => ({ ...current, widthMode: 'px', fontSize: Math.max(30, Number(current.fontSize) || 30), width: Math.max(420, Number(current.width) || 420), color: '#ffffff' }))}>Mejorar lectura en móvil</Button>
              </div>,
            },
            {
              id: 'effects',
              label: 'Efectos',
              icon: Sparkles,
              content: <div className="auction-editor-fields auction-display-options">
                <TextEffectSettings settings={{ ...defaultAuction, ...config }} update={update} hint="Se aplica al título y al ganador de la ronda."/>
                <Toggle name="pulseLeader" label="Corona animada del líder" settings={{ ...defaultAuction, ...config }} update={update}/>
              </div>,
            },
            {
              id: 'css',
              label: 'CSS',
              icon: Code2,
              content: <div className="auction-tab-body">
                <WidgetCssEditor css={config.customCss} change={value => update('customCss', value)}
                  enabled={config.cssEnabled} onEnabledChange={value => update('cssEnabled', value)}
                  selector=".auction-board" properties={boardStyle('auction', { ...config, width: resolveWidth(config) })}
                  selectors={['head', 'title', 'round', 'status', 'lot', 'lot-label', 'lot-name', 'current', 'current-crown', 'current-label', 'winner', 'value', 'empty', 'clock', 'sold', 'rank', 'avatar', 'name', 'bid', 'total'].map(name => '.auction-' + name).concat('.auction-board > ol > li')}
                  widget="auction" style={config.style} appearance={widgetThemeAppearance('auction', config)} notice={notice}
                  onImportTheme={theme => setConfig(current => applySimpleWidgetTheme('auction', current, theme))}/>
              </div>,
            },
          ]}
        />
        <p role="status" className={error ? 'error' : 'help'}>{error || (saving ? 'Guardando…' : dirty ? online ? 'Pendiente de autoguardado' : 'Pendiente de conexión' : 'Configuración guardada')}</p>
      </Card>
      <div className="auction-monitor editor-workspace-monitor">
        <Card data-guide="auction-preview">
          <div className="auction-editor-heading"><h2>Vista previa</h2>
            <Toggle name="previewInOutput" label="Ver ejemplo" settings={{ ...defaultAuction, ...config }} update={update}
              description="También se muestra en la salida solo con la ronda sin iniciar y sin pujas, hasta que llegue el primer dato real."/>
          </div>
          <AutoFitPreview width={previewWidth} className={'auction-preview auction-preview-' + config.position.split('-')[1]}>
            <AuctionBoard key={demo ? 'demo' : 'live'} config={config} previewWidth={previewWidth} ranking={ranking} total={total} participants={participants} leader={leader}
              winner={demo ? demoRows[0] : tool.winner} status={demo ? 'live' : status} round={demo ? 1 : tool.round} itemTitle={demo ? config.itemTitle : tool.itemTitle} endsAt={demo ? previewEndsAt : tool.endsAt} preview/>
          </AutoFitPreview>
        </Card>
        <Card data-guide="auction-control">
          <div className="auction-editor-heading"><h2>Control de la subasta</h2><Badge className={status === 'live' ? 'success' : ''}>{statusText[status]}</Badge></div>
          <p className="auction-totals"><strong>Ronda {tool.round || 0}</strong><span>{tool.channel && '@' + tool.channel}</span><span><strong>{number(tool.total)}</strong> diamantes</span><span><strong>{number(tool.participants)}</strong> pujas</span></p>
          <p className="help">{tool.updatedAt ? 'Última puja a las ' + new Date(tool.updatedAt).toLocaleTimeString('es') : 'Esperando la primera puja'}</p>
          {status === 'ended' && tool.winner && <p className="help">Ganador: <strong>{tool.winner.name}</strong> con {number(tool.winner.diamonds)} diamantes.</p>}
          {tool.error && <p className="error">{tool.error}</p>}
          <div className="actions auction-controls">
            {status === 'live'
              ? <Button disabled={!online} onClick={() => act('auction/end', 'Subasta cerrada.')}><Square size={15}/>Cerrar subasta</Button>
              : <Button disabled={!online} onClick={() => act('auction/start', 'Subasta iniciada.')}><Play size={15}/>{status === 'ended' ? 'Nueva ronda' : 'Iniciar subasta'}</Button>}
            <Button variant="outline" size="sm" disabled={!online} onClick={() => act('auction/next', 'Nueva ronda iniciada.')}><SkipForward size={15}/>Siguiente ronda</Button>
            <DownloadButton disabled={!online} onClick={async () => {
              try {
                const data = await api('auction/export');
                if (!data) return;
                const result = await downloadFile('subasta-ronda-' + (tool.round || 0) + '.json', JSON.stringify(data, null, 2), 'application/json');
                if (result.saved) notice('Resultados de la subasta guardados.');
              } catch (error) {
                notice(error?.message || 'No se pudieron guardar los resultados.', { type: 'error' });
              }
            }}>Descargar resultados</DownloadButton>
          </div>
          {reset ? <div className="auction-reset-confirm" role="alert"><p>¿Reiniciar la subasta? Se borrarán las pujas y los ganadores; el diseño se conservará.</p><div className="actions"><Button disabled={!online} onClick={async () => { if (await api('auction/reset')) { setReset(false); notice('Subasta reiniciada.'); } }}>Confirmar reinicio</Button><Button variant="outline" onClick={() => setReset(false)}>Cancelar</Button></div></div>
            : <Button variant="outline" size="sm" disabled={!online} onClick={() => setReset(true)}><RotateCcw size={16}/>Reiniciar subasta</Button>}
          <p className="help">Los regalos recibidos con TikTok conectado suman su valor en diamantes como pujas. El líder es quien más diamantes acumula en la ronda.</p>
        </Card>
      </div>
    </div>
  </div>;
}
