import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, LoaderCircle, Search } from 'lucide-react';
import { Field } from './fields';
import { Select } from './ui';
import { googleFontId } from '../../../shared/google-fonts';
import { googleFontOptions, notificationFontStack, systemFonts } from './notification-fonts';
import './typography.css';

export const suggestedGoogleFonts = [
  { name: 'Anton', label: 'Anton' },
  { name: 'Bungee', label: 'BUNGEE' },
  { name: 'Dela Gothic One', label: 'Dela Gothic One' },
];
const previewableFont = /^[A-Za-z][A-Za-z0-9 -]{0,79}$/;

function fontSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function useGoogleFontPreviews(names, fonts, online, weight) {
  const items = fonts?.items ?? [];
  const previewWeight = String(weight || 400);
  const signature = (online ? '1' : '0') + '|' + previewWeight + '|' + [...new Set(names.filter(Boolean))].join('\u0001') + '|' + items.map(font => font.id).join(',');
  useEffect(() => {
    if (!online || typeof document === 'undefined') return;
    const installed = new Set(items.map(font => String(font.name || '').toLowerCase()));
    const addLink = (id, href) => {
      if (document.getElementById(id)) return;
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = href;
      document.head.append(link);
    };
    for (const name of [...new Set(names.filter(Boolean))]) {
      if (installed.has(name.toLowerCase()) || !previewableFont.test(name)) continue;
      const sample = name === 'Bungee' ? 'BUNGEE' : name;
      const id = 'typography-font-preview-' + fontSlug(name);
      addLink(id, 'https://fonts.googleapis.com/css2?' + new URLSearchParams({ family: name, text: sample, display: 'swap' }));
      if (previewWeight !== '400') {
        addLink(id + '-w' + previewWeight, 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name) + ':wght@' + encodeURIComponent(previewWeight) + '&text=' + encodeURIComponent(sample) + '&display=swap');
      }
    }
  }, [signature]);
}

function previewFontFamily(name, fonts) {
  const installed = (fonts?.items ?? []).find(font => String(font.name || '').toLowerCase() === name.toLowerCase());
  if (installed) return notificationFontStack('google:' + installed.id);
  return previewableFont.test(name) ? `"${name}", sans-serif` : undefined;
}

export function TypographyPicker({
  family,
  onFamilyChange,
  familyLabel = 'Tipografía',
  familyOptions = systemFonts,
  leadingOptions = [],
  weight,
  onWeightChange,
  weightLabel = 'Grosor',
  weightOptions = [],
  fonts,
  api,
  online = true,
  disabled = false,
  className = '',
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [installingName, setInstallingName] = useState('');
  const [localInstalled, setLocalInstalled] = useState([]);
  const [error, setError] = useState('');
  const [active, setActive] = useState(-1);
  const requestRef = useRef(0);
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const ids = useId();
  const listId = ids + '-results';
  const optionId = index => ids + '-option-' + index;

  const busy = Boolean(installingName) || Boolean(fonts?.installing);
  const blocked = disabled || !online;

  const installedFonts = useMemo(() => {
    const map = new Map();
    for (const font of fonts?.items ?? []) map.set(font.id, font);
    for (const font of localInstalled) map.set(font.id, font);
    return [...map.values()];
  }, [fonts, localInstalled]);

  const familyChoices = useMemo(() => {
    const seen = new Set();
    return [...leadingOptions, ...familyOptions, ...googleFontOptions({ items: installedFonts }, family)]
      .filter(([value]) => {
        if (seen.has(value)) return false;
        seen.add(value);
        return true;
      });
  }, [leadingOptions, familyOptions, installedFonts, family]);

  const weightChoices = useMemo(() => weightOptions.map(option => Array.isArray(option) ? option : [option, String(option)]), [weightOptions]);
  const selectedGoogleId = googleFontId(family);
  const previewWeight = weightChoices.length
    ? (weight === undefined || weight === null || weight === '' ? weightChoices[0][0] : weight)
    : 400;
  const previewStyle = name => ({ fontFamily: previewFontFamily(name, installedFonts), fontWeight: previewWeight });
  useGoogleFontPreviews([...suggestedGoogleFonts.map(item => item.name), ...results.map(item => item.name)], { items: installedFonts }, online, previewWeight);

  useEffect(() => {
    if (blocked) {
      setOpen(false);
      setSearching(false);
      return;
    }
    const term = query.trim();
    if (!term) {
      requestRef.current += 1;
      setSearching(false);
      setResults([]);
      setActive(-1);
      return;
    }
    if (busy) return;
    const timer = setTimeout(() => { void runSearch(term); }, 180);
    return () => clearTimeout(timer);
  }, [query, blocked, api]);

  useEffect(() => {
    if (!open) return;
    const close = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  async function runSearch(term) {
    const request = ++requestRef.current;
    setSearching(true);
    setError('');
    try {
      const result = await api('notifications/fonts/search', { query: term }, { throwOnError: true });
      if (request !== requestRef.current) return;
      const items = Array.isArray(result?.items) ? result.items.filter(item => typeof item?.name === 'string' && item.name.trim()) : [];
      setResults(items);
      setActive(-1);
    } catch (searchError) {
      if (request !== requestRef.current) return;
      setResults([]);
      setActive(-1);
      setError(searchError?.message || 'No se pudo buscar en Google Fonts.');
    } finally {
      if (request === requestRef.current) setSearching(false);
    }
  }

  function chooseFamily(value) {
    setError('');
    onFamilyChange?.(value);
  }

  async function applyFont(name) {
    const familyName = String(name ?? '').trim();
    if (!familyName || blocked || busy) return;
    const existing = installedFonts.find(font => String(font.name || '').toLowerCase() === familyName.toLowerCase());
    if (existing) {
      chooseFamily('google:' + existing.id);
      setQuery('');
      setOpen(false);
      setResults([]);
      setActive(-1);
      return;
    }
    setInstallingName(familyName);
    setError('');
    setOpen(false);
    setActive(-1);
    try {
      const result = await api('notifications/fonts/install', { name: familyName }, { throwOnError: true });
      if (result?.id) {
        const font = { id: result.id, name: result.name || familyName };
        setLocalInstalled(current => current.some(item => item.id === font.id) ? current : [...current, font]);
        chooseFamily('google:' + font.id);
        setQuery('');
        setOpen(false);
        setResults([]);
        setActive(-1);
      }
    } catch (installError) {
      setError(installError?.message || 'No se pudo instalar la fuente.');
    } finally {
      setInstallingName('');
    }
  }

  function toggleResults() {
    if (blocked || busy) return;
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    inputRef.current?.focus();
    if (!query.trim()) void runSearch('');
    else if (!results.length) void runSearch(query.trim());
  }

  function handleInputChange(event) {
    const value = event.target.value;
    setQuery(value);
    setError('');
    setOpen(Boolean(value.trim()));
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown') {
      if (!results.length) return;
      event.preventDefault();
      setOpen(true);
      setActive(index => (index + 1) % results.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      if (!results.length) return;
      event.preventDefault();
      setOpen(true);
      setActive(index => index <= 0 ? results.length - 1 : index - 1);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (open && active >= 0 && results[active]) void applyFont(results[active].name);
      else if (query.trim()) void applyFont(query.trim());
      return;
    }
    if (event.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    }
  }

  function isSelectedSuggestion(name) {
    const installed = installedFonts.find(font => String(font.name || '').toLowerCase() === name.toLowerCase());
    return Boolean(selectedGoogleId && installed && installed.id === selectedGoogleId);
  }

  const showMenu = open && !blocked;
  const showEmpty = showMenu && !searching && !results.length && !error;

  return <div ref={rootRef} className={'typography-picker' + (className ? ' ' + className : '')} data-disabled={blocked || undefined}>
    <div className="typography-fields" data-has-weight={weightChoices.length > 0 ? 'true' : 'false'}>
      <Field label={familyLabel}>{id => <Select id={id} value={family ?? ''} disabled={disabled || busy} onChange={event => chooseFamily(event.target.value)}>
        {familyChoices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Select>}</Field>
      {weightChoices.length > 0 && <Field label={weightLabel}>{id => <Select id={id} value={weight === undefined || weight === null ? '' : String(weight)} disabled={disabled || busy} onChange={event => {
        const chosen = weightChoices.find(([value]) => String(value) === event.target.value);
        onWeightChange?.(chosen ? chosen[0] : event.target.value);
      }}>
        {weightChoices.map(([value, label]) => <option key={String(value)} value={String(value)}>{label}</option>)}
      </Select>}</Field>}
    </div>

    <div className="typography-google-panel">
      <label className="typography-google-title" htmlFor={ids + '-search'}>{'Buscar en Google Fonts'}</label>
      <div className="typography-search" data-open={showMenu || undefined}>
        <Search size={17} aria-hidden="true"/>
        <input ref={inputRef} id={ids + '-search'} className="typography-search-input" type="text" role="combobox"
          value={query} placeholder="Escribe un nombre, p. ej. Anton" autoComplete="off" spellCheck={false}
          disabled={blocked || busy} aria-expanded={showMenu} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={showMenu && active >= 0 ? optionId(active) : undefined}
          onChange={handleInputChange} onFocus={() => { if (query.trim() && !blocked && !busy) setOpen(true); }} onKeyDown={handleKeyDown}/>
        <button type="button" className="typography-search-toggle" disabled={blocked || busy}
          aria-label={showMenu ? 'Ocultar resultados de Google Fonts' : 'Mostrar resultados de Google Fonts'}
          aria-expanded={showMenu} aria-controls={listId} onClick={toggleResults}>
          {searching ? <LoaderCircle size={17} className="typography-spin" aria-hidden="true"/> : <ChevronDown size={17} aria-hidden="true"/>}
        </button>
        {showMenu && <div className="typography-search-menu" id={listId}>
          {searching && !results.length ? <p className="typography-search-status" role="status">Buscando fuentes…</p> : results.length > 0
            ? <ul role="listbox" aria-label="Fuentes de Google">{results.map((item, index) => <li key={item.name} id={optionId(index)} role="option" aria-selected={index === active}>
              <button type="button" tabIndex={-1} className="typography-search-option" style={previewStyle(item.name)}
                onMouseDown={event => event.preventDefault()} onClick={() => void applyFont(item.name)}>
                <span>{item.name}</span>
                {installedFonts.some(font => String(font.name || '').toLowerCase() === item.name.toLowerCase()) && <Check size={14} aria-label="Instalada"/>}
              </button>
            </li>)}</ul>
            : showEmpty ? <p className="typography-search-status" role="status">No se encontraron fuentes.</p> : null}
        </div>}
      </div>
      <p className="help typography-google-help">Se descarga al estudio y queda disponible sin internet.</p>
      {!online && !disabled && <p className="typography-offline" role="status">Sin conexión: conéctate para buscar e instalar fuentes.</p>}
      {error && <p className="typography-error" role="alert">{error}</p>}
      <div className="typography-suggestions">
        <span className="typography-suggestions-label">Sugeridas</span>
        {suggestedGoogleFonts.map(item => <button key={item.name} type="button" className="typography-suggestion"
          style={previewStyle(item.name)}
          disabled={blocked || busy} aria-pressed={isSelectedSuggestion(item.name)} onClick={() => void applyFont(item.name)}>
          {item.label}
        </button>)}
      </div>
    </div>
  </div>;
}
