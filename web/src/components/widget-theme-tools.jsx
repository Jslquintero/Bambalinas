import { useState } from 'react';
import { DownloadButton } from './ui/download-button';
import { FilePicker } from './ui/file-picker';
import { Button, Dialog, Input } from './ui';
import { createWidgetTheme, widgetThemeAccept, widgetThemeDefaultName, widgetThemeSpec, widgetThemeStyleLabel } from '../../../shared/widget-themes';
import { downloadWidgetTheme, readWidgetThemeFile } from '../lib/widget-theme-files';
import './widget-theme-tools.css';

export function WidgetThemeTools({
  widget, style, css, appearance, onImport, notice, hasCss, disabled = false, className = '',
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(null);
  const spec = widgetThemeSpec(widget);
  const defaultName = widgetThemeDefaultName(widget, style);
  const replaceExisting = hasCss === undefined ? Boolean(css?.trim()) : Boolean(hasCss);
  const announce = message => notice ? notice(message) : setStatus(message);

  function themeMessage(theme) {
    const changed = theme.style && theme.style !== style;
    return 'Tema «' + theme.name + '» importado' + (changed ? ' con el estilo ' + widgetThemeStyleLabel(widget, theme.style) : '') + '.';
  }

  async function exportTheme() {
    if (disabled) return;
    if (!css?.trim()) { setError('Añade CSS antes de exportar el tema.'); return; }
    setBusy(true); setError(''); setStatus('');
    try {
      const theme = createWidgetTheme({
        widget, style, css, appearance,
        name: name.trim() || defaultName,
      });
      const result = await downloadWidgetTheme(theme);
      if (result.saved) announce('Tema «' + theme.name + '» exportado.');
    } catch (cause) {
      setError(cause?.message || 'No se pudo exportar el tema.');
    } finally {
      setBusy(false);
    }
  }

  async function applyTheme(theme) {
    try {
      await onImport(theme);
      setError('');
      announce(themeMessage(theme));
    } catch (cause) {
      setError(cause?.message || 'No se pudo importar el tema.');
    }
  }

  async function importTheme(file) {
    setImporting(true); setError(''); setStatus('');
    try {
      const theme = await readWidgetThemeFile(file, { widget, style });
      if (replaceExisting || (theme.style && theme.style !== style)) setPending(theme);
      else await applyTheme(theme);
    } catch (cause) {
      setError(cause?.message || 'No se pudo importar el tema.');
    } finally {
      setImporting(false);
    }
  }

  function confirmImport() {
    const theme = pending;
    setPending(null);
    if (theme) void applyTheme(theme);
  }

  return <section className={'widget-theme-tools ' + className} aria-label="Compartir tema del widget">
    <div className="widget-theme-tools-head">
      <div>
        <h4>Tema de la comunidad</h4>
        <p className="help">Comparte el CSS y la apariencia. No incluye textos, cuentas, anuncios ni redes.</p>
      </div>
      <span className="widget-theme-format">.sbtheme.json</span>
    </div>
    <div className="widget-theme-tools-row">
      <label className="widget-theme-name">Nombre del tema
        <Input maxLength={60} value={name} placeholder={defaultName} aria-label="Nombre del tema para exportar"
          onChange={event => setName(event.target.value)}/>
      </label>
      <div className="widget-theme-actions">
        <DownloadButton disabled={disabled || busy || !css?.trim()} onClick={() => void exportTheme()}>
          {busy ? 'Exportando…' : 'Exportar tema'}
        </DownloadButton>
        <FilePicker label={importing ? 'Importando…' : 'Importar tema'} inputLabel="Archivo de tema de widget"
          accept={widgetThemeAccept} disabled={disabled || importing} onFile={file => void importTheme(file)}/>
      </div>
    </div>
    {error && <p className="error widget-theme-error" role="alert">{error}</p>}
    {!error && status && <p className="help widget-theme-status" role="status">{status}</p>}
    <Dialog open={Boolean(pending)} className="widget-theme-dialog" onClose={() => setPending(null)}
      aria-labelledby="widget-theme-confirm-title">
      <span className="widget-theme-dialog-icon" aria-hidden="true">CSS</span>
      <h2 id="widget-theme-confirm-title">{replaceExisting ? 'Reemplazar el CSS actual' : 'Aplicar un tema diferente'}</h2>
      <p>{replaceExisting
        ? 'Se reemplazará el CSS personalizado de ' + spec.label + ' con el tema «' + (pending?.name || '') + '».'
        : 'El tema «' + (pending?.name || '') + '» está creado para ' + widgetThemeStyleLabel(widget, pending?.style) + ' y se cambiará el estilo actual.'}</p>
      {pending?.style && pending.style !== style && <p className="help">Estilo actual: {widgetThemeStyleLabel(widget, style)}. Estilo del tema: {widgetThemeStyleLabel(widget, pending.style)}.</p>}
      <div className="widget-theme-dialog-actions">
        <Button variant="outline" onClick={() => setPending(null)}>Cancelar</Button>
        <Button variant={replaceExisting ? 'destructive' : undefined} onClick={confirmImport}>Aplicar tema</Button>
      </div>
    </Dialog>
  </section>;
}
