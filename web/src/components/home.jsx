import { useOutputOrigin } from '../hooks/use-output-origin';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Info, Plug, Search, X } from 'lucide-react';
import { layoutOutputURL } from '../../../shared/layout-url';
import { CopyLinkButton } from './output-controls';
import { FirstRun } from './first-run';
import { Button, Card, Dialog, Input, Select } from './ui';
import { widgetStatus, widgetSummary } from '../lib/widget-status';
import { readOnboarding, writeOnboarding } from '../lib/onboarding';
import './home.css';


function useNow(interval = 10000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(timer);
  }, [interval]);
  return now;
}

function outputFor(module, tool, base, compositionId) {
  if (module.id === 'layout') return layoutOutputURL(base, compositionId);
  const outputUrl = tool?.sourceUrl ?? tool?.url;
  return outputUrl ? new URL(outputUrl, base).href : '';
}

function displayURL(url) {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return (parsed.host + parsed.pathname + parsed.search).replace(/#tiktok\.studio$/, '');
  } catch {
    return url;
  }
}

function displayedStatus(status, connected) {
  if (connected) return { label: 'En pantalla', tone: 'live' };
  if (status.label === 'En pantalla') return { label: 'Lista', tone: 'muted' };
  return status;
}

function statusGroup(status, connected, online, tool) {
  if (connected) return 'live';
  if (!online || !tool || status.tone === 'warn' || /Sin conectar|Sin conexión|No cargado/.test(status.label)) return 'offline';
  return 'ready';
}

const filterOptions = [
  ['all', 'Todas'],
  ['live', 'Conectado'],
  ['offline', 'Sin conectar'],
];

export function Home({ families = [], state, online, open }) {
  const outputOrigin = useOutputOrigin();
  const now = useNow();
  const [onboarding, setOnboarding] = useState(readOnboarding);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [helpOpen, setHelpOpen] = useState(false);
  const updateOnboarding = useCallback(patch => setOnboarding(previous => {
    const next = { ...previous, ...patch };
    writeOnboarding(next);
    return next;
  }), []);

  const entries = useMemo(() => families.flatMap(family => family.items.map(module => {
    const tool = state?.tools?.[module.id];
    const connected = Boolean(state?.outputsConnected?.[module.id]);
    const rawStatus = widgetStatus({ id: module.id, tool, state, online });
    return {
      module,
      tool,
      connected,
      status: displayedStatus(rawStatus, connected),
      group: statusGroup(rawStatus, connected, online, tool),
      meta: tool && online ? widgetSummary({ id: module.id, tool, state, now }) : '',
      output: outputFor(module, tool, outputOrigin),
      familyId: family.id,
      familyTitle: family.title,
    };
  })), [families, state, online, now, outputOrigin]);

  const counts = useMemo(() => ({
    all: entries.length,
    live: entries.filter(entry => entry.group === 'live').length,
    offline: entries.filter(entry => entry.group === 'offline').length,
  }), [entries]);

  const visibleFamilies = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return families.map(family => {
      const items = entries.filter(entry => entry.familyId === family.id
        && (filter === 'all' || entry.group === filter)
        && (!needle || [entry.module.title, entry.module.description, entry.familyTitle, entry.status.label, entry.meta, entry.output]
          .filter(Boolean).some(value => String(value).toLowerCase().includes(needle))))
        .map(entry => entry.module);
      return { ...family, items };
    }).filter(family => family.items.length);
  }, [families, entries, filter, query]);

  const guideOpen = !onboarding.dismissed && !onboarding.completed;

  useEffect(() => {
    if (!helpOpen) return;
    const onKey = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setHelpOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [helpOpen]);

  useEffect(() => {
    const onKey = event => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const input = document.querySelector('.home-search-input');
      if (!input) return;
      event.preventDefault();
      input.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function openTikTok() {
    window.dispatchEvent(new CustomEvent('live-studio:connect'));
  }

  function clearFilters() {
    setQuery('');
    setFilter('all');
  }

  return <div className="home home-dashboard">
    <header className="home-header" data-guide="home-header">
      <div className="home-header-copy">
        <h1 id="outputs-heading">Salidas del directo</h1>
        <p>Copia la URL de una salida y pégala como fuente de navegador en TikTok LIVE Studio.</p>
      </div>
      <Button variant="outline" size="sm" className="home-help-button"
        onClick={() => setHelpOpen(true)} aria-label="Cómo conectar una salida" title="Cómo conectar una salida">
        <Info size={15} aria-hidden="true"/>Cómo conectar
      </Button>
    </header>

    {guideOpen && <FirstRun copied={onboarding.copied} live={counts.live > 0}
      onDismiss={() => updateOnboarding({ dismissed: true })}/>}

    <div className="home-toolbar">
      <div className="home-search">
        <Search size={15} aria-hidden="true"/>
        <Input type="search" className="home-search-input" value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => { if (event.key === 'Escape' && query) setQuery(''); }}
          placeholder="Buscar salida..." aria-label="Buscar salida"/>
        <kbd className="home-search-hint" aria-hidden="true">/</kbd>
      </div>
      <div className="home-filters" role="group" aria-label="Filtrar salidas">
        {filterOptions.map(([id, label]) => <Button key={id} variant="outline" size="sm"
          className="home-filter" aria-pressed={filter === id} onClick={() => setFilter(id)}>
          {label}<span className="home-filter-count">{counts[id]}</span>
        </Button>)}
      </div>
    </div>

    <section className="home-outputs" aria-labelledby="outputs-heading" data-guide="home-outputs">
      <div className="home-widget-families" data-guide="home-families">
      {visibleFamilies.length ? visibleFamilies.map(family => <section className="home-widget-family" key={family.id}>
        <div className="home-family-heading-row">
          <h2 className="home-family-heading">{family.title}</h2>
          <span className="home-family-line" aria-hidden="true"/>
          <span className="home-family-count">{family.items.length} {family.items.length === 1 ? 'salida' : 'salidas'}</span>
        </div>
        <div className="home-widget-list" role="list">
          {family.items.map(module => <WidgetRow key={module.id} module={module} tool={state?.tools[module.id]}
            online={online} open={open} state={state} now={now} onCopied={() => updateOnboarding({ copied: true })}/>)}
        </div>
      </section>) : <Card className="home-empty">
        <strong>No hay salidas que coincidan con la búsqueda.</strong>
        <p className="help">Prueba con otro nombre o cambia el filtro.</p>
        <Button variant="outline" size="sm" onClick={clearFilters}>Limpiar filtros</Button>
      </Card>}
      </div>
    </section>

    <Dialog open={helpOpen} onClose={() => setHelpOpen(false)} className="home-help-dialog"
      backdropClassName="home-help-backdrop" aria-label="Cómo conectar una salida" id="home-help-dialog">
      <div className="home-help-head">
        <div>
          <h2>Cómo conectar una salida</h2>
          <p className="help">Añade una fuente de navegador en TikTok LIVE Studio y pega la URL de la salida.</p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setHelpOpen(false)} aria-label="Cerrar ayuda" title="Cerrar ayuda"><X size={18}/></Button>
      </div>
      <ol className="home-help-steps">
        <li><strong>Copia la URL</strong><span>Elige la salida que quieras emitir y pulsa «Copiar» en su tarjeta.</span></li>
        <li><strong>Pégala en LIVE Studio</strong><span>En TikTok LIVE Studio abre Fuentes → Navegador y pega la URL. Usa 1920 × 1080 y fondo transparente.</span></li>
        <li><strong>Mírala en pantalla</strong><span>Cuando la fuente cargue, la tarjeta pasará a «En pantalla».</span></li>
      </ol>
      <div className="actions home-help-actions">
        <Button variant="outline" onClick={() => { openTikTok(); setHelpOpen(false); }}><Plug size={14} aria-hidden="true"/>Conectar TikTok</Button>
        <Button onClick={() => setHelpOpen(false)}>Entendido</Button>
      </div>
    </Dialog>
  </div>;
}

function WidgetRow({ module, tool, online, open, state, now, onCopied }) {
  const { id, title, color, icon: Icon } = module;
  const [compositionId, setCompositionId] = useState('');
  const base = useOutputOrigin();
  const compositions = tool?.compositions ?? [];
  const composition = compositions.find(item => item.id === compositionId);
  const output = outputFor(module, tool, base, composition?.id);
  const listOutput = tool?.listUrl && new URL(tool.listUrl, base).href;
  const connected = Boolean(state?.outputsConnected?.[id]);
  const status = displayedStatus(widgetStatus({ id, tool, state, online }), connected);
  const meta = tool && online ? widgetSummary({ id, tool, state, now }) : '';

  return <Card className={'home-widget-row' + (connected ? ' is-live' : '')} role="listitem" data-live={connected ? 'true' : undefined}>
    <div className="home-widget-head">
      <span className={`module-icon ${color}`} aria-hidden="true"><Icon size={18}/></span>
      <div className="home-widget-title">
        <h3><button type="button" className="home-widget-open" title={`Configurar ${title}`}
          onClick={() => open(id)}>{title}</button></h3>
      </div>
    </div>
    <div className="home-widget-state">
      {online && <span className={'home-status home-status-' + status.tone}><span className="home-status-dot" aria-hidden="true"/>{status.label}</span>}
      {meta && <span className="home-widget-meta">{meta}</span>}
    </div>
    <div className={'home-widget-url' + (output ? '' : ' is-empty')} title={output || undefined}>
      {output ? <code>{displayURL(output)}</code> : 'Sin salida'}
    </div>
    {id === 'layout' && compositions.length > 0 && <Select className="home-scene-select" aria-label={`Escena de ${title}`}
      title={`Escena de ${title}`} value={composition?.id ?? ''} onChange={event => setCompositionId(event.target.value)}>
      <option value="">Layout principal</option>
      {compositions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </Select>}
    <div className="home-widget-controls">
      {output && <WidgetLinks output={output} listOutput={listOutput} title={composition?.name ?? title} onCopied={onCopied}/>}
    </div>
  </Card>;
}

const copiedMessage = 'URL copiada.';

function WidgetLinks({ output, listOutput, title, onCopied }) {
  const [feedback, setFeedback] = useState(null);
  const current = feedback && [output, listOutput].includes(feedback.url) ? feedback : null;
  const copied = current?.text === copiedMessage;

  useEffect(() => {
    if (feedback?.text !== copiedMessage) return;
    const timer = window.setTimeout(() => setFeedback(null), 2200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  function copyButton(url, label, accessibleLabel, variant = 'outline') {
    const confirmed = copied && current.url === url;
    return <CopyLinkButton url={url} variant={variant} notice={text => {
      setFeedback({ url, text });
      if (text === copiedMessage) onCopied?.();
    }} message={copiedMessage}
      aria-label={accessibleLabel} title={accessibleLabel} size="sm">
      {confirmed ? <Check size={14}/> : <Copy size={14}/>}
      {confirmed ? 'Copiada' : label}
    </CopyLinkButton>;
  }

  return <div className="home-widget-links">
    <div className="home-copy-actions">
      {copyButton(output, 'Copiar', `Copiar URL de ${title}`)}
      {listOutput && copyButton(listOutput, 'Copiar lista', 'Copiar URL de la lista de comandos', 'ghost')}
    </div>
    <span className="home-copy-announcement" role="status">{copied ? copiedMessage : ''}</span>
    {current && !copied && <div className="home-copy-fallback" role="status">
      Copia este enlace manualmente
      <code>{current.url}</code>
    </div>}
  </div>;
}
