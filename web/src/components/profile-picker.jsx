import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, Radio, Trash2, UserRound } from 'lucide-react';
import { Badge, Button, Dialog, Input } from './ui';
import { beforeProfileChange } from '../hooks/use-studio-profile';
import './profile-picker.css';

function ProfileConfirmation({ confirmation, connected, online, busy, onCancel, onConfirm }) {
  const titleId = useId();
  const messageId = useId();
  const cancelButton = useRef(null);
  const deleting = confirmation.action === 'delete';
  const deletingActive = deleting && confirmation.active;

  useEffect(() => {
    const opener = document.activeElement;
    cancelButton.current?.focus();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, []);

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
    if (event.key === 'Tab') {
      const buttons = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
      const edge = event.shiftKey ? buttons[0] : buttons.at(-1);
      if (!edge || edge === document.activeElement) {
        event.preventDefault();
        const next = event.shiftKey ? buttons.at(-1) : buttons[0];
        next?.focus();
      }
    }
  }

  return <Dialog open onClose={onCancel} className="profile-confirmation" backdropClassName="profile-confirmation-backdrop"
    role="alertdialog" aria-labelledby={titleId} aria-describedby={messageId} aria-busy={busy || undefined} onKeyDown={onKeyDown}>
    <span className="profile-confirmation-icon" data-destructive={deleting || undefined} aria-hidden="true">
      {deleting ? <Trash2 size={20}/> : <Radio size={20}/>}
    </span>
    <h2 id={titleId}>{deleting ? 'Eliminar ' : 'Cambiar a '}{confirmation.name}</h2>
    <p id={messageId}>
      {deleting
        ? deletingActive ? 'Volverás a Principal y se conservará una copia de recuperación.' : 'Se eliminará este perfil del equipo.'
        : 'Al cambiar de perfil se cerrará cualquier conexión activa al directo.'}
      {deletingActive && connected && ' Se desconectará el directo actual.'}
    </p>
    <div className="profile-confirmation-actions">
      <Button ref={cancelButton} variant="outline" disabled={busy} onClick={onCancel}>Cancelar</Button>
      <Button variant={deleting ? 'destructive' : 'default'} disabled={!online || busy} onClick={onConfirm}>
        {busy ? 'Procesando…' : deleting ? 'Eliminar perfil' : 'Cambiar de perfil'}
      </Button>
    </div>
  </Dialog>;
}

export function ProfilePicker({ profiles, online, connected, api, notice, dialogRoot, detail }) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const activeProfile = profiles.items.find(profile => profile.id === profiles.activeId) ?? profiles.items[0];
  const initials = (activeProfile?.name || 'SB').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();

  function canChangeProfile() {
    if (busy || !online) return false;
    if (!window.dispatchEvent(new Event(beforeProfileChange, { cancelable: true }))) {
      notice('Guarda los cambios pendientes antes de cambiar o eliminar el perfil.', { type: 'warning' });
      return false;
    }
    return true;
  }

  function activateProfile(id) {
    if (id === profiles.activeId) return;
    if (connected) {
      if (canChangeProfile()) setConfirmation({ action: 'activate', id, name: profiles.items.find(profile => profile.id === id).name });
    } else {
      void applyChange('activate', id);
    }
  }

  function remove(profile) {
    if (busy || !online) return;
    const active = profile.id === profiles.activeId;
    if (active && !canChangeProfile()) return;
    setConfirmation({ action: 'delete', id: profile.id, name: profile.name, active });
  }

  async function applyChange(action, id) {
    const deletingActive = action === 'delete' && id === profiles.activeId;
    if ((action === 'activate' || deletingActive) && !canChangeProfile()) return;
    if (action === 'delete' && !deletingActive && (busy || !online)) return;
    setBusy(true);
    try {
      if (await api('profiles/' + action, { id })) setConfirmation(null);
    } finally { setBusy(false); }
  }

  async function create(event) {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      if (await api('profiles/create', { name })) {
        setName('');
        setCreating(false);
      }
    } finally { setBusy(false); }
  }

  return <section className="profile-picker"
    onMouseEnter={() => setOpen(true)}
    onMouseLeave={() => { if (!creating) setOpen(false); }}>
    <button type="button" className="profile-picker-trigger" aria-haspopup="menu" aria-expanded={open}
      disabled={!online || busy} onClick={() => setOpen(value => !value)}>
      <span className="profile-picker-avatar" aria-hidden="true">{initials}</span>
      <span className="profile-picker-trigger-copy">
        <strong>{activeProfile?.name ?? 'Mi perfil'}</strong>
        <small>{detail ?? 'Perfil local'}</small>
        <Badge className="profile-picker-badge">Local</Badge>
      </span>
      <ChevronDown size={14} aria-hidden="true"/>
    </button>
    {open && <div className="profile-picker-submenu" role="menu" aria-label="Cambiar de perfil">
      <div className="profile-picker-list">
        {profiles.items.map(profile => {
          const active = profile.id === profiles.activeId;
          return <div key={profile.id} className="profile-picker-item">
            <button type="button" role="menuitemradio" aria-checked={active} disabled={!online || busy}
              className={active ? 'profile-picker-option is-active' : 'profile-picker-option'}
              onClick={() => activateProfile(profile.id)}>
              <UserRound size={14} aria-hidden="true"/>
              <span>{profile.name}</span>
              {active && <Check className="profile-picker-check" size={13} aria-hidden="true"/>}
            </button>
            {profile.id !== 'default' && <button type="button" className="profile-picker-delete-item"
              aria-label={'Eliminar ' + profile.name} title={'Eliminar ' + profile.name}
              disabled={!online || busy} onClick={() => remove(profile)}><Trash2 size={13} aria-hidden="true"/></button>}
          </div>;
        })}
      </div>
      <div className="profile-picker-separator" role="separator"/>
      {creating
        ? <form className="profile-picker-form" onSubmit={create}>
          <Input aria-label="Nombre del perfil" placeholder="Nombre del perfil" value={name} maxLength={60} required autoFocus
            disabled={!online || busy} onChange={event => setName(event.target.value)}/>
          <Button type="submit" size="sm" disabled={!online || busy || !name.trim()}>Crear perfil</Button>
        </form>
        : <button type="button" className="profile-picker-option profile-picker-create" disabled={!online || busy}
          onClick={() => setCreating(true)}><Plus size={14} aria-hidden="true"/>Crear perfil</button>}
    </div>}
    {confirmation && createPortal(<ProfileConfirmation confirmation={confirmation} connected={connected} online={online} busy={busy}
      onCancel={() => { if (!busy) setConfirmation(null); }} onConfirm={() => applyChange(confirmation.action, confirmation.id)}/>, dialogRoot.current)}
  </section>;
}
