import { useOutputOrigin } from '../hooks/use-output-origin';
import { useState } from 'react';
import { Code2, ExternalLink, Eye, EyeOff, Image, Palette } from 'lucide-react';
import { Badge, Button, Card, Input, Select } from './ui';
import { EditorTabs } from './editor-tabs';
import { CopyLinkButton, OutputLinks } from './output-controls';
import { ModuleHeader } from './module-header';
import { ModuleTourButton } from './module-tour';
import { useNotificationSettings } from '../hooks/use-notification-settings';
import { appearanceDefaults, spotifySize, validateSpotifyConfig } from '../../../shared/spotify';
import { applySpotifyWidgetTheme } from '../../../shared/widget-themes';
import { SpotifyCoverSettings, SpotifyDesignSettings } from './spotify-appearance';
import { SpotifyCssEditor } from './spotify-css-editor';
import { SpotifyPreview } from './spotify-playback';
import { SpotifyVisibilitySettings } from './spotify-visibility';
import './spotify-editor.css';
import './spotify-cover-finishes.css';

const spotifyStorage = {
  key: 'live-studio.spotify.pending.v1',
  validate: validateSpotifyConfig,
  migrate: value => value,
  action: 'spotify/save',
};

function sourceStatus(tool, online) {
  if (!online) return 'Estudio sin conexión';
  if (tool.connecting) return 'Esperando autorización';
  if (tool.error) return 'Error de conexión';
  if ((tool.config.mode || 'local') !== 'local') return tool.connected ? 'Cuenta conectada' : 'Cuenta sin conectar';
  if (tool.config.enabled === false) return 'Lectura detenida';
  if (tool.playback) return 'Reproducción detectada';
  return tool.connected ? 'Reproductor detectado' : 'Buscando un reproductor';
}

function SpotifySource({ tool, config, setDraft, online, api, notice, save, saving, dirty }) {
  const [action, setAction] = useState('');
  const [showClientId, setShowClientId] = useState(false);
  const local = (config.mode || 'local') === 'local';
  const sameSource = (tool.config.mode || 'local') === (config.mode || 'local');
  const sameAccount = sameSource && (tool.config.clientId || '') === (config.clientId || '');
  const canDisconnect = sameSource && (local ? tool.config.enabled !== false : tool.connected || tool.connecting);
  const disabled = !online || saving || Boolean(action);
  const redirect = window.location.origin + '/api/spotify/callback';

  async function run(nextAction) {
    setAction(nextAction);
    try {
      if ((nextAction === 'connect' || dirty) && !await save()) return;
      const result = await api('spotify/' + nextAction);
      if (result?.authorizationUrl) window.location.assign(result.authorizationUrl);
      else if (result && nextAction === 'connect' && local) notice('Lectura local activada. Reproduce una canción en tu navegador o reproductor.');
    } finally {
      setAction('');
    }
  }

  return <Card className="spotify-source" data-guide="spotify-source">
    <details open>
      <summary>
        <span className="spotify-disclosure"><span>Fuente de música</span>
          <Badge className={online && tool.connected && !tool.error ? 'success' : ''}>{sourceStatus(tool, online)}</Badge>
        </span>
      </summary>
      <div className="spotify-form">
        <label>Obtener la canción desde
          <Select value={config.mode || 'local'} disabled={Boolean(action)} onChange={event => {
            const mode = event.target.value;
            setDraft(previous => ({ ...previous, mode, enabled: true }));
          }}>
            <option value="local">Este PC · Navegador o reproductor</option>
            <option value="api">Cuenta de Spotify · Web API</option>
          </Select>
        </label>
        {local ? <p className="help spotify-local-help">Reproduce una canción en tu navegador o reproductor. También puedes usar Spotify o AIMP.</p> : <>
          <p className="help">Muestra la canción que suena en tu cuenta de Spotify desde cualquier dispositivo: el móvil, la tablet, otro PC o un altavoz. Solo se lee el título, el artista y la carátula; Stream Buddy no reproduce ni controla tu música.</p>
          <label>Client ID
            <div className="spotify-secret">
              <Input type={showClientId ? 'text' : 'password'} value={config.clientId || ''} disabled={Boolean(action)} maxLength={32} autoComplete="off" spellCheck={false} placeholder="Client ID de tu app de Spotify" onChange={event => {
                const clientId = event.target.value.trim();
                setDraft(previous => ({ ...previous, clientId }));
              }}/>
              <button type="button" className="spotify-secret-toggle" disabled={Boolean(action)} aria-label={showClientId ? 'Ocultar Client ID' : 'Mostrar Client ID'} aria-pressed={showClientId} title={showClientId ? 'Ocultar Client ID' : 'Mostrar Client ID'} onClick={() => setShowClientId(value => !value)}>
                {showClientId ? <EyeOff size={15}/> : <Eye size={15}/>}
              </button>
            </div>
          </label>
          <details className="spotify-guide">
            <summary>Cómo crear tu app de Spotify</summary>
            <ol>
              <li>Entra en <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer">Spotify for Developers <ExternalLink size={12}/></a>, inicia sesión con tu cuenta y pulsa <strong>Create app</strong>.</li>
              <li>Ponle un nombre y una descripción, marca <strong>Web API</strong> y acepta las condiciones. No necesitas marcar Web Playback SDK.</li>
              <li>Añade esta dirección en <strong>Redirect URIs</strong>. Debe coincidir exactamente, sin espacios ni barras finales.
                <code>{redirect}</code>
                <CopyLinkButton url={redirect} notice={notice} size="sm">Copiar Redirect URI</CopyLinkButton>
              </li>
              <li>En <strong>Settings</strong>, copia el <strong>Client ID</strong> y pégalo arriba. Después pulsa Conectar Spotify y autoriza la lectura.</li>
              <li>En <strong>Users Management</strong> (Usuarios y acceso), añade el correo de tu cuenta de Spotify. La app está en modo desarrollo y solo las cuentas añadidas pueden usarla.</li>
            </ol>
            <p className="help">La app debe ser de una cuenta con Spotify Premium. <a href="https://developer.spotify.com/documentation/web-api/concepts/quota-modes" target="_blank" rel="noopener noreferrer">Consulta los requisitos de Premium y acceso a la app</a>.</p>
          </details>
        </>}
        <div className="actions">
          <Button disabled={disabled || (!local && !/^[a-f0-9]{32}$/i.test(config.clientId || ''))} onClick={() => run('connect')}>
            {action === 'connect' ? 'Preparando…' : local ? 'Activar lectura local' : sameAccount && tool.connected ? 'Volver a conectar' : 'Conectar Spotify'}
          </Button>
          <Button variant="outline" disabled={disabled || !canDisconnect} onClick={() => run('disconnect')}>
            {action === 'disconnect' ? 'Desconectando…' : local ? 'Detener lectura local' : 'Desconectar Spotify'}
          </Button>
        </div>
      </div>
    </details>
    {tool.error && <p className="spotify-error" role="alert">{tool.error}</p>}
  </Card>;
}

export function SpotifyStudio({ tool, api, notice, online }) {
  const outputOrigin = useOutputOrigin();
  const [tab, setTab] = useState('design');
  const { config: draft, setConfig: setDraft, dirty, saving, error, save } = useNotificationSettings(tool.config, undefined, api, online, spotifyStorage);
  const config = { ...appearanceDefaults, ...draft };
  const update = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  const output = new URL(tool.url, outputOrigin).href;
  const [width, height] = spotifySize(config.playerStyle, config);
  const saveStatus = saving ? 'Guardando…' : dirty
    ? online ? 'Cambios pendientes' : 'Cambios conservados en este navegador'
    : 'Cambios guardados automáticamente';

  return <div className="spotify-studio">
    <ModuleHeader module="spotify" guide="spotify-heading" title="Música en directo"
      subtitle="Muestra la canción, el artista y la carátula en tu transmisión."
      actions={<>
        <ModuleTourButton module="spotify"/>
        <OutputLinks url={output} notice={notice} iconSize={14} size="sm"/>
      </>}/>
    <SpotifySource {...{ tool, config, setDraft, online, api, notice, save, saving, dirty }}/>
    <div className="spotify-workspace">
      <Card className="spotify-preview-panel" aria-label="Vista previa y enlace de salida" data-guide="spotify-preview">
        <SpotifyPreview config={config} playback={online && tool.connected && !tool.error ? tool.playback : null} dimensions={`${width} × ${height} px`}/>
        <div className="spotify-broadcast">
          <h3>Enlace para el directo</h3>
          <p className="help">Pega el enlace en una fuente de navegador de TikTok LIVE Studio y usa las dimensiones de la vista previa.</p>
          <details>
            <summary>Ver URL</summary>
            <code>{output}</code>
          </details>
        </div>
      </Card>
      <Card className="spotify-settings" aria-label="Ajustes del widget" data-guide="spotify-settings">
        <div className="spotify-settings-heading">
          <h2>Ajustes del widget</h2>
          <div className="spotify-save">
            <p role="status" className={error ? 'spotify-error' : 'help'}>{error || saveStatus}</p>
            {error && <Button variant="outline" size="sm" disabled={!online || saving} onClick={save}>Reintentar guardado</Button>}
          </div>
        </div>
        <EditorTabs
          label="Ajustes de música"
          value={tab}
          onChange={setTab}
          className="spotify-tabs-root"
          listClassName="spotify-tabs"
          tabs={[
            { id: 'design', label: 'Diseño', icon: Palette, content: <SpotifyDesignSettings config={config} update={update}/> },
            { id: 'cover', label: 'Carátula', icon: Image, content: <SpotifyCoverSettings config={config} update={update} notice={notice}/> },
            { id: 'visibility', label: 'Visibilidad', icon: Eye, content: <SpotifyVisibilitySettings config={config} update={update}/> },
            { id: 'advanced', label: 'Avanzado', icon: Code2, content: <SpotifyCssEditor config={config} update={update} notice={notice}
              onThemeImport={theme => setDraft(previous => applySpotifyWidgetTheme({ ...appearanceDefaults, ...previous }, theme))}/> },
          ]}
        />
      </Card>
    </div>
  </div>;
}
