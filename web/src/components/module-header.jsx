import { AudioLines, Bell, Brain, CirclePlay, Clapperboard, Coins, Dices, Eye, EyeOff, GalleryHorizontal, Gavel, Gift, Heart, MessageSquare, Monitor, Music2, PartyPopper, Plug, Radio, Share2, Sparkles, Trophy } from 'lucide-react';
import { Badge } from './ui';
import { SocialPlatformIcon } from './social-icons';
import { compatiblePlatforms, compatibilityLabel, platformNames } from '../lib/platform-scope';
import { useActivePlatforms } from '../hooks/use-active-platforms';
import './module-header.css';

const moduleMeta = {
  tts: { icon: AudioLines, tone: 'mint', title: 'Texto a voz' },
  platforms: { icon: Plug, tone: 'mint', title: 'Plataformas del directo' },
  layout: { icon: Monitor, tone: 'violet', title: 'Escena principal' },
  introOutro: { icon: CirclePlay, tone: 'violet', title: 'Intro, Outro y BRB' },
  censor: { icon: EyeOff, tone: 'violet', title: 'Censura rápida' },
  riot: { icon: Trophy, tone: 'mint', title: 'Tarjeta de rango' },
  ads: { icon: Clapperboard, tone: 'orange', title: 'Cola de anuncios' },
  banners: { icon: GalleryHorizontal, tone: 'violet', title: 'Anuncios rotativos' },
  notifications: { icon: Bell, tone: 'mint', title: 'Notificaciones' },
  activity: { icon: Radio, tone: 'mint', title: 'Chat y eventos' },
  chat: { icon: MessageSquare, tone: 'pink', title: 'Chat flotante' },
  likes: { icon: Heart, tone: 'pink', title: 'Top likes' },
  viewerCounter: { icon: Eye, tone: 'mint', title: 'Contador de espectadores' },
  gifters: { icon: Gift, tone: 'amber', title: 'Top gifters' },
  points: { icon: Coins, tone: 'violet', title: 'Puntos del canal' },
  auction: { icon: Gavel, tone: 'orange', title: 'Subasta' },
  wheel: { icon: Dices, tone: 'violet', title: 'Rueda de desafíos' },
  giveaway: { icon: PartyPopper, tone: 'orange', title: 'Sorteo' },
  quiz: { icon: Brain, tone: 'violet', title: 'Quiz del chat' },
  social: { icon: Share2, tone: 'violet', title: 'Redes sociales' },
  commands: { icon: Sparkles, tone: 'violet', title: 'Comandos de chat' },
  spotify: { icon: Music2, tone: 'mint', title: 'Canción actual' },
};

export function ModulePlatformCompatibility({ module }) {
  const active = useActivePlatforms();
  const compatible = compatiblePlatforms(module, active);
  if (!compatible.length) return null;
  const label = compatibilityLabel(compatible);
  return <span className="module-compat" title={`Compatible con ${label}`}>
    <span className="module-compat-label">Compatible con</span>
    {compatible.map((platform, index) => <span key={platform} className="module-compat-platform">
      {index > 0 && <span className="module-compat-sep">y</span>}
      <span className={`module-compat-icon is-${platform}`} aria-hidden="true"><SocialPlatformIcon platform={platform} size={13}/></span>
      <span className="module-compat-name">{platformNames[platform]}</span>
    </span>)}
  </span>;
}

export function ModuleHeader({ module, title, subtitle, eyebrow, guide, connected, connections, statusText, actions, secondaryActions, compatibility = true, className = '' }) {
  const meta = moduleMeta[module] ?? {};
  const Icon = meta.icon;
  const status = Array.isArray(connections)
    ? connections.map(item => <Badge key={item.id} className={item.connected ? 'success' : ''}>{item.name} {item.connected ? 'conectado' : 'sin conectar'}</Badge>)
    : connected !== undefined ? <Badge className={connected ? 'success' : ''}>{connected ? 'TikTok conectado' : 'TikTok sin conectar'}</Badge> : null;
  return <header className={['module-header', className].filter(Boolean).join(' ')} data-guide={guide} data-tone={meta.tone}>
    <div className="module-header-title">
      {Icon && <span className={`module-header-icon is-${meta.tone}`} aria-hidden="true"><Icon size={22}/></span>}
      <div className="module-header-copy">
        {eyebrow && <p className="module-header-eyebrow">{eyebrow}</p>}
        <h1 className="module-header-heading">{title ?? meta.title}</h1>
        {subtitle && <p className="module-header-subtitle">{subtitle}</p>}
        {status && <div className="module-header-status">
          {status}
          {statusText && <span className="module-header-status-text">{statusText}</span>}
        </div>}
      </div>
    </div>
    {(actions || compatibility) && <div className="module-header-actions">
      {compatibility && <ModulePlatformCompatibility module={module}/>}
      {actions}
    </div>}
    {secondaryActions && <div className="module-header-secondary" role="group" aria-label="Acciones de edición">
      {secondaryActions}
    </div>}
  </header>;
}
