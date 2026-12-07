import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Copy, Wifi, X } from 'lucide-react';
import { Badge, Button, Switch } from './ui';
import { CopyLinkButton } from './output-controls';
import './network-access.css';

export function NetworkAccess({ state, online, api, notice, inline = false }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null), trigger = useRef(null);
  const network = state?.network;
  const legacyNetwork = Array.isArray(network?.addresses);
  const address = network?.address || '';
  const origin = address ? `http://${address}:${network.port}` : '';
  useEffect(() => {
    if (!open) return;
    const outside = e => { if (!root.current?.contains(e.target)) setOpen(false); };
    const escape = e => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  if (!network) return null;

  function share(enabled) {
    if (legacyNetwork && enabled && !network.addresses.length) {
      notice('Conecta el equipo a una red Wi-Fi o Ethernet.', { type: 'error' });
      return;
    }
    const body = legacyNetwork ? { address: enabled ? network.addresses[0] : '' } : { enabled };
    return api('network/share', body);
  }

  const description = origin
    ? (legacyNetwork ? 'Copia la URL del widget que quieras usar en el otro equipo.' : 'Abre este enlace en otro equipo para elegir un widget.')
    : 'Comparte tus widgets con equipos de la misma red.';

  const content = <>
    <p className="muted">Comparte tus widgets con equipos de la misma red Wi-Fi o Ethernet.</p>
    <div className="network-access-row">
      <div>
        <label htmlFor={inline ? 'share-widgets-inline' : 'share-widgets'}>Permitir acceso</label>
        <p className="help">{description}</p>
      </div>
      <Switch id={inline ? 'share-widgets-inline' : 'share-widgets'} aria-label="Acceso desde otros equipos" disabled={!online} checked={!!origin}
        onCheckedChange={share}/>
    </div>
    {origin && !legacyNetwork && <div className="network-access-link">
      <a href={origin} target="_blank" rel="noopener noreferrer">{origin}</a>
      <CopyLinkButton url={origin} notice={notice} size="sm"><Copy size={14}/>Copiar enlace</CopyLinkButton>
    </div>}
  </>;

  if (inline) return <section className="network-panel-inline" aria-label="Acceso desde otros equipos">{content}</section>;

  return <div className="network-access" ref={root}>
    <Button ref={trigger} variant="outline" className="network-trigger" aria-expanded={open} aria-controls="network-panel" aria-label="Acceso desde otros equipos" title="Acceso desde otros equipos" onClick={() => setOpen(!open)}>
      <Wifi size={17} aria-hidden="true"/>
      <span className="network-trigger-label">Otros equipos</span>
      <Badge className={origin ? 'success' : ''}>{origin ? 'Activo' : 'Inactivo'}</Badge>
      <ChevronDown size={14} aria-hidden="true"/>
    </Button>
    {open && <section id="network-panel" className="network-panel" aria-label="Acceso desde otros equipos">
      <div className="section-heading">
        <h2>Acceso desde otros equipos</h2>
        <Button variant="ghost" size="icon" aria-label="Cerrar acceso desde otros equipos" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X size={18}/></Button>
      </div>
      {content}
    </section>}
  </div>;
}
