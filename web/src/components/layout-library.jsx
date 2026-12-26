import { useOutputOrigin } from '../hooks/use-output-origin';
import { downloadFile } from '../lib/download-file';
import { DownloadButton } from './ui/download-button';
import { FilePicker } from './ui/file-picker';
import { OutputLinks } from './output-controls';
import { useEffect, useState } from 'react';
import { Button, Dialog, Input } from './ui';
import { Field } from './fields';
import { Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import { canvasSize, themes } from '../../../shared/layout';
import { layoutBackgroundAsset, layoutImageAssets, maxLayoutFileBytes, parseLayoutFile, serializeLayoutFile } from '../../../shared/layout-file';
import { readMediaData } from '../lib/layout-image';
import { layoutOutputURL } from '../../../shared/layout-url';
import { copiedSceneName, nextSceneName, sceneNameTaken } from '../lib/layout-scenes';

const themeName = layout => themes[layout.theme] || layout.customThemes?.find(theme => theme.id === layout.theme)?.name || 'Tema personalizado';
const maxScenes = 20;

export function LayoutLibrary({ document, tool, api, notice, open, compositionId, busy, preview, onClose, onCreated, createRequest = 0, title = 'Mis escenas', description, footnote, outputLinks = true, activeSceneId = null, onActivate = null }) {
  const outputOrigin = useOutputOrigin();
  const compositions = tool.compositions ?? [];
  const [working, setWorking] = useState(false), [progress, setProgress] = useState('');
  const [creating, setCreating] = useState(false), [newName, setNewName] = useState(''), [newMode, setNewMode] = useState('copy'), [createError, setCreateError] = useState('');
  const [renaming, setRenaming] = useState(null), [renameError, setRenameError] = useState('');
  const [deleting, setDeleting] = useState(null);
  const current = compositions.find(item => item.id === compositionId);
  const currentName = current?.name ?? 'Escena principal';
  const atLimit = compositions.length >= maxScenes;
  const showActivation = Boolean(onActivate);

  useEffect(() => {
    if (!creating && !renaming && !deleting) return;
    const close = event => { if (event.key === 'Escape') { setCreating(false); setRenaming(null); setDeleting(null); } };
    window.document.addEventListener('keydown', close);
    return () => window.document.removeEventListener('keydown', close);
  }, [creating, renaming, deleting]);

  const complete = compositionId => {
    if (compositionId) {
      onCreated?.(compositionId);
      if (!onCreated) open?.(`layout:${compositionId}`);
    }
  };

  const startCreate = () => {
    if (working) return;
    if (atLimit) { notice(`Puedes guardar hasta ${maxScenes} escenas. Elimina una para crear otra.`, { type: 'warning' }); return; }
    setNewName(nextSceneName(compositions));
    setNewMode('copy');
    setCreateError('');
    setCreating(true);
  };

  useEffect(() => {
    if (createRequest) startCreate();
    // The request counter is the trigger; state used by startCreate is read at click time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createRequest]);

  const create = async event => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) { setCreateError('Escribe un nombre para la escena.'); return; }
    if (sceneNameTaken(compositions, name)) { setCreateError('Ya existe una escena con ese nombre.'); return; }
    setWorking(true); setCreateError('');
    try {
      const source = newMode === 'blank' ? { ...document, elements: [] } : document;
      const result = await api('layout/create', { name, document: source });
      if (result?.compositionId) {
        setCreating(false);
        notice(newMode === 'blank' ? 'Escena creada en blanco.' : 'Escena creada a partir de la actual.');
        complete(result.compositionId);
      }
    } finally { setWorking(false); }
  };

  const duplicate = async item => {
    if (working) return;
    if (atLimit) { notice(`Puedes guardar hasta ${maxScenes} escenas. Elimina una para duplicar.`, { type: 'warning' }); return; }
    const active = (item.id || undefined) === compositionId;
    const source = active ? document : item.document;
    const name = copiedSceneName(item.name, compositions);
    setWorking(true);
    try {
      const result = await api('layout/create', { name, document: source });
      if (result?.compositionId) { notice(`Escena «${name}» creada.`); complete(result.compositionId); }
    } finally { setWorking(false); }
  };

  const startRename = item => { setRenaming({ id: item.id, name: item.name }); setRenameError(''); };

  const rename = async event => {
    event.preventDefault();
    if (!renaming || working) return;
    const name = renaming.name.trim();
    if (!name) { setRenameError('Escribe un nombre para la escena.'); return; }
    if (sceneNameTaken(compositions, name, renaming.id)) { setRenameError('Ya existe una escena con ese nombre.'); return; }
    setWorking(true); setRenameError('');
    try {
      const result = await api('layout/rename', { id: renaming.id, name });
      if (result) { setRenaming(null); notice('Nombre de la escena actualizado.'); }
    } finally { setWorking(false); }
  };

  const remove = async event => {
    event.preventDefault();
    if (!deleting || working) return;
    setWorking(true);
    try {
      const result = await api('layout/delete', { id: deleting.id });
      if (result) {
        notice('Escena eliminada.');
        if (deleting.id === compositionId) open?.('layout');
        setDeleting(null);
      }
    } finally { setWorking(false); }
  };

  const importFile = async file => {
    setWorking(true);
    try {
      if (file.size > maxLayoutFileBytes) throw new Error('El archivo supera 100 MB.');
      const text = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('No se pudo leer el archivo')); reader.readAsText(file); });
      const imported = parseLayoutFile(text);
      if (imported.backgroundData) {
        setProgress('Importando el fondo…');
        const kind = imported.document.backgroundVideo ? 'video' : 'image';
        const asset = await api('notifications/upload', { kind, data: imported.backgroundData }, { throwOnError: true });
        if (asset?.[kind] !== layoutBackgroundAsset(imported.document)) throw new Error('El fondo no coincide con la escena.');
      }
      const images = Object.entries(imported.imageAssets || {});
      for (let index = 0; index < images.length; index++) {
        const [url, data] = images[index];
        setProgress(`Importando imágenes (${index + 1}/${images.length})…`);
        const asset = await api('notifications/upload', { kind: 'image', data }, { throwOnError: true });
        if (asset?.image !== url) throw new Error('Una imagen de la escena no coincide con el archivo.');
      }
      setProgress('Guardando la escena…');
      const result = await api('layout/create', { name: imported.name || file.name.replace(/\.json$/i, '').slice(0, 80) || 'Escena importada', document: imported.document });
      if (result?.compositionId) { notice('Escena importada en Mis escenas.'); complete(result.compositionId); }
    } catch (error) { notice(error.message, { type: 'error' }); } finally { setWorking(false); setProgress(''); }
  };

  const exportFile = async () => {
    setWorking(true);
    try {
      const title = current?.name || 'Escena principal';
      const filename = (title.replace(/[^\p{L}\p{N}_-]/gu, '-') || 'escena') + '.json';
      const asset = layoutBackgroundAsset(document);
      let backgroundData;
      if (asset) {
        setProgress('Preparando el fondo…');
        const response = await fetch(asset);
        if (!response.ok) throw new Error('No se pudo exportar el fondo.');
        backgroundData = await readMediaData(await response.blob());
      }
      const imageAssets = {};
      const images = layoutImageAssets(document);
      for (let index = 0; index < images.length; index++) {
        const url = images[index];
        setProgress(`Preparando imágenes (${index + 1}/${images.length})…`);
        const response = await fetch(url);
        if (!response.ok) throw new Error('No se pudo exportar una imagen de la escena.');
        imageAssets[url] = await readMediaData(await response.blob());
      }
      const json = serializeLayoutFile(title, document, backgroundData, imageAssets);
      if (new Blob([json]).size > maxLayoutFileBytes) throw new Error('La escena exportada supera 100 MB. Reduce el tamaño de los GIF o imágenes.');
      const result = await downloadFile(filename, json, 'application/json');
      if (result.saved) notice('Escena exportada.');
    } catch (error) { notice(error.message, { type: 'error' }); } finally { setWorking(false); setProgress(''); }
  };

  const entries = [{ id: null, name: 'Escena principal', document: tool.document }, ...compositions];

  return <div className="layout-library" aria-labelledby="layout-library-title">
    <header className="layout-library-head">
      <div>
        <p className="eyebrow">TU BIBLIOTECA</p>
        <h2 id="layout-library-title">{title}</h2>
        <p className="help">{description ?? 'Elige la escena que quieres editar. Cada escena guarda su propio tema, fondo y enlace de salida.'}</p>
      </div>
      <div className="layout-library-tools">
        <Button size="sm" disabled={busy || working || atLimit} title={atLimit ? `Máximo ${maxScenes} escenas` : undefined} onClick={startCreate}><Plus size={14}/>Nueva escena</Button>
        <DownloadButton disabled={busy || working} onClick={exportFile}>Exportar escena</DownloadButton>
        <FilePicker label="Importar escena" inputLabel="Archivo de escena para importar" accept=".json,application/json" disabled={working || busy} onFile={importFile}/>
      </div>
    </header>
    {progress && <p className="help layout-library-progress" role="status">{progress}</p>}
    {atLimit && <p className="help layout-library-limit" role="status">Has llegado al máximo de {maxScenes} escenas. Elimina una para crear o duplicar otra.</p>}
    <div className="library-grid layout-library-grid">{entries.map(item => {
      const active = (item.id || undefined) === compositionId, layout = active ? document : item.document;
      const inOutput = showActivation && (item.id ?? null) === (activeSceneId ?? null);
      const { width, height } = canvasSize(layout);
      const url = layoutOutputURL(outputOrigin, item.id);
      return <article className={'library-composition layout-composition' + (active ? ' is-active' : '') + (inOutput ? ' is-output' : '')} key={item.id || 'principal'}>
        <button type="button" className="layout-composition-open" aria-label={'Editar ' + item.name} aria-current={active ? 'true' : undefined} onClick={() => { onClose?.(); open?.(item.id ? 'layout:' + item.id : 'layout'); }}>
          <span className={'library-thumbnail layout-composition-thumb ' + (height > width ? 'is-portrait' : 'is-landscape')} aria-hidden="true">{preview?.(layout)}</span>
          <span className="layout-composition-info">
            <span className="layout-composition-status">{inOutput ? 'EN LA SALIDA' : active ? 'EN EDICIÓN' : item.id ? 'GUARDADA' : 'PRINCIPAL'}</span>
            <strong>{item.name}</strong>
            <small>{width} × {height} · Tema: {themeName(layout)}</small>
            <span className="layout-composition-meta">{layout.elements?.length ?? 0} {(layout.elements?.length ?? 0) === 1 ? 'elemento' : 'elementos'}</span>
            <b>{inOutput ? 'Esta escena se muestra en la salida' : active ? 'Estás editando esta escena' : 'Abrir escena →'}</b>
          </span>
        </button>
        <div className="layout-composition-actions">
          {outputLinks && <OutputLinks notice={notice} url={url} message={'Enlace de ' + item.name + ' copiado.'} fallback="Salida" iconSize={13} size="sm" variant="ghost"/>}
          {showActivation && <Button size="sm" variant={inOutput ? 'outline' : 'ghost'} disabled={working || busy || inOutput} title={inOutput ? 'Esta escena ya está en la salida' : 'Mostrar esta escena en la salida'} aria-label={(inOutput ? 'En la salida: ' : 'Usar en la salida: ') + item.name} onClick={() => onActivate?.(item.id ?? null)}>{inOutput ? 'En la salida' : 'Usar en la salida'}</Button>}
          <Button size="sm" variant="outline" disabled={working || busy || atLimit} title={atLimit ? `Máximo ${maxScenes} escenas` : 'Crear una copia de esta escena'} aria-label={'Duplicar ' + item.name} onClick={() => duplicate(item)}><Copy size={13}/>Duplicar</Button>
          {item.id && <>
            <Button size="sm" variant="outline" title="Renombrar escena" aria-label={'Renombrar ' + item.name} disabled={working} onClick={() => startRename(item)}><Pencil size={13}/>Renombrar</Button>
            <Button size="sm" variant="destructive" title="Eliminar escena" aria-label={'Eliminar ' + item.name} disabled={working} onClick={() => setDeleting(item)}><Trash2 size={13}/>Eliminar</Button>
          </>}
        </div>
      </article>;
    })}</div>
    <p className="help layout-library-foot">{footnote ?? `Hasta ${maxScenes} escenas. Puedes exportarlas e importarlas con sus imágenes y temas. En TikTok LIVE Studio, añade el enlace de cada escena como fuente de navegador.`}</p>

    <Dialog open={creating} onClose={() => !working && setCreating(false)} className="layout-dialog layout-dialog-scene" backdropClassName="layout-dialog-backdrop" aria-labelledby="layout-create-title">
      <Button className="layout-dialog-close" variant="ghost" size="icon" aria-label="Cerrar creación de escena" onClick={() => !working && setCreating(false)}><X size={18}/></Button>
      <div className="layout-dialog-body">
        <header className="layout-dialog-heading">
          <span className="layout-dialog-icon"><Plus size={18}/></span>
          <div><p className="eyebrow">NUEVA ESCENA</p><h2 id="layout-create-title">Crear una escena</h2><p className="help">Se añadirá a Mis escenas. La escena actual no se modifica.</p></div>
        </header>
        <form className="layout-scene-form" onSubmit={create}>
          <Field label="Nombre de la escena">{id => <Input id={id} autoFocus maxLength={80} value={newName} onChange={event => { setNewName(event.target.value); setCreateError(''); }} placeholder="Mi nueva escena"/>}</Field>
          <fieldset className="layout-scene-modes">
            <legend>Punto de partida</legend>
            <label className={newMode === 'copy' ? 'is-selected' : ''}>
              <input type="radio" name="layout-scene-mode" value="copy" checked={newMode === 'copy'} onChange={() => setNewMode('copy')}/>
              <span><strong>Copiar la escena actual</strong><small>Mantiene el tema, el fondo y todos los elementos de «{currentName}».</small></span>
            </label>
            <label className={newMode === 'blank' ? 'is-selected' : ''}>
              <input type="radio" name="layout-scene-mode" value="blank" checked={newMode === 'blank'} onChange={() => setNewMode('blank')}/>
              <span><strong>Empezar en blanco</strong><small>Conserva el tema, el tamaño y el fondo, pero sin ventanas ni elementos.</small></span>
            </label>
          </fieldset>
          {createError && <p className="error" role="alert">{createError}</p>}
          <div className="layout-scene-form-actions">
            <Button type="submit" disabled={working || !newName.trim()}>{working ? 'Creando…' : 'Crear escena'}</Button>
            <Button type="button" variant="outline" disabled={working} onClick={() => setCreating(false)}>Cancelar</Button>
          </div>
        </form>
      </div>
    </Dialog>

    <Dialog open={Boolean(renaming)} onClose={() => !working && setRenaming(null)} className="layout-dialog layout-dialog-scene" backdropClassName="layout-dialog-backdrop" aria-labelledby="layout-rename-title">
      <Button className="layout-dialog-close" variant="ghost" size="icon" aria-label="Cerrar renombrado" onClick={() => !working && setRenaming(null)}><X size={18}/></Button>
      <div className="layout-dialog-body">
        <header className="layout-dialog-heading">
          <span className="layout-dialog-icon"><Pencil size={18}/></span>
          <div><p className="eyebrow">RENOMBRAR</p><h2 id="layout-rename-title">Cambiar el nombre</h2><p className="help">Solo cambia el nombre de esta escena. No crea ni duplica nada.</p></div>
        </header>
        <form className="layout-scene-form" onSubmit={rename}>
          <Field label="Nombre de la escena">{id => <Input id={id} autoFocus maxLength={80} value={renaming?.name ?? ''} onChange={event => { setRenaming({ ...renaming, name: event.target.value }); setRenameError(''); }}/>}</Field>
          {renameError && <p className="error" role="alert">{renameError}</p>}
          <div className="layout-scene-form-actions">
            <Button type="submit" disabled={working || !renaming?.name.trim()}>{working ? 'Guardando…' : 'Guardar nombre'}</Button>
            <Button type="button" variant="outline" disabled={working} onClick={() => setRenaming(null)}>Cancelar</Button>
          </div>
        </form>
      </div>
    </Dialog>

    <Dialog open={Boolean(deleting)} onClose={() => !working && setDeleting(null)} className="layout-dialog layout-dialog-scene" backdropClassName="layout-dialog-backdrop" aria-labelledby="layout-delete-title">
      <Button className="layout-dialog-close" variant="ghost" size="icon" aria-label="Cerrar eliminación" onClick={() => !working && setDeleting(null)}><X size={18}/></Button>
      <div className="layout-dialog-body">
        <header className="layout-dialog-heading">
          <span className="layout-dialog-icon"><Trash2 size={18}/></span>
          <div><p className="eyebrow">ELIMINAR ESCENA</p><h2 id="layout-delete-title">¿Eliminar «{deleting?.name}»?</h2><p className="help">Su enlace de salida dejará de funcionar. Esta acción no se puede deshacer.</p></div>
        </header>
        <form className="layout-scene-form" onSubmit={remove}>
          <div className="layout-scene-form-actions">
            <Button type="submit" variant="destructive" disabled={working}>{working ? 'Eliminando…' : 'Confirmar eliminación'}</Button>
            <Button type="button" variant="outline" disabled={working} onClick={() => setDeleting(null)}>Cancelar</Button>
          </div>
        </form>
      </div>
    </Dialog>
  </div>;
}
