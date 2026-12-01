import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, CircleHelp, Sparkles, X } from 'lucide-react';
import { Badge, Button } from './ui';
import { guideFor } from '../lib/module-guides';
import { hasSeenModuleTour, markModuleTourSeen } from '../lib/onboarding';
import './module-tour.css';

function isVisible(element) {
  if (!element) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = window.getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function targetFor(selector, root) {
  if (!selector) return null;
  const elements = root ? root.querySelectorAll(selector) : document.querySelectorAll(selector);
  for (const element of elements) {
    if (isVisible(element)) return element;
  }
  return null;
}

function visibleScope(selector) {
  if (!selector) return document;
  const roots = document.querySelectorAll(selector);
  for (const root of roots) {
    if (isVisible(root)) return root;
  }
  return null;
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

export function ModuleTourButton({ module }) {
  return <Button variant="outline" size="sm" className="module-tour-button"
    title="Ver recorrido de la pantalla" aria-label="Ver recorrido de la pantalla"
    onClick={() => window.dispatchEvent(new CustomEvent('live-studio:tour', { detail: { module } }))}>
    <CircleHelp size={15} aria-hidden="true"/>Recorrido
  </Button>;
}

function ModuleTourView({ definition, module, root, onClose }) {
  const stops = definition.elements;
  const [index, setIndex] = useState(() => nextVisible(stops, 0, root));
  const [rect, setRect] = useState(null);
  const current = index >= 0 ? stops[index] : null;

  useEffect(() => {
    if (index < 0) onClose();
  }, [index, onClose]);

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

  const go = useCallback(direction => {
    const next = direction > 0 ? nextVisible(stops, index + 1, root) : previousVisible(stops, index - 1, root);
    if (next < 0) onClose();
    else setIndex(next);
  }, [stops, index, root, onClose]);

  useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowRight') go(1);
      else if (event.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  if (!current) return null;
  const title = current.title;

  return createPortal(<div className="module-tour" data-tour={module}>
    {rect && <div className="module-tour-highlight" style={rect}/>}
    <div className="module-tour-card" role="dialog" aria-modal="true" aria-label={'Recorrido por la pantalla: ' + title}>
      <div className="module-tour-head">
        <Badge><Sparkles size={12}/> Recorrido · {index + 1} de {stops.length}</Badge>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar recorrido"><X size={17}/></Button>
      </div>
      <h2>{title}</h2>
      <p>{current.description}</p>
      <div className="module-tour-actions">
        <Button variant="ghost" size="sm" onClick={onClose}>Cerrar</Button>
        <div className="actions">
          <Button variant="outline" size="sm" disabled={index === 0} onClick={() => go(-1)}><ChevronLeft size={14}/>Anterior</Button>
          <Button size="sm" onClick={() => go(1)}>{index >= stops.length - 1 ? 'Terminar' : 'Siguiente'}<ChevronRight size={14}/></Button>
        </div>
      </div>
    </div>
  </div>, document.body);
}

export function ModuleTour({ module }) {
  const definition = module ? guideFor(module) : null;
  const [open, setOpen] = useState(false);
  const [root, setRoot] = useState(null);

  useEffect(() => {
    if (!definition || !module || hasSeenModuleTour(module)) return;
    let cancelled = false;
    let timer = window.setTimeout(function attempt() {
      if (cancelled) return;
      const scope = visibleScope(definition.root);
      if (scope && nextVisible(definition.elements, 0, scope) >= 0) {
        markModuleTourSeen(module);
        setRoot(scope);
        setOpen(true);
        return;
      }
      timer = window.setTimeout(attempt, 300);
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [definition, module]);

  useEffect(() => {
    if (!definition || !module) return;
    const onRequest = event => {
      if (event?.detail?.module !== module) return;
      const scope = visibleScope(definition.root);
      if (!scope || nextVisible(definition.elements, 0, scope) < 0) return;
      markModuleTourSeen(module);
      setRoot(scope);
      setOpen(true);
    };
    window.addEventListener('live-studio:tour', onRequest);
    return () => window.removeEventListener('live-studio:tour', onRequest);
  }, [definition, module]);

  const close = useCallback(() => setOpen(false), []);

  if (!definition || !open || !root) return null;
  return <ModuleTourView definition={definition} module={module} root={root} onClose={close}/>;
}
