import { OutputOriginProvider } from './hooks/use-output-origin';
import { AdsStudio } from './components/ads-studio';
import { useEffect, useRef, useState } from 'react';
import { AudioLines, Bell, Brain, ChevronDown, ChevronRight, CirclePlay, Clapperboard, Coins, Dices, Eye, EyeOff, GalleryHorizontal, Gavel, Gift, Globe, Heart, LayoutDashboard, Menu, MessageSquare, Monitor, Music2, PartyPopper, Radio, Share2, Sparkles, Trophy } from 'lucide-react';
import { siDiscord, siGithub, siPaypal } from 'simple-icons';
import { appLinks } from '../../shared/app-info';
import { Button, Card } from './components/ui';
import { useRoute } from './hooks/use-route';
import { useExternalLinks } from './hooks/use-external-links';
import { StreamPlatform } from './components/stream-platform';
import { PlatformsStudio } from './components/platforms-studio';
import { useStudio } from './hooks/use-studio';
import { ActivePlatformsProvider } from './hooks/use-active-platforms';
import { VoiceStudio } from './components/voice-studio';
import { LayoutStudio } from './components/layout-studio';
import { IntroOutroStudio } from './components/intro-outro-studio';
import { CensorStudio } from './components/censor-studio';
import { NotificationsStudio } from './components/notifications-studio';
import { ActivityStudio } from './components/activity-studio';
import { ChatStudio } from './components/chat-studio';
import { CommandsStudio } from './components/commands-studio';
import { LikesStudio } from './components/likes-studio';
import { ViewerCounterStudio } from './components/viewer-counter-studio';
import { GiftersStudio } from './components/gifters-studio';
import { PointsStudio } from './components/points-studio';
import { AuctionStudio } from './components/auction-studio';
import { WheelStudio } from './components/wheel-studio';
import { GiveawayStudio } from './components/giveaway-studio';
import { QuizStudio } from './components/quiz-studio';
import { RiotStudio } from './components/riot-studio';
import { SocialStudio } from './components/social-studio';
import { BannersStudio } from './components/banners-studio';
import { SpotifyStudio } from './components/spotify-studio';
import { Home } from './components/home';
import { ModuleTour } from './components/module-tour';
import { guideFor } from './lib/module-guides';
import { ToastRegion } from './components/toast';
import { TikTokVerifyDialog } from './components/tiktok-verify-dialog';
import { UpdateDialog } from './components/update-dialog';
import { ReleaseNotesDialog } from './components/release-notes-dialog';
import { useUpdateCheck } from './hooks/use-update-check';
import { useReleaseNotes } from './hooks/use-release-notes';
import { StudioProfileContext } from './hooks/use-studio-profile';
import { availableModules, hiddenWithoutTikTok, normalizePlatforms } from './lib/platform-scope';
import { moduleFamilies } from './lib/module-families';

// Oculta la Tarjeta de rango del menú y de «Salidas del directo» hasta contar
// con una API key oficial de Riot. Cambia a true para volver a mostrarla.
const RIOT_RANK_VISIBLE = false;
const allWidgets = [
  { id: 'riot', title: 'Tarjeta de rango', description: 'Rango actual de LoL o TFT.', icon: Trophy, color: 'mint', action: 'Configurar rango' },
  { id: 'layout', title: 'Editor de escenas', description: 'Escenas, temas y salidas del directo.', icon: Monitor, color: 'violet', action: 'Abrir editor' },
  { id: 'introOutro', title: 'Intro, Outro y BRB', description: 'Starting Soon con contador, despedida y pantalla BRB con atajo global.', icon: CirclePlay, color: 'violet', action: 'Abrir editor' },
  { id: 'censor', title: 'Censura rápida', description: 'Cubre el directo con un atajo global: vidrio esmerilado, desenfoque gaussiano, mosaico de píxeles, color o imagen.', icon: EyeOff, color: 'violet', action: 'Configurar censura' },
  { id: 'viewerCounter', title: 'Contador de espectadores', description: 'Icono de la plataforma y espectadores del directo en tiempo real.', icon: Eye, color: 'mint', action: 'Configurar contador' },
  { id: 'ads', title: 'Cola de anuncios', description: 'Cola de videos para anuncios.', icon: Clapperboard, color: 'orange', action: 'Gestionar anuncios' },
  { id: 'banners', title: 'Anuncios rotativos', description: 'Espacio publicitario con imágenes y SVG animados.', icon: GalleryHorizontal, color: 'violet', action: 'Configurar banners' },
  { id: 'notifications', title: 'Alertas del directo', description: 'Alertas de seguidores, regalos y más.', icon: Bell, color: 'mint', action: 'Configurar alertas' },
  { id: 'activity', title: 'Chat y eventos', description: 'Chat y eventos de TikTok y Twitch en una sola lista.', icon: Radio, color: 'mint', action: 'Configurar actividad' },
  { id: 'chat', title: 'Chat flotante', description: 'Comentarios deslizándose al estilo NicoNico Douga.', icon: MessageSquare, color: 'violet', action: 'Configurar chat' },
  { id: 'likes', title: 'Quién da más «Me gusta»', description: 'Clasificación de likes en directo.', icon: Heart, color: 'orange', action: 'Configurar Top likes' },
  { id: 'gifters', title: 'Quién envía más regalos', description: 'Clasificación de regalos en directo.', icon: Gift, color: 'mint', action: 'Configurar Top gifters' },
  { id: 'points', title: 'Puntos del canal', description: 'Premia la participación en TikTok y Twitch y gástalos en comandos.', icon: Coins, color: 'violet', action: 'Configurar puntos' },
  { id: 'auction', title: 'Subasta con regalos', description: 'Host live auctions where viewers bid with gifts to reach the top.', icon: Gavel, color: 'orange', action: 'Configurar subasta' },
  { id: 'social', title: 'Redes sociales', description: 'Highlight your social channels with eye-catching pop-up rotations.', icon: Share2, color: 'violet', action: 'Configurar redes' },
  { id: 'commands', title: 'Comandos de chat', description: 'GIF, sonidos y lista de comandos en TikTok y Twitch.', icon: Sparkles, color: 'violet', action: 'Configurar comandos' },
  { id: 'wheel', title: 'Rueda de desafíos', description: 'Haz que tu comunidad gaste puntos o canjee una recompensa de Twitch para girar la rueda.', icon: Dices, color: 'violet', action: 'Configurar rueda' },
  { id: 'giveaway', title: 'Sorteo', description: 'Elige ganadores y suplentes con un sorteo visual de tragaperras.', icon: PartyPopper, color: 'orange', action: 'Configurar sorteo' },
  { id: 'quiz', title: 'Quiz del chat', description: 'Trivia, preguntas con imagen y ahorcado con puntos y podio final.', icon: Brain, color: 'violet', action: 'Configurar quiz' },
  { id: 'spotify', title: 'Canción actual', description: 'Canción actual, artista y carátula.', icon: Music2, color: 'mint', action: 'Configurar música' },
];
const widgets = allWidgets.filter(({ id }) => RIOT_RANK_VISIBLE || id !== 'riot');
const widgetById = new Map(widgets.map(widget => [widget.id, widget]));
// El TTS no tiene salida propia, así que solo aparece en el menú.
const navigationOnly = {
  tts: { id: 'tts', title: 'Texto a voz', icon: AudioLines },
};
// Cualquier widget que no esté asignado a una familia (por ejemplo, la Tarjeta
// de rango si se vuelve a mostrar) cae en «Otras herramientas» en vez de
// desaparecer del menú.
const familyModuleIds = new Set(moduleFamilies.flatMap(family => family.modules));
const ungroupedWidgets = widgets.filter(widget => !familyModuleIds.has(widget.id));
const widgetFamilySource = ungroupedWidgets.length
  ? [...moduleFamilies, { id: 'other', title: 'Otras herramientas', modules: ungroupedWidgets.map(widget => widget.id) }]
  : moduleFamilies;
const navigationGroups = [
  { id: 'general', title: 'General', items: [
    { id: 'home', title: 'Vista general', icon: LayoutDashboard },
  ] },
  ...widgetFamilySource.map(family => ({
    id: family.id,
    title: family.title,
    items: family.modules
      .map(id => widgetById.get(id) ?? navigationOnly[id])
      .filter(Boolean)
      .map(({ id, title, icon }) => ({ id, title, icon })),
  })),
];
const widgetFamilies = widgetFamilySource.map(family => ({
  id: family.id,
  title: family.title,
  items: family.modules.map(id => widgetById.get(id)).filter(Boolean),
}));
const navigationItems = navigationGroups.flatMap(group => group.items.flatMap(item => item.items ?? [item]));
function navigationTrail(view, compositions = []){
  if (view === 'platforms') return ['General', 'Plataformas'];
  for (const group of navigationGroups) {
    for (const item of group.items) {
      if (item.id === view) return [group.title, item.title];
      if (item.id === 'layout' && view?.startsWith('layout:')) {
        const name = compositions.find(composition => 'layout:' + composition.id === view)?.name;
        return name ? [group.title, item.title, name] : [group.title, item.title];
      }
      const child = item.items?.find(child => child.id === view);
      if (child) return [group.title, item.title, child.title];
    }
  }
  return [];
}
export default function App(){
 const {state,notice,toasts,dismissToast,online,api}=useStudio();const updateCheck=useUpdateCheck();const releaseNotes=useReleaseNotes();const [view,setView]=useRoute(),[menu,setMenu]=useState(false); const discovered=useRef(null);
 useExternalLinks(notice);
 const appShell = useRef(null);
 const profileId = state?.profiles?.activeId ?? 'default';
 const connection = state?.token ?? profileId;
 useEffect(()=>{if(view==='tts'&&state&&discovered.current!==connection&&!state.tts.resources?.task?.running){discovered.current=connection;void api('tts/refresh');}},[view,state,api,connection]);
 useEffect(() => {
   if (state && view?.startsWith('layout:') && !state.tools.layout.compositions?.some(item => item.id === view.slice(7))) {
     setView('layout', { replace: true });
   }
 }, [view, state, setView]);
 const compositions=state?.tools.layout.compositions ?? [];
 const currentTitle=navigationItems.find(item=>item.id===view)?.title
   ?? compositions.find(composition=>'layout:'+composition.id===view)?.name
   ?? (view === 'platforms' ? 'Plataformas' : undefined);
 const currentTrail=navigationTrail(view, compositions);
 useEffect(()=>{document.title=currentTitle?currentTitle+' · Bambalinas':'Bambalinas';},[currentTitle]);
 useEffect(()=>{document.documentElement.scrollTop=0;document.body.scrollTop=0;},[view]);
 const go=(id,options)=>{setView(id,options);setMenu(false);}; const open=async id=>{go(id);if(id!=='tts')await api('start',{tool:id});};
 const t=state?.tts;
 const platforms = normalizePlatforms(state?.settings?.Platforms);
 const platformKey = platforms.join(',');
 const visibleFamilies = availableModules(widgetFamilies, platforms);
 const visibleNavigationGroups = availableModules(navigationGroups, platforms);
 useEffect(() => {
   if (!view || platforms.includes('tiktok') || !hiddenWithoutTikTok.has(view)) return;
   notice('Esa herramienta requiere TikTok. Te llevamos a Vista general.', { type: 'info' });
   setView('home', { replace: true });
 }, [view, platformKey, setView, notice]);
 const tourModule = view?.startsWith('layout:') ? 'layout' : (guideFor(view) ? view : null);
 return <div className="app-shell" ref={appShell}><aside className={menu?'sidebar mobile-open':'sidebar'}><a className="brand" href="/" onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();go('home');}}} aria-label="Bambalinas inicio"><span className="brand-mark"><AudioLines/></span><span>Bamba<span className="brand-light">linas</span><small>CENTRO DE DIRECTO</small></span></a>
 <SidebarNavigation groups={visibleNavigationGroups} view={view} go={go}/><div className="sidebar-bottom">
   <div className="sidebar-footer">
     <a className="sidebar-donate" href={appLinks.donate} target="_blank" rel="noopener noreferrer" title="Donar por PayPal" aria-label="Donar por PayPal"><BrandIcon icon={siPaypal} size={14}/><span>Donar</span></a>
     <div className="sidebar-social" aria-label="Enlaces oficiales">
       <a className="sidebar-social-link" href={appLinks.website} target="_blank" rel="noopener noreferrer" title="Web oficial" aria-label="Web oficial"><Globe size={16} aria-hidden="true"/></a>
       <a className="sidebar-social-link" href={appLinks.repository} target="_blank" rel="noopener noreferrer" title="Repositorio en GitHub" aria-label="Repositorio en GitHub"><BrandIcon icon={siGithub}/></a>
       <a className="sidebar-social-link" href={appLinks.discord} target="_blank" rel="noopener noreferrer" title="Discord oficial" aria-label="Discord oficial"><BrandIcon icon={siDiscord}/></a>
     </div>
     <button type="button" className="sidebar-version" onClick={releaseNotes.show} title="Ver novedades de esta versión" aria-label={`Ver novedades de Bambalinas v${__APP_VERSION__}`}><Sparkles size={10} aria-hidden="true"/><span>Bambalinas <small>v{__APP_VERSION__}</small></span></button>
   </div>
  </div></aside>{menu&&<button className="sidebar-scrim" aria-label="Cerrar menú" onClick={()=>setMenu(false)}/>}
 <div className="main-shell"><header className="topbar"><div className="breadcrumb"><Button variant="ghost" size="icon" className="mobile-menu" aria-label="Abrir menú" onClick={()=>setMenu(true)}><Menu/></Button>{currentTrail.map((crumb,index)=>index===currentTrail.length-1?<strong key={`${crumb}-${index}`}>{crumb}</strong>:<span className="breadcrumb-crumb" key={`${crumb}-${index}`}>{crumb}<ChevronRight size={14} aria-hidden="true"/></span>)}</div><div className="topbar-actions"><StreamPlatform key={profileId} state={state} online={online} api={api} notice={notice} navigate={go} profiles={state?.profiles}/></div></header>
 <StudioProfileContext.Provider key={profileId} value={profileId}>
 <ActivePlatformsProvider platforms={platforms}><OutputOriginProvider network={state?.network}><main>{view !== 'ads' && view !== 'riot' && view !== 'home' && view !== 'platforms' && view !== 'spotify' && view !== 'notifications' && view !== 'activity' && view !== 'chat' && view !== 'likes' && view !== 'gifters' && view !== 'points' && view !== 'auction' && view !== 'wheel' && view !== 'giveaway' && view !== 'quiz' && view !== 'commands' && view !== 'social' && view !== 'banners' && view !== 'layout' && view !== 'introOutro' && view !== 'censor' && view !== 'viewerCounter' && !view?.startsWith('layout:') && <div className="page-heading"><div><p className="eyebrow">Tu espacio. Tu directo.</p><h1>{view==='tts'?'La voz de tu comunidad.':'Tus anuncios, en orden.'}</h1><p className="muted">{view==='tts'?'Haz que cada mensaje forme parte del directo.': 'Prepara y controla tu herramienta desde tu espacio de trabajo.'}</p></div></div>}
 {view==='home'&&<Home families={visibleFamilies} state={state} online={online} open={open} notice={notice}/>}
 <div hidden={view!=='platforms'}>{state?<PlatformsStudio state={state} online={online} api={api} notice={notice}/>:view==='platforms'&&<Card className="loading" role="status">Conectando con tu estudio…</Card>}</div>
 <div hidden={view!=='tts'}>{state?<VoiceStudio state={state} api={api} notice={notice} online={online}/>:<Card className="loading" role="status">Conectando con tu estudio…</Card>}</div>
 <div hidden={view!=='layout'}>{state&&<LayoutStudio tool={state.tools.layout} fonts={state.tools.notifications?.fonts} api={api} notice={notice} online={online} open={go}/>}</div>
  <div hidden={view!=='introOutro'}>{state?.tools.introOutro?<IntroOutroStudio tool={state.tools.introOutro} fonts={state.tools.notifications?.fonts} api={api} notice={notice} online={online}/>:view==='introOutro'&&<Card className="loading" role="status">{state?'Reinicia Bambalinas para cargar Intro, Outro y BRB.':'Conectando con tu estudio…'}</Card>}</div>
  <div hidden={view!=='censor'}>{state?.tools.censor?<CensorStudio tool={state.tools.censor} api={api} notice={notice} online={online}/>:view==='censor'&&<Card className="loading" role="status">{state?'Reinicia Bambalinas para cargar Censura rápida.':'Conectando con tu estudio…'}</Card>}</div>
 {state?.tools.layout.compositions?.map(composition=><div key={composition.id} hidden={view!=='layout:'+composition.id}><CompositionEditor active={view==='layout:'+composition.id} tool={state.tools.layout} fonts={state.tools.notifications?.fonts} compositionId={composition.id} api={api} notice={notice} online={online} open={go}/></div>)}
 {view==='riot' && state?.tools.riot && <RiotStudio tool={state.tools.riot} fonts={state.tools.notifications?.fonts} online={online} api={api} notice={notice}/>}
 {view==='ads'&&state?.tools.ads?.config && <AdsStudio outputConnected={state.adsOutputConnected} tool={state.tools.ads} token={state.token} api={api} notice={notice}/>}
 <div hidden={view!=='notifications'}>{state?.tools.notifications?<NotificationsStudio tool={state.tools.notifications} api={api} notice={notice} connected={online&&t?.connected} online={online} platforms={state?.settings?.Platforms} twitchConnected={Boolean(state?.twitch?.connected)}/>:view==='notifications'&&<Card className="loading">{state?'Reinicia Bambalinas para cargar el módulo de notificaciones.':'Conectando con tu estudio…'}</Card>}</div>
 <div hidden={view!=='activity'}>{state?.tools.activity?<ActivityStudio tool={state.tools.activity} fonts={state.tools.notifications?.fonts} api={api} notice={notice} connected={online&&t?.connected} twitchConnected={online&&Boolean(state?.twitch?.connected)} platforms={platforms} online={online} token={state.token}/>:view==='activity'&&<Card className="loading">{state?'Reinicia Bambalinas para cargar Chat y eventos.':'Conectando con tu estudio…'}</Card>}</div>
 <div hidden={view!=='chat'}>{state?.tools.chat?<ChatStudio tool={state.tools.chat} fonts={state.tools.notifications?.fonts} api={api} notice={notice} online={online} tiktokConnected={online&&t?.connected} twitchConnected={online&&Boolean(state?.twitch?.connected)} platforms={platforms} active={view==='chat'}/>:view==='chat'&&<Card className="loading">{state?'Reinicia Bambalinas para cargar el Chat flotante.':'Conectando con tu estudio…'}</Card>}</div>
 <div hidden={view!=='likes'}>{state?.tools.likes?<LikesStudio tool={state.tools.likes} api={api} notice={notice} online={online} connected={online&&t?.connected}/>:view==='likes'&&<Card>Reinicia Bambalinas para cargar Top likes.</Card>}</div>
 <div hidden={view!=='viewerCounter'}>{state?.tools.viewerCounter?<ViewerCounterStudio tool={state.tools.viewerCounter} fonts={state.tools.notifications?.fonts} api={api} notice={notice} online={online} connected={online&&t?.connected} twitchConnected={online&&Boolean(state?.twitch?.connected)}/>:view==='viewerCounter'&&<Card>Reinicia Bambalinas para cargar el Contador de espectadores.</Card>}</div>
 <div hidden={view!=='gifters'}>{state?.tools.gifters?<GiftersStudio tool={state.tools.gifters} api={api} notice={notice} online={online} connected={online&&t?.connected} twitchConnected={online&&Boolean(state?.twitch?.connected)} platforms={platforms}/>:view==='gifters'&&<Card>Reinicia Bambalinas para cargar Top gifters.</Card>}</div>
  <div hidden={view!=='points'}>{state?.tools.points?<PointsStudio tool={state.tools.points} api={api} notice={notice} online={online} connected={online&&t?.connected} twitchConnected={online&&Boolean(state?.twitch?.connected)} platforms={platforms}/>:view==='points'&&<Card>Reinicia Bambalinas para cargar Puntos del canal.</Card>}</div>
 <div hidden={view!=='auction'}>{state?.tools.auction?<AuctionStudio tool={state.tools.auction} api={api} notice={notice} online={online} connected={online&&t?.connected} twitchConnected={online&&Boolean(state?.twitch?.connected)} platforms={platforms}/>:view==='auction'&&<Card>Reinicia Bambalinas para cargar Subasta.</Card>}</div>
 <div hidden={view!=='wheel'}>{state?.tools.wheel?<WheelStudio tool={state.tools.wheel} api={api} notice={notice} online={online} connected={online&&t?.connected} twitchConnected={online&&Boolean(state?.twitch?.connected)} platforms={platforms}/>:view==='wheel'&&<Card>Reinicia Bambalinas para cargar la Rueda de desafíos.</Card>}</div>
 <div hidden={view!=='giveaway'}>{state?.tools.giveaway?<GiveawayStudio tool={state.tools.giveaway} api={api} notice={notice} online={online}/>:view==='giveaway'&&<Card>Reinicia Bambalinas para cargar Sorteo.</Card>}</div>
  <div hidden={view!=='quiz'}>{state?.tools.quiz?<QuizStudio tool={state.tools.quiz} api={api} notice={notice} online={online}/>:view==='quiz'&&<Card>Reinicia Bambalinas para cargar el Quiz del chat.</Card>}</div>
  <div hidden={view!=='social'}>{state?.tools.social?<SocialStudio tool={state.tools.social} fonts={state.tools.notifications?.fonts} api={api} notice={notice} online={online}/>:view==='social'&&<Card>Reinicia Bambalinas para cargar Redes sociales.</Card>}</div>
 <div hidden={view!=='banners'}>{state?.tools.banners?<BannersStudio tool={state.tools.banners} api={api} notice={notice} online={online}/>:view==='banners'&&<Card>Reinicia Bambalinas para cargar Anuncios rotativos.</Card>}</div>
 <div hidden={view!=='commands'}>{state?.tools.commands&&<CommandsStudio tool={state.tools.commands} api={api} notice={notice} online={online} connected={online&&t?.connected} twitchConnected={online&&Boolean(state?.twitch?.connected)} platforms={platforms}/>}</div>
 <div hidden={view!=='spotify'}>{state?.tools.spotify?<SpotifyStudio tool={state.tools.spotify} api={api} notice={notice} online={online}/>:view==='spotify'&&<Card className="loading" role="status">{state?'Reinicia Bambalinas para cargar el módulo de música.':'Conectando con tu estudio…'}</Card>}</div>
 </main></OutputOriginProvider></ActivePlatformsProvider></StudioProfileContext.Provider></div><TikTokVerifyDialog state={state} online={online} api={api} notice={notice}/><ReleaseNotesDialog open={releaseNotes.open} entries={releaseNotes.entries} version={__APP_VERSION__} onClose={releaseNotes.close}/>{!releaseNotes.open && <UpdateDialog {...updateCheck}/>}<ToastRegion toasts={toasts} onDismiss={dismissToast}/><ModuleTour key={tourModule ?? 'none'} module={tourModule}/></div>;
}

function BrandIcon({ icon, size = 16 }) {
 return <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"><path d={icon.path}/></svg>;
}

function CompositionEditor({active,...props}) {
 const [visited,setVisited]=useState(active);
 useEffect(()=>{if(active)setVisited(true);},[active]);
 return visited||active?<LayoutStudio {...props}/>:null;
}

const sidebarCollapsedKey = 'live-studio.sidebar.collapsed.v1';

function readCollapsedGroups() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(sidebarCollapsedKey) || '{}');
    return new Set(Object.keys(saved).filter(id => saved[id] === true));
  } catch {
    return new Set();
  }
}

function writeCollapsedGroups(groups) {
  try {
    window.localStorage.setItem(sidebarCollapsedKey, JSON.stringify(Object.fromEntries([...groups].map(id => [id, true]))));
  } catch {
    // El sidebar sigue funcionando aunque el navegador no permita guardar preferencias.
  }
}

function SidebarNavigation({ groups, view, go }) {
  const [collapsed, setCollapsed] = useState(readCollapsedGroups);
  const previousView = useRef(view);

  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    const open = groups.flatMap(group => {
      const topLevel = group.items.some(item =>
        item.id === view || (item.id === 'layout' && view?.startsWith('layout:')));
      if (topLevel) return [group.id];
      const nested = group.items.find(item => item.items?.some(child => child.id === view));
      return nested ? [group.id, nested.id] : [];
    });
    if (!open.length) return;
    setCollapsed(current => {
      if (!open.some(id => current.has(id))) return current;
      const next = new Set(current);
      open.forEach(id => next.delete(id));
      writeCollapsedGroups(next);
      return next;
    });
  }, [view, groups]);

  function toggleGroup(id) {
    setCollapsed(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      writeCollapsedGroups(next);
      return next;
    });
  }

  const renderItem = ({ id, title, icon: Icon }) => {
    const active = view === id;
    const inLayout = id === 'layout' && view?.startsWith('layout:');
    return <button key={id} type="button" aria-current={active ? 'page' : inLayout ? 'location' : undefined}
      className={active || inLayout ? 'nav-item active' : 'nav-item'} onClick={() => go(id)}>
      <Icon size={19} aria-hidden="true"/>{title}{(active || inLayout) && <span className="nav-indicator"/>}
    </button>;
  };

  return <nav aria-label="Menú principal">
    {groups.map(group => <section className="nav-category" key={group.id} aria-labelledby={`nav-${group.id}`}>
      <h2 className="nav-label" id={`nav-${group.id}`}>
        <button type="button" className="nav-category-toggle" aria-expanded={!collapsed.has(group.id)}
          aria-controls={`nav-${group.id}-items`} onClick={() => toggleGroup(group.id)}>
          <span>{group.title}</span><ChevronDown size={13} aria-hidden="true"/>
        </button>
      </h2>
      <div className="nav-category-items" id={`nav-${group.id}-items`} hidden={collapsed.has(group.id)}>
        {group.items.map(item => {
          if (!item.items) return renderItem(item);
          const ItemIcon = item.icon;
          const childActive = item.items.some(({ id }) => id === view);
          return <section className="nav-subcategory" key={item.id} aria-labelledby={`nav-${item.id}`}>
            <h3 className="nav-subcategory-label" id={`nav-${item.id}`}>
              <button type="button" className={childActive ? 'nav-item nav-subitem-toggle nav-subitem-current' : 'nav-item nav-subitem-toggle'}
                aria-expanded={!collapsed.has(item.id)} aria-controls={`nav-${item.id}-items`}
                onClick={() => toggleGroup(item.id)}>
                {ItemIcon && <ItemIcon size={19} aria-hidden="true"/>}{item.title}
                <ChevronDown className="nav-subitem-chevron" size={14} aria-hidden="true"/>
              </button>
            </h3>
            <div className="nav-category-items nav-subcategory-items" id={`nav-${item.id}-items`} hidden={collapsed.has(item.id)}>
              {item.items.map(renderItem)}
            </div>
          </section>;
        })}
      </div>
    </section>)}
  </nav>;
}
