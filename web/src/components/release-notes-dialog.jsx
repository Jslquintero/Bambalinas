import { useEffect } from 'react';
import { Bug, Sparkles, Wrench, X } from 'lucide-react';
import { Button, Dialog } from './ui';
import { formatReleaseDate, releaseGroupLabels } from '../lib/release-notes';
import './update-dialog.css';
import './release-notes.css';

const groupIcons = {
  new: Sparkles,
  improved: Wrench,
  fixed: Bug,
};

export function ReleaseNoteGroups({ entry }) {
  return (entry?.groups || []).map(group => {
    const Icon = groupIcons[group.kind] || Sparkles;
    const title = releaseGroupLabels[group.kind] || group.kind;
    return <section className="release-notes-group" key={group.kind}>
      <h4><Icon size={14} aria-hidden="true"/>{title}</h4>
      <ul>
        {(group.items || []).map((item, index) => <li key={index}>{item}</li>)}
      </ul>
    </section>;
  });
}

export function ReleaseNotesDialog({ open, entries = [], version, onClose }) {
  useEffect(() => {
    if (!open) return;
    const key = event => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, onClose]);

  if (!open) return null;
  const latest = entries[0];
  const oldest = entries[entries.length - 1];
  const multiple = entries.length > 1;
  const released = latest ? formatReleaseDate(latest.date) : '';
  const titleVersion = latest?.version || version || '';

  return <Dialog
    open
    onClose={onClose}
    className="update-dialog release-notes-dialog"
    backdropClassName="update-dialog-backdrop"
    aria-labelledby="release-notes-title"
  >
    <div className="update-dialog-head">
      <span className="update-dialog-icon" aria-hidden="true"><Sparkles size={20}/></span>
      <div className="update-dialog-copy">
        <p className="update-dialog-eyebrow">Novedades</p>
        <h2 id="release-notes-title">Bambalinas {titleVersion}</h2>
        {multiple
          ? <p className="update-dialog-version">Incluye lo nuevo de las versiones {oldest.version} a {latest.version}.</p>
          : released && <p className="update-dialog-version">Publicada el {released}.</p>}
      </div>
      <Button variant="ghost" size="icon" aria-label="Cerrar novedades" onClick={onClose}><X size={16}/></Button>
    </div>
    <div className="release-notes-body" tabIndex={0}>
      {entries.length === 0
        ? <p className="help">No hay novedades registradas para esta versión.</p>
        : entries.map(entry => <section className="release-notes-version" key={entry.version}>
          {multiple && <header className="release-notes-version-head">
            <h3>Bambalinas {entry.version}</h3>
            {formatReleaseDate(entry.date) && <span>{formatReleaseDate(entry.date)}</span>}
          </header>}
          <ReleaseNoteGroups entry={entry}/>
        </section>)}
    </div>
    <div className="update-dialog-actions">
      <Button onClick={onClose}>Entendido</Button>
    </div>
  </Dialog>;
}
