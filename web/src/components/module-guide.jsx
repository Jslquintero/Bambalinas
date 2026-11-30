import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, RotateCcw, Sparkles, X } from 'lucide-react';
import { Badge, Button, Card } from './ui';
import { guideFor } from '../lib/module-guides';
import { readModuleGuide, writeModuleGuide } from '../lib/onboarding';
import './module-guide.css';

const emptyGuide = { dismissed: false, completed: false, steps: {} };

export function useModuleGuide(module, context = {}) {
  const definition = guideFor(module);
  const initial = useRef(null);
  if (!initial.current) initial.current = readModuleGuide(module);
  const [saved, setSaved] = useState(initial.current);
  const [open, setOpen] = useState(() => !initial.current.dismissed && !initial.current.completed);
  const contextRef = useRef(context);
  contextRef.current = context;

  const steps = useMemo(() => (definition?.steps ?? []).map(step => {
    const automatic = step.done ? Boolean(step.done(context)) : false;
    return { ...step, done: automatic || saved.steps[step.id] === true };
  }), [definition, context, saved.steps]);

  const signature = steps.map(step => step.id + ':' + step.done).join('|');
  useEffect(() => {
    if (!definition) return;
    setSaved(previous => {
      const missing = definition.steps.filter(step => step.done?.(contextRef.current) && previous.steps[step.id] !== true);
      if (!missing.length) return previous;
      const next = { ...previous, steps: { ...previous.steps, ...Object.fromEntries(missing.map(step => [step.id, true])) } };
      writeModuleGuide(module, next);
      return next;
    });
  }, [definition, module, signature]);

  const doneCount = steps.filter(step => step.done).length;
  const total = steps.length;
  const completed = total > 0 && doneCount === total;

  useEffect(() => {
    if (!completed) return;
    setSaved(previous => {
      if (previous.completed) return previous;
      const next = { ...previous, completed: true };
      writeModuleGuide(module, next);
      return next;
    });
  }, [completed, module]);

  const mark = useCallback(id => {
    setSaved(previous => {
      if (previous.steps[id] === true) return previous;
      const next = { ...previous, steps: { ...previous.steps, [id]: true } };
      writeModuleGuide(module, next);
      return next;
    });
  }, [module]);

  const copyStepId = definition?.steps.find(step => step.action === 'copy')?.id ?? 'copy';
  const markCopy = useCallback(() => mark(copyStepId), [copyStepId, mark]);

  const copy = useCallback(async () => {
    const url = contextRef.current.url;
    if (!url) return false;
    try {
      await navigator.clipboard.writeText(url);
      markCopy();
      contextRef.current.notice?.(contextRef.current.copyMessage || 'Enlace copiado.');
      return true;
    } catch {
      contextRef.current.notice?.('Copia este enlace manualmente: ' + url, { type: 'warning', sticky: true });
      return false;
    }
  }, [markCopy]);

  const runAction = useCallback(async step => {
    if (!step?.action) return;
    if (step.action === 'connect') {
      window.dispatchEvent(new CustomEvent('live-studio:connect'));
      return;
    }
    if (step.action === 'copy') {
      await copy();
      return;
    }
    if (step.action === 'manual') {
      mark(step.id);
      return;
    }
    const handler = contextRef.current.actions?.[step.action];
    if (!handler) return;
    try {
      const result = await handler();
      if (result !== false && step.actionMarks !== false) mark(step.id);
    } catch (error) {
      contextRef.current.notice?.(error?.message || 'No se pudo completar la acción.', { type: 'error' });
    }
  }, [copy, mark]);

  const show = useCallback(() => setOpen(true), []);
  const toggle = useCallback(() => setOpen(value => !value), []);
  const dismiss = useCallback(() => {
    setOpen(false);
    setSaved(previous => {
      if (previous.dismissed) return previous;
      const next = { ...previous, dismissed: true };
      writeModuleGuide(module, next);
      return next;
    });
  }, [module]);
  const reset = useCallback(() => {
    const next = { ...emptyGuide, steps: {} };
    writeModuleGuide(module, next);
    setSaved(next);
    setOpen(true);
  }, [module]);

  const scope = String(context.scope ?? '').replace(/[^a-zA-Z0-9_-]/g, '');

  return {
    module,
    id: 'module-guide-' + module + (scope ? '-' + scope : ''),
    definition,
    open,
    total,
    doneCount,
    completed,
    steps,
    show,
    toggle,
    dismiss,
    reset,
    mark,
    markCopy,
    copy,
    runAction,
  };
}

export function ModuleGuideButton({ guide }) {
  if (!guide?.definition) return null;
  const zones = guide.definition.elements?.length ?? 0;
  const label = guide.completed ? 'Guía completada' : 'Guía';
  const detail = zones ? zones + ' zonas' : guide.doneCount + '/' + guide.total;
  return <Button variant="outline" size="sm" className="module-guide-button" onClick={guide.toggle}
    aria-expanded={guide.open} aria-controls={guide.id}
    aria-label={`${guide.open ? 'Cerrar' : 'Abrir'} la guía (${zones ? zones + ' zonas explicadas' : guide.doneCount + ' de ' + guide.total + ' pasos'})`}>
    <CircleHelp size={15}/>{label}<span className="module-guide-count">{detail}</span>
  </Button>;
}

function targetFor(selector, root) {
  if (!selector) return null;
  const element = (root?.querySelector ?? document.querySelector).call(root ?? document, selector);
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return null;
  const style = window.getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden') return null;
  return element;
}

function nextVisible(stops, start, root) {
  for (let index = Math.max(0, start); index < stops.length; index++) {
    if (targetFor(stops[index].selector, root)) return index;
  }
  return -1;
}

function previousVisible(stops, start, root) {
  for (let index = Math.min(start, stops.length - 1); index >= 0; index--) {
    if (targetFor(stops[index].selector, root)) return index;
  }
  return -1;
}

export function ModuleTour({ module, stops, startIndex = 0, root, onClose }) {
  const [index, setIndex] = useState(() => {
    const forward = nextVisible(stops, startIndex, root);
    return forward >= 0 ? forward : previousVisible(stops, startIndex, root);
  });
  const [rect, setRect] = useState(null);
  const current = index >= 0 ? stops[index] : null;
  const close = useCallback(() => onClose?.(), [onClose]);

  useEffect(() => {
    if (index < 0) close();
  }, [index, close]);

  useEffect(() => {
    if (!current) return;
    const element = targetFor(current.selector, root);
    if (!element) return;
    element.scrollIntoView?.({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    const update = () => {
      const target = targetFor(current.selector, root);
      if (!target) {
        setRect(null);
        return;
      }
      const box = target.getBoundingClientRect();
      setRect({ top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12 });
    };
    update();
    const timer = window.setTimeout(update, 320);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [current, root]);

  useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight') go(1);
      if (event.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  function go(step) {
    const next = step > 0 ? nextVisible(stops, index + 1, root) : previousVisible(stops, index - 1, root);
    if (next < 0) close();
    else setIndex(next);
  }

  if (!current) return null;
  const title = current.title;

  return createPortal(<div className="module-tour" data-tour={module}>
    {rect && <div className="module-tour-highlight" style={rect}/>}
    <div className="module-tour-card" role="dialog" aria-modal="true" aria-label={'Recorrido por la pantalla: ' + title}>
      <div className="module-tour-head">
        <Badge><Sparkles size={12}/> Recorrido · {index + 1} de {stops.length}</Badge>
        <Button variant="ghost" size="icon" onClick={close} aria-label="Cerrar recorrido"><X size={17}/></Button>
      </div>
      <h2>{title}</h2>
      <p>{current.description}</p>
      <div className="module-tour-actions">
        <Button variant="ghost" size="sm" onClick={close}>Saltar recorrido</Button>
        <div className="actions">
          <Button variant="outline" size="sm" disabled={index === 0} onClick={() => go(-1)}><ChevronLeft size={14}/>Anterior</Button>
          <Button size="sm" onClick={() => go(1)}>{index >= stops.length - 1 ? 'Terminar' : 'Siguiente'}<ChevronRight size={14}/></Button>
        </div>
      </div>
    </div>
  </div>, document.body);
}

export function ModuleGuide({ guide }) {
  const [busy, setBusy] = useState('');
  const [tour, setTour] = useState(null);
  const cardRef = useRef(null);
  if (!guide?.definition || !guide.open) return null;
  const { definition, steps, doneCount, total } = guide;
  const elements = definition.elements ?? [];

  async function run(step) {
    if (busy) return;
    setBusy(step.id);
    try {
      await guide.runAction(step);
    } finally {
      setBusy('');
    }
  }

  return <Card ref={cardRef} className="module-guide" id={guide.id} data-module={guide.module}>
    <div className="module-guide-heading">
      <div>
        <Badge><Sparkles size={12}/> Guía del módulo</Badge>
        <h2>{definition.title}</h2>
        <p className="help">{definition.intro}</p>
        {definition.note && <p className="module-guide-note">{definition.note}</p>}
      </div>
      <div className="module-guide-progress" aria-label={elements.length ? elements.length + ' zonas explicadas' : 'Primeros pasos: ' + doneCount + ' de ' + total}>
        <strong>{elements.length || doneCount + '/' + total}</strong>
        <span>{elements.length ? 'zonas' : guide.completed ? '¡listo!' : 'primeros pasos'}</span>
      </div>
    </div>

    {elements.length > 0 && <section className="module-guide-map">
      <div className="module-guide-map-heading">
        <div>
          <h3>Qué hace cada parte</h3>
          <p className="help">Estas son las zonas de esta pantalla. Pulsa «Ver» para iluminar una y leer su explicación.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setTour(0)}><Sparkles size={14}/>Hacer recorrido</Button>
      </div>
      <ol className="module-guide-elements">
        {elements.map((element, index) => <li key={element.id}>
          <span className="module-guide-element-index" aria-hidden="true">{index + 1}</span>
          <div>
            <strong>{element.title}</strong>
            <p>{element.description}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setTour(index)}>Ver</Button>
        </li>)}
      </ol>
    </section>}

    <details className="module-guide-start">
      <summary>
        <span>Primeros pasos para dejarlo listo</span>
        <span className="module-guide-start-count">{doneCount}/{total}</span>
        <ChevronDown size={15} aria-hidden="true"/>
      </summary>
      <progress max={total} value={doneCount} aria-label="Progreso de los primeros pasos"/>
      <ol className="module-guide-steps">
        {steps.map((step, index) => <li key={step.id} className={step.done ? 'is-done' : ''}>
          <span className="module-guide-check" aria-hidden="true">{step.done ? <Check size={15}/> : index + 1}</span>
          <div>
            <strong>{step.title}</strong>
            <p>{step.description}</p>
          </div>
          {!step.done && step.action && <Button variant="outline" size="sm" disabled={Boolean(busy)} aria-busy={busy === step.id}
            onClick={() => run(step)}>
            {busy === step.id ? 'Un momento…' : step.actionLabel}
          </Button>}
        </li>)}
      </ol>
    </details>

    {definition.troubleshoot?.length > 0 && <details className="module-guide-help">
      <summary><span><CircleHelp size={14}/>No veo nada en el directo</span><ChevronDown size={14} aria-hidden="true"/></summary>
      <ul>{definition.troubleshoot.map(item => <li key={item}>{item}</li>)}</ul>
    </details>}
    <div className="module-guide-footer">
      <span className="help">Puedes volver a abrir esta guía desde el botón «Guía» de la cabecera.</span>
      <div className="actions">
        <Button variant="ghost" size="sm" onClick={guide.reset}><RotateCcw size={13}/>Reiniciar guía</Button>
        <Button variant="ghost" size="sm" onClick={guide.dismiss}>Ocultar guía</Button>
      </div>
    </div>
    {tour !== null && <ModuleTour module={guide.module} stops={elements} startIndex={tour}
      root={cardRef.current?.closest('.editor-workspace, .layout-studio, .spotify-studio, .ads-editor, .ranking-editor, .voice-grid, main') ?? undefined}
      onClose={() => setTour(null)}/>}
  </Card>;
}
