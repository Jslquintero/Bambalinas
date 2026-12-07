import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Copy, ExternalLink, X } from 'lucide-react';
import { Badge, Button, Card, Dialog } from './ui';
import { SocialPlatformIcon } from './social-icons';
import { CopyLinkButton } from './output-controls';
import { ModuleHeader } from './module-header';
import { ModuleTourButton } from './module-tour';
import { TikTokConnectionPanel } from './tiktok-connection';
import { TwitchConnectionPanel } from './twitch-connection';
import twitchRegisterApp from '../assets/twitch-register-app.png';
import twitchAppActions from '../assets/twitch-app-actions.png';
import './stream-platform.css';
import './platforms-studio.css';

const twitchRedirect = `http://localhost:${typeof window !== 'undefined' && window.location.port ? window.location.port : '17900'}/api/twitch/callback`;

const platformIds = ['tiktok', 'twitch'];

function normalizePlatforms(value) {
  const list = Array.isArray(value) ? value.filter(id => platformIds.includes(id)) : [];
  return platformIds.filter(id => list.includes(id));
}

export function PlatformsStudio({ state, online, api, notice }) {
  const [alertOpen, setAlertOpen] = useState(false);
  const accept = useRef(null);
  const selected = normalizePlatforms(state?.settings?.Platforms);
  const platformsSelected = selected.length ? selected : ['tiktok'];
  const tiktokActive = platformsSelected.includes('tiktok');
  const twitchActive = platformsSelected.includes('twitch');
  const t = state?.tts;
  const tiktokConnected = Boolean(online && t?.connected);
  const twitchConnected = Boolean(state?.twitch?.connected);
  const twitchConfigured = Boolean(state?.twitch?.clientId || state?.twitch?.configured);
  const connections = [
    { id: 'tiktok', name: 'TikTok', connected: tiktokConnected },
    { id: 'twitch', name: 'Twitch', connected: twitchConnected },
  ];

  useEffect(() => {
    if (!alertOpen) return;
    const timer = window.setTimeout(() => accept.current?.focus(), 0);
    const escape = event => { if (event.key === 'Escape') setAlertOpen(false); };
    document.addEventListener('keydown', escape);
    return () => { window.clearTimeout(timer); document.removeEventListener('keydown', escape); };
  }, [alertOpen]);

  return <div className="platforms-studio editor-workspace">
    <ModuleHeader module="platforms" guide="platforms-header" title="Plataformas del directo" subtitle="Configura TikTok y Twitch por separado. Para elegir con qué plataformas emites, usa el menú de conexión superior."
      connections={connections} statusText="Cada sección guarda sus propios datos."
      actions={<ModuleTourButton module="platforms"/>}/>
    <div className="platforms-grid">
      <Card className="platforms-card" data-guide="platforms-tiktok">
        <div className="platforms-card-heading">
          <div className="platforms-card-title">
            <span className="platforms-card-icon tiktok" aria-hidden="true"><SocialPlatformIcon platform="tiktok" size={21}/></span>
            <div><h2>TikTok</h2><p className="help">Nombre de usuario de tu cuenta de TikTok.</p></div>
          </div>
          <div className="platforms-card-badges">
            {!tiktokActive && <Badge>Inactiva</Badge>}
            <Badge className={tiktokConnected ? 'success' : ''}>{!online ? 'Sin conexión' : t?.connected ? 'Conectada' : t?.connecting ? 'Conectando…' : t?.installing ? 'Instalando…' : 'Sin conectar'}</Badge>
          </div>
        </div>
        {!tiktokActive && <p className="inline-note platforms-inactive-note">Actívala desde el menú de conexión superior para usarla en el directo.</p>}
        <TikTokConnectionPanel state={state} online={online} api={api} notice={notice}/>
      </Card>
      <Card className="platforms-card" data-guide="platforms-twitch">
        <div className="platforms-card-heading">
          <div className="platforms-card-title">
            <span className="platforms-card-icon twitch" aria-hidden="true"><SocialPlatformIcon platform="twitch" size={21}/></span>
            <div><h2>Twitch</h2><p className="help">Client ID de tu aplicación y nombre del canal.</p></div>
          </div>
          <div className="platforms-card-badges">
            {!twitchActive && <Badge>Inactiva</Badge>}
            <Badge className={twitchConnected ? 'success' : ''}>{!online ? 'Sin conexión' : twitchConnected ? (state?.twitch?.live ? 'En directo' : 'Conectada') : twitchConfigured ? 'Client ID guardado' : 'Falta Client ID'}</Badge>
          </div>
        </div>
        {!twitchActive && <p className="inline-note platforms-inactive-note">Se activará al guardar su configuración o desde el menú de conexión superior.</p>}
        <TwitchConnectionPanel state={state} online={online} api={api} notice={notice} onHelp={() => setAlertOpen(true)}/>
      </Card>
    </div>
    <Dialog open={alertOpen} onClose={() => setAlertOpen(false)} className="stream-alert-dialog" backdropClassName="stream-alert-backdrop" aria-labelledby="stream-alert-title">
      <header className="stream-alert-header">
        <span className="stream-alert-icon"><AlertTriangle size={20} aria-hidden="true"/></span>
        <div><h2 id="stream-alert-title">Cómo conseguir tu Client ID de Twitch</h2><p className="muted">Twitch te pedirá estos datos al registrar la aplicación.</p></div>
        <Button variant="ghost" size="icon" aria-label="Cerrar aviso" onClick={() => setAlertOpen(false)}><X size={18}/></Button>
      </header>
      <div className="stream-alert-body">
        <p>La <strong>URL de redireccionamiento de OAuth</strong> no es tu enlace de directo ni una contraseña: es la dirección a la que Twitch devuelve al usuario después de autorizar la aplicación.</p>
        <figure className="stream-alert-figure">
          <figcaption><span className="stream-alert-step">Paso 1</span> Rellena el formulario de registro tal como se ve</figcaption>
          <a href={twitchRegisterApp} target="_blank" rel="noopener noreferrer" title="Abrir captura en tamaño completo">
            <img src={twitchRegisterApp} alt="Formulario de Twitch para registrar una aplicación con el nombre MiAplicacion, la URL de redireccionamiento http://localhost:17900/api/twitch/callback, categoría Application Integration y tipo de cliente Público."/>
          </a>
          <p className="help">El nombre puede ser cualquiera. Lo importante es que la URL coincida exactamente con la dirección que aparece arriba y que el tipo de cliente sea Público.</p>
        </figure>
        <ol>
          <li>Entra en la consola de desarrolladores de Twitch y pulsa <strong>Registrar tu aplicación</strong>.</li>
          <li>En <strong>Nombre</strong> escribe <strong>Stream Buddy</strong>. Debe ser único y se muestra a los usuarios cuando autorizan la app.</li>
          <li>
            <span>En <strong>URL de redireccionamiento de OAuth</strong> escribe esta dirección, pulsa <strong>Añadir</strong> y no le pongas barra final:</span>
            <div className="stream-alert-code-row">
              <code className="stream-alert-code">{twitchRedirect}</code>
              <CopyLinkButton url={twitchRedirect} notice={notice} message="URL de redirección copiada." fallback="URL de redirección" size="sm" variant="outline"><Copy size={13} aria-hidden="true"/>Copiar URL</CopyLinkButton>
            </div>
          </li>
          <li>En <strong>Categoría</strong> elige <strong>Application Integration</strong>.</li>
          <li>En <strong>Tipo de cliente</strong> elige <strong>Público</strong>. Stream Buddy es una aplicación de escritorio y no puede guardar un Client Secret de forma segura.</li>
          <li>Pulsa <strong>Crear</strong>.</li>
        </ol>
        <figure className="stream-alert-figure">
          <figcaption><span className="stream-alert-step">Paso 2</span> Pulsa <strong>Administrar</strong> en la aplicación creada</figcaption>
          <a href={twitchAppActions} target="_blank" rel="noopener noreferrer" title="Abrir captura en tamaño completo">
            <img className="stream-alert-figure-small" src={twitchAppActions} alt="Botones Administrar y Eliminar que aparecen en la aplicación de Twitch ya creada."/>
          </a>
          <p className="help">Dentro de <strong>Administrar</strong>, copia el valor del campo <strong>ID de cliente</strong> y pégalo en el campo Client ID de Twitch de Stream Buddy. No copies el Client Secret.</p>
        </figure>
        <p className="stream-alert-note"><strong>El Client ID es público y único.</strong> Identifica a tu aplicación, no es una contraseña, y debes guardarlo aquí para no volver a buscarlo. Stream Buddy lo oculta en pantalla y lo guarda cifrado en este equipo con tu usuario de Windows. No lo confundas con el Client Secret.</p>
      </div>
      <footer className="stream-alert-footer">
        <a className="button button-outline" href="https://dev.twitch.tv/console/apps" target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden="true"/>Abrir consola de Twitch</a>
        <Button ref={accept} onClick={() => setAlertOpen(false)}>Entendido</Button>
      </footer>
    </Dialog>
  </div>;
}
