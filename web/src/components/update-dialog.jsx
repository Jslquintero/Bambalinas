import { useEffect } from 'react';
import { AlertTriangle, Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { Button, Dialog } from './ui';
import { ReleaseNoteGroups } from './release-notes-dialog';
import { releaseNotesFor } from '../lib/release-notes';
import './update-dialog.css';

function releaseDate(value) {
  if (!value) return '';
  try {
    return new Intl.DateTimeFormat('es', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(Number(value) * 1000));
  } catch {
    return '';
  }
}

export function UpdateDialog({ update, phase, progress, error, install, dismiss }) {
  const busy = phase === 'downloading' || phase === 'installing';
  const failed = phase === 'error';
  const released = releaseDate(update?.date);
  const bundledNotes = update?.version ? releaseNotesFor(update.version) : null;

  useEffect(() => {
    if (!update || busy) return;
    const key = event => {
      if (event.key === 'Escape') dismiss();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [update, busy, dismiss]);

  if (!update) return null;

  return <Dialog
    open
    onClose={busy ? undefined : dismiss}
    className="update-dialog"
    backdropClassName="update-dialog-backdrop"
    aria-labelledby="update-dialog-title"
  >
    <div className="update-dialog-head">
      <span className={failed ? 'update-dialog-icon is-error' : 'update-dialog-icon'} aria-hidden="true">
        {failed ? <AlertTriangle size={20}/> : <Sparkles size={20}/>}
      </span>
      <div className="update-dialog-copy">
        <p className="update-dialog-eyebrow">{failed ? 'No se pudo actualizar' : 'Nueva versión disponible'}</p>
        <h2 id="update-dialog-title">Bambalinas {update.version}</h2>
        <p className="update-dialog-version">
          Tienes la versión {update.currentVersion}{released ? ` · publicada el ${released}` : ''}.
        </p>
      </div>
      {!busy && <Button variant="ghost" size="icon" aria-label="Más tarde" onClick={dismiss}><X size={16}/></Button>}
    </div>
    {bundledNotes
      ? <div className="update-dialog-notes release-notes-inline" tabIndex={0}><ReleaseNoteGroups entry={bundledNotes}/></div>
      : update.body && <div className="update-dialog-notes" tabIndex={0}>{update.body}</div>}
    {busy && <div className="update-dialog-progress">
      <div className="update-dialog-progress-head">
        <span>{phase === 'installing' ? 'Instalando…' : 'Descargando…'}</span>
        <strong>{progress}%</strong>
      </div>
      <div className="update-dialog-bar" role="progressbar" aria-label="Progreso de la descarga" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <span style={{ width: `${progress}%` }}/>
      </div>
      <p className="help">
        {phase === 'installing'
          ? 'Bambalinas se cerrará y volverá a abrir al terminar.'
          : 'Mantén la aplicación abierta mientras termina la descarga.'}
      </p>
    </div>}
    {failed && <p className="update-dialog-error" role="alert">{error}</p>}
    <p className="update-dialog-note">
      La instalación cierra Bambalinas unos segundos; los overlays vuelven a responder al abrirse de nuevo. Si estás en directo, puedes actualizar más tarde.
    </p>
    <div className="update-dialog-actions">
      {busy
        ? <Button disabled><RefreshCw size={15}/>{phase === 'installing' ? 'Instalando…' : 'Descargando…'}</Button>
        : failed
          ? <>
            <Button variant="outline" onClick={dismiss}>Más tarde</Button>
            <Button onClick={() => void install()}><RefreshCw size={15}/>Reintentar</Button>
          </>
          : <>
            <Button variant="outline" onClick={dismiss}>Más tarde</Button>
            <Button onClick={() => void install()}><Download size={15}/>Actualizar ahora</Button>
          </>}
    </div>
  </Dialog>;
}
