import { useEffect, useMemo, useState } from 'react';
import { AudioLines, Library, ListFilter, Mic, Pause, Play, RefreshCw, SkipForward, Square, TimerOff, Trash2, Volume2, Wrench } from 'lucide-react';
import { groupVoicesByGender, migratePocketVoice, migrateVoiceEngine, pocketVoices } from '../../../shared/pocket-voices.js';
import { defaultBlocked } from '../../../shared/blocked-words.js';
import { downloadFile } from '../lib/download-file';
import { DownloadButton } from './ui/download-button';
import { FilePicker } from './ui/file-picker';
import { Badge, Button, Card, Select, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from './ui';
import { Field, Setting, Toggle } from './fields';
import { ModuleHeader } from './module-header';
import { ModuleTourButton } from './module-tour';
import { useProfileChangeGuard } from '../hooks/use-studio-profile';
import { useSettingsAutosave } from '../hooks/use-settings-autosave';
import './editor-tabs.css';
import './voice-studio.css';

export function VoiceStudio({ state, api, notice, online = true }) {
 const remote=useMemo(()=>({...state.settings,Engine:migrateVoiceEngine(state.settings.Engine)}),[state.settings]);
 const {settings,update,replace,dirty,saving,error,save}=useSettingsAutosave(remote,api,online,{preserve:['Username','Platforms','TwitchChannel']});
 const [tab,setTab]=useState('voice'),[preview,setPreview]=useState('Hola, bienvenidos al directo.'),[comment,setComment]=useState('');
 useProfileChangeGuard(dirty || saving);
 useEffect(()=>{if(tab==='timeouts'&&!settings.TimeoutOnBlocked)setTab('rules');},[tab,settings.TimeoutOnBlocked]);
 const t=state.tts,r=t.resources||{},task=r.task;
 const repairTask=task?.name==='Reparar voces'?task:null;
 const repairPending=!!repairTask&&(repairTask.running||repairTask.progress!==100);
 const pocketVoiceReady=typeof state.settings.PocketVoice==='string';
 const pocketActive=settings.Engine==='PocketTTS';
 const repair=()=>{void api('tts/install-pocket');};
 const exampleWord=(state.settings.Blocked||[]).map(word=>String(word).trim()).find(Boolean)||'';
 const exampleCommand=String(state.settings.Command||'').trim();
 const timeoutExample=exampleWord?(exampleCommand?`${exampleCommand} ${exampleWord}`:exampleWord):'';
 const field=(name,label,props={})=><Setting name={name} label={label} settings={settings} update={update} {...props}/>;
 const toggle=(name,label,description)=><Toggle name={name} label={label} description={description} settings={settings} update={update}/>;
 const options=(items,value,placeholder)=>[{id:'',name:placeholder},...(items||[]),...((value&&!(items||[]).some(i=>(i.id??i.path)===value))?[{id:value,name:'Actual · '+value}]:[])];
 const audioDevices=options(r.devices,settings.AudioDevice,'Dispositivo predeterminado de Windows');
 const selectedAudioDevice=audioDevices.find(device=>(device.id??device.path)===(settings.AudioDevice||''));
 const audioDeviceName=selectedAudioDevice?.name||'Dispositivo predeterminado de Windows';
 const audioDeviceEmpty=!settings.AudioDevice;
 const pocketVoiceGroups=groupVoicesByGender(pocketVoices);
 const windowsVoiceGroups=groupVoicesByGender(r.voices);
 const importSettings=async file=>{
  try {
   if(file.size>20000) throw new Error('La configuración supera 20 KB');
   const data=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
   if(!data||typeof data!=='object'||Array.isArray(data)) throw new Error('El archivo debe contener una configuración válida.');
   const next={...state.settings,...Object.fromEntries(Object.keys(state.settings).filter(key=>Object.hasOwn(data,key)).map(key=>[key,data[key]]))};
   next.Engine=migrateVoiceEngine(next.Engine);
   next.PocketVoice=migratePocketVoice(next.PocketVoice);
   replace(next);
   if(await save())notice('Configuración importada y guardada.');
  } catch(error){notice(error.message,{type:'error'});}
 };
 return <>
 <ModuleHeader module="tts" guide="tts-heading" title="Texto a voz" subtitle="Una voz que suena como tu comunidad."
  actions={<><ModuleTourButton module="tts"/>{!r.pocketBundled&&<Button variant="outline" size="sm" title="Instala el motor local y descarga el modelo en español" disabled={!r.pocketSetupAvailable||task?.running||t.speaking} onClick={repair}><Wrench size={15}/>Reparar voces</Button>}{repairPending&&<Button variant="outline" size="sm" disabled={task?.running} onClick={()=>api('tts/refresh')}><RefreshCw size={15}/>Detectar voces y audio</Button>}</>}/>
 {!r.pocketBundled&&!r.pocketSetupAvailable&&<p role="alert" className="notice notice-warning">Reinicia Bambalinas para cargar la versión actual del servidor.</p>}
 {repairPending&&<Card className="task" role="status"><strong>{repairTask.name}</strong><p>{repairTask.message}</p><progress max="100" value={repairTask.progress||0}/></Card>}
 <div className="voice-grid"><Card className="settings-card" data-guide="tts-settings"><form onSubmit={e=>{e.preventDefault();void save();}}>
 <Tabs value={tab} onValueChange={setTab} className="editor-tabs"><TabsList className="tabs-list editor-tabs-list"><TabsTrigger value="voice"><Mic size={15} aria-hidden="true"/><span>Voz y audio</span></TabsTrigger><TabsTrigger value="rules"><ListFilter size={15} aria-hidden="true"/><span>Lectura y filtros</span></TabsTrigger>{settings.TimeoutOnBlocked&&<TabsTrigger value="timeouts"><TimerOff size={15} aria-hidden="true"/><span>Tiempo fuera</span></TabsTrigger>}<TabsTrigger value="library"><Library size={15} aria-hidden="true"/><span>Biblioteca</span></TabsTrigger></TabsList>
 <TabsContent value="voice">
  <div className="panel-heading"><span className="module-icon mint"><AudioLines/></span><div><h3>Tu identidad sonora</h3><p className="muted">Elige cómo quieres sonar en el directo.</p></div></div>
  {toggle('Enabled','Lectura de comentarios','Activa la voz de tu comunidad.')}
  <div className="voice-fields">
   {field('Engine','Motor de voz',{options:[{id:'Windows',name:'Windows · voces instaladas'},...(r.pocketInstalled||pocketActive?[{id:'PocketTTS',name:'Pocket TTS · español'}]:[])]})}
   {pocketActive?pocketVoiceReady&&<Field label="Voz de Pocket TTS">{id=><VoiceSelect id={id} value={settings.PocketVoice} groups={pocketVoiceGroups} onChange={e=>update('PocketVoice',e.target.value)}/>}</Field>:<Field label="Voz de Windows">{id=><VoiceSelect id={id} value={settings.Voice} groups={windowsVoiceGroups} placeholder="Voz predeterminada de Windows" onChange={e=>update('Voice',e.target.value)}/>}</Field>}
  </div>
  {pocketActive?<p className="help voice-fields-help">{r.pocketBundled?'Lola está disponible sin conexión. Las demás voces se descargan al usarlas.':r.pocketInstalled?'Modelo en español · velocidad fija.':'Pulsa Reparar voces para instalar el motor de voz.'}</p>:<div className="actions voice-field-actions"><Button variant="ghost" size="sm" onClick={()=>api('tts/windows-voices')}>Administrar voces de Windows ↗</Button></div>}
  <div className="voice-fields">
   {!pocketActive&&field('Speed','Velocidad',{type:'number',min:.5,max:2,step:.1,required:true})}
   {field('Volume','Volumen · 0 a 100',{type:'number',min:0,max:100,required:true})}
  </div>
  <section className="voice-output" data-guide="tts-audio-output" aria-labelledby="tts-audio-output-title">
   <div className="voice-output-head">
    <span className="voice-output-icon" aria-hidden="true"><Volume2 size={18}/></span>
    <div>
     <h4 id="tts-audio-output-title">Salida de audio</h4>
     <p className="muted">Elige cualquier dispositivo de salida para la voz del TTS. Si TikTok LIVE Studio captura la voz con una captura de audio, selecciona aquí ese mismo dispositivo.</p>
    </div>
   </div>
   <div className="voice-output-controls">
    {field('AudioDevice','Dispositivo de salida',{options:audioDevices})}
    <Button variant="outline" size="sm" disabled={!preview.trim()} onClick={()=>api('tts/preview',{text:preview,settings})}><Volume2 size={14}/>Probar por esta salida</Button>
   </div>
   <p className="voice-output-ok">{audioDeviceEmpty?'Usando la salida predeterminada de Windows':'Saliendo por: '+audioDeviceName}</p>
  </section>
 </TabsContent>
 <TabsContent value="rules"><h3>Qué comentarios leer</h3>
  {toggle('ReadAll','Leer todos los comentarios','Desactívalo para leer solo mensajes con comando.')}
  {toggle('ReadByPoints','Leer por puntos','Cobra puntos cuando el viewer usa el comando de activación. Leer todos los comentarios no cuesta.')}
  <div className="voice-fields">
   {settings.ReadByPoints&&field('PointsCost','Puntos por mensaje',{type:'number',min:1,max:1000000,required:true})}
   {field('Command','Comando de activación',{maxLength:30,placeholder:'!tts'})}
   {field('Cooldown','Espera por usuario · segundos',{type:'number',min:0,max:3600,required:true})}
   {field('MaxLength','Máximo de caracteres',{type:'number',min:1,max:500,required:true})}
   {field('MaxQueue','Límite de mensajes en cola',{type:'number',min:1,max:200,required:true})}
  </div>
  {toggle('BlockLinks','Bloquear enlaces')}
  {field('Blocked','Palabras o frases bloqueadas · una por línea (coincidencia de palabra completa)',{multiline:true})}
  <div className="actions"><Button variant="outline" size="sm" onClick={()=>update('Blocked',[...new Set([...(settings.Blocked||[]),...defaultBlocked])])}>Añadir lista recomendada</Button></div>
  {toggle('TimeoutOnBlocked','Tiempo fuera por palabra bloqueada','Silencia al usuario unos minutos si intenta decir una palabra de la lista.')}
  {settings.TimeoutOnBlocked&&<div className="voice-fields voice-fields-single">{field('TimeoutMinutes','Duración del tiempo fuera · minutos',{type:'number',min:1,max:1440,required:true})}</div>}
  {field('BlockedUsers','Usuarios bloqueados · uno por línea',{multiline:true,placeholder:'Usuario sin @'})}
 </TabsContent>
 {settings.TimeoutOnBlocked&&<TabsContent value="timeouts">
  <h3>Tiempo fuera</h3>
  <div className="timeout-section"><div className="timeout-heading"><h4>Usuarios en tiempo fuera</h4><Button variant="outline" size="sm" disabled={!timeoutExample} title={!timeoutExample?'Añade una palabra bloqueada para probar el tiempo fuera.':undefined} onClick={()=>api('test',{text:timeoutExample})}>Probar ejemplo de tiempo fuera</Button></div>{timeoutExample&&<p className="help">El ejemplo envía «{timeoutExample}» como comentario simulado.</p>}{(t.timeoutUsers||[]).length>0?<TimeoutTable users={t.timeoutUsers} online={online} api={api}/>:<p className="help">No hay usuarios en tiempo fuera.</p>}</div>
 </TabsContent>}
 <TabsContent value="library">
  <h3>Copia de configuración</h3>
  <div className="actions"><DownloadButton onClick={async()=>{try{const result=await downloadFile('bambalinas-tts.json',JSON.stringify(state.settings,null,2),'application/json');if(result.saved)notice('Ajustes de voz guardados.');}catch(error){notice(error?.message||'No se pudieron guardar los ajustes.',{type:'error'});}}}>Exportar ajustes</DownloadButton><FilePicker label="Importar ajustes" accept=".json,application/json" onFile={importSettings}/></div>
 </TabsContent></Tabs>
 <div className="save-bar"><span role="status" className={error||dirty?'unsaved':'help'}>{error||(saving?'Guardando…':!online?'Sin conexión: cambios pendientes':dirty?'Guardando cambios…':'Configuración guardada')}</span>{error&&<Button variant="outline" size="sm" disabled={!online||saving} onClick={()=>void save()}>Reintentar guardado</Button>}</div>
 </form></Card>
 <div className="voice-monitor"><Card data-guide="tts-preview"><Badge>PRUEBA LOCAL</Badge><h3>Escucha tu voz</h3><p className="muted">Encuentra el sonido de tu directo.</p><Field label="Texto de prueba">{id=><Textarea id={id} rows={3} value={preview} onChange={e=>setPreview(e.target.value)}/>}</Field><p className="help voice-monitor-output">Salida actual: <strong>{audioDeviceName}</strong></p><Button className="full-width" disabled={!preview.trim()} onClick={()=>api('tts/preview',{text:preview,settings})}><Volume2 size={16}/>Probar estos ajustes</Button><p className="help">Prueba sin guardar ni aplicar filtros. Reanuda la cola si está pausada.</p><details><summary>Simular comentario del chat</summary><Field label="Comentario">{id=><Textarea id={id} value={comment} onChange={e=>setComment(e.target.value)} placeholder="!tts Hola"/>}</Field><Button variant="outline" disabled={!comment.trim()} onClick={()=>api('test',{text:comment})}>Enviar comentario</Button><p className="help">Usa los ajustes guardados y sus filtros.</p></details></Card><Card data-guide="tts-queue"><div className="section-heading"><h3>Cola de voz</h3><Badge>{t.metrics?.completed||0} LEÍDOS</Badge></div><p className="muted">{t.queued} en cola · {t.paused?'Pausado':t.speaking?'Reproduciendo':'Listo para leer'}</p><div className="actions queue-actions"><Button variant="outline" size="sm" onClick={()=>api('pause')}>{t.paused?<Play size={14}/>:<Pause size={14}/>} {t.paused?'Reanudar':'Pausar'}</Button><Button variant="outline" size="sm" onClick={()=>api('skip')}><SkipForward size={14}/>Saltar</Button><Button variant="destructive" size="sm" onClick={()=>api('stop')}><Square size={13}/>Detener</Button></div><div className="current-message"><AudioLines size={20}/><p>{t.current?`${t.current.user}: ${t.current.text}`:'Sin mensaje en reproducción'}</p></div><div className="queue-list">{(t.items||[]).map(item=><div key={item.id}><p><strong>{item.user}</strong><br/>{item.text}</p><Button variant="ghost" size="icon" aria-label={'Quitar mensaje de '+item.user} onClick={()=>api('tts/remove',{id:item.id})}><XIcon/></Button></div>)}</div><Button variant="ghost" size="sm" onClick={()=>api('tts/clear')}><Trash2 size={14}/>Vaciar pendientes</Button>{(t.lastError||r.error)&&<p className="error" role="alert">{t.lastError||r.error}</p>}</Card></div></div></>;
}
function VoiceSelect({ id, value, onChange, groups, placeholder }) {
 const known=groups.some(group=>group.voices.some(voice=>voice.id===value));
 return <Select id={id} value={value} onChange={onChange}>
  {placeholder!==undefined&&<option value="">{placeholder}</option>}
  {groups.map(group=>group.voices.length>0&&<optgroup key={group.id} label={group.label}>{group.voices.map(voice=><option key={voice.id} value={voice.id}>{voice.name}</option>)}</optgroup>)}
  {value&&!known&&<option value={value}>Voz no disponible</option>}
 </Select>;
}
function TimeoutTable({ users, online, api }) {
 const [now,setNow]=useState(()=>Date.now());
 const rows=useMemo(()=>{
  const at=Date.now();
  return (users||[]).map(item=>({...item,deadline:at+item.remainingSeconds*1000}));
 },[users]);
 const active=rows.map(item=>({...item,secondsLeft:Math.max(0,Math.min(item.remainingSeconds,Math.ceil((item.deadline-now)/1000)))})).filter(item=>item.secondsLeft>0);
 useEffect(()=>{
  if(!active.length) return;
  setNow(Date.now());
  const timer=setInterval(()=>setNow(Date.now()),1000);
  return ()=>clearInterval(timer);
 },[rows,active.length]);
 if(!active.length) return null;
 return <div className="timeout-table-wrap"><table className="timeout-table">
  <thead><tr><th>Usuario</th><th>Tiempo restante</th><th>Acción</th></tr></thead>
  <tbody>{active.map(item=><tr key={item.user}>
   <td>{item.user}</td>
   <td>{formatRemaining(item.secondsLeft)}</td>
   <td><Button variant="outline" size="sm" disabled={!online} aria-label={`Quitar tiempo fuera a ${item.user}`} onClick={()=>api('tts/timeout-remove',{user:item.user})}>Quitar</Button></td>
  </tr>)}</tbody>
 </table></div>;
}
function formatRemaining(seconds){const total=Math.max(0,Math.ceil(seconds)),h=Math.floor(total/3600),m=Math.floor((total%3600)/60),s=total%60;return h>0?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`;}
function XIcon(){return <Trash2 size={14}/>;}

