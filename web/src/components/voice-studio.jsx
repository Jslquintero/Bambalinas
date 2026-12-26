import { useEffect, useMemo, useState } from 'react';
import { AudioLines, Library, ListFilter, Mic, Pause, Play, Radio, RefreshCw, SkipForward, Square, TimerOff, Trash2, Volume2, Wrench } from 'lucide-react';
import { groupVoicesByGender, migratePocketVoice, migrateVoiceEngine, pocketVoices } from '../../../shared/pocket-voices.js';
import { defaultBlocked } from '../../../shared/blocked-words.js';
import { downloadFile } from '../lib/download-file';
import { DownloadButton } from './ui/download-button';
import { FilePicker } from './ui/file-picker';
import { Badge, Button, Card, Input, Select, Textarea } from './ui';
import { Field, ModuleIntro, RangeField, SettingsSection, SwitchList, Toggle } from './fields';
import { EditorTabs } from './editor-tabs';
import { ModuleHeader, ModulePlatformCompatibility } from './module-header';
import { ModuleTourButton } from './module-tour';
import { useProfileChangeGuard } from '../hooks/use-studio-profile';
import { useSettingsAutosave } from '../hooks/use-settings-autosave';
import './editor-workspace.css';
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
 const numberField=(key,label,hint,min,max)=><Field label={label} hint={hint}>{id=><Input id={id} type="number" min={min} max={max} step={1} required value={settings[key]} onChange={event=>update(key,event.target.value===''?'':Number(event.target.value))}/>}</Field>;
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
 const tabs=[
  { id:'voice', label:'Voz y audio', icon:Mic, content:<div className="voice-tab-panel">
   <h2>Tu identidad sonora</h2>
   <SettingsSection title="Motor y voz">
    <div className="voice-fields">
     <Field label="Motor de voz" hint="Windows usa las voces instaladas en el equipo.">{id=><Select id={id} value={settings.Engine} onChange={event=>update('Engine',event.target.value)}>
      <option value="Windows">Windows · voces instaladas</option>
      {(r.pocketInstalled||pocketActive)&&<option value="PocketTTS">Pocket TTS · español</option>}
     </Select>}</Field>
     {pocketActive?pocketVoiceReady&&<Field label="Voz de Pocket TTS">{id=><VoiceSelect id={id} value={settings.PocketVoice} groups={pocketVoiceGroups} onChange={e=>update('PocketVoice',e.target.value)}/>}</Field>:<Field label="Voz de Windows">{id=><VoiceSelect id={id} value={settings.Voice} groups={windowsVoiceGroups} placeholder="Voz predeterminada de Windows" onChange={e=>update('Voice',e.target.value)}/>}</Field>}
    </div>
    {pocketActive?<p className="help voice-fields-help">{r.pocketBundled?'Lola está disponible sin conexión. Las demás voces se descargan al usarlas.':r.pocketInstalled?'Modelo en español · velocidad fija.':'Pulsa Reparar voces para instalar el motor de voz.'}</p>:<div className="actions voice-field-actions"><Button variant="ghost" size="sm" onClick={()=>api('tts/windows-voices')}>Administrar voces de Windows ↗</Button></div>}
   </SettingsSection>
   <SettingsSection title="Sonido">
    <div className="voice-fields">
     {!pocketActive&&<RangeField label="Velocidad" hint="0,5 = más lento; 2 = más rápido." min={0.5} max={2} step={0.1} value={Number(settings.Speed ?? 1)} display={value=>Number(value).toFixed(1)+'×'} onChange={value=>update('Speed',value)}/>}
     <RangeField label="Volumen" hint="0 = silencio; 100 = volumen máximo." min={0} max={100} value={Number(settings.Volume ?? 80)} onChange={value=>update('Volume',value)}/>
    </div>
   </SettingsSection>
   <SettingsSection title="Salida de audio" data-guide="tts-audio-output">
    <p className="help">Elige cualquier dispositivo de salida para la voz del TTS. Si TikTok LIVE Studio captura la voz con una captura de audio, selecciona aquí ese mismo dispositivo.</p>
    <div className="voice-fields">
     <Field label="Dispositivo de salida" hint={audioDeviceEmpty?'Usando la salida predeterminada de Windows.':'Saliendo por: '+audioDeviceName}>{id=><Select id={id} value={settings.AudioDevice||''} onChange={event=>update('AudioDevice',event.target.value)}>
      {audioDevices.map(device=><option key={device.id??device.path??device.name} value={device.id??device.path}>{device.name}</option>)}
     </Select>}</Field>
    </div>
   </SettingsSection>
  </div> },
  { id:'rules', label:'Lectura y filtros', icon:ListFilter, content:<div className="voice-tab-panel">
   <h2>Qué comentarios se leen</h2>
   <SwitchList>
    <Toggle name="ReadAll" label="Leer todos los comentarios" description="Desactívalo para leer solo los mensajes que empiezan por el comando de activación." settings={settings} update={update}/>
    <Toggle name="ReadByPoints" label="Leer por puntos" description="Cobra puntos cuando el viewer usa el comando de activación. Leer todos los comentarios no cuesta." settings={settings} update={update}/>
   </SwitchList>
   <SettingsSection title="Comando y límites">
    <div className="voice-fields">
     <Field label="Comando de activación" hint="Los mensajes que empiezan por este comando se leen aunque no se lean todos.">{id=><Input id={id} value={settings.Command??''} maxLength={30} placeholder="!tts" onChange={event=>update('Command',event.target.value)}/>}</Field>
     {settings.ReadByPoints&&numberField('PointsCost','Puntos por mensaje','Solo se cobra cuando el viewer usa el comando de activación.',1,1000000)}
     {numberField('Cooldown','Espera por usuario','Segundos entre mensajes del mismo usuario.',0,3600)}
     <RangeField label="Máximo de caracteres" hint="Los mensajes más largos no se leen." min={1} max={500} value={Number(settings.MaxLength ?? 200)} onChange={value=>update('MaxLength',value)}/>
     <RangeField label="Límite de mensajes en cola" hint="Si la cola está llena, los comentarios nuevos no se leen." min={1} max={200} value={Number(settings.MaxQueue ?? 50)} onChange={value=>update('MaxQueue',value)}/>
    </div>
   </SettingsSection>
   <SettingsSection title="Filtros">
    <SwitchList>
     <Toggle name="BlockLinks" label="Bloquear enlaces" description="Ignora los mensajes que incluyen direcciones web." settings={settings} update={update}/>
    </SwitchList>
    <Field label="Palabras bloqueadas" hint="Una por línea. Coincidencia de palabra completa. Se comparten con Chat flotante y Comandos de chat; se guardan automáticamente.">{id=><Textarea id={id} rows={4} value={(settings.Blocked||[]).join('\n')} onChange={event=>update('Blocked',event.target.value.split('\n'))}/>}</Field>
    <div className="actions voice-inline-actions"><Button variant="outline" size="sm" onClick={()=>update('Blocked',[...new Set([...(settings.Blocked||[]),...defaultBlocked])])}>Añadir lista recomendada</Button></div>
    <Field label="Usuarios bloqueados" hint="Uno por línea. Escribe el usuario sin @.">{id=><Textarea id={id} rows={3} placeholder="Usuario sin @" value={(settings.BlockedUsers||[]).join('\n')} onChange={event=>update('BlockedUsers',event.target.value.split('\n'))}/>}</Field>
   </SettingsSection>
   <SettingsSection title="Tiempo fuera">
    <SwitchList>
     <Toggle name="TimeoutOnBlocked" label="Tiempo fuera por palabra bloqueada" description="Silencia al usuario unos minutos si intenta decir una palabra de la lista." settings={settings} update={update}/>
    </SwitchList>
    {settings.TimeoutOnBlocked&&<div className="voice-fields">{numberField('TimeoutMinutes','Duración del tiempo fuera','Minutos que el usuario queda silenciado.',1,1440)}</div>}
   </SettingsSection>
  </div> },
  ...(settings.TimeoutOnBlocked?[{ id:'timeouts', label:'Tiempo fuera', icon:TimerOff, content:<div className="voice-tab-panel">
   <h2>Tiempo fuera</h2>
   <p className="help">Consulta quién está silenciado ahora mismo y quita el tiempo fuera si hace falta.</p>
   <SettingsSection title="Usuarios en tiempo fuera">
    {(t.timeoutUsers||[]).length>0?<TimeoutTable users={t.timeoutUsers} online={online} api={api}/>:<p className="help">No hay usuarios en tiempo fuera.</p>}
   </SettingsSection>
  </div> }]:[]),
  { id:'library', label:'Biblioteca', icon:Library, content:<div className="voice-tab-panel">
   <h2>Copia de configuración</h2>
   <p className="help">Exporta o importa los ajustes de voz para guardarlos o pasarlos a otro equipo.</p>
   <SettingsSection title="Archivo de ajustes">
    <div className="actions voice-inline-actions">
     <DownloadButton onClick={async()=>{try{const result=await downloadFile('bambalinas-tts.json',JSON.stringify(state.settings,null,2),'application/json');if(result.saved)notice('Ajustes de voz exportados.');}catch(error){notice(error?.message||'No se pudieron guardar los ajustes.',{type:'error'});}}}>Exportar ajustes</DownloadButton>
     <FilePicker label="Importar ajustes" accept=".json,application/json" onFile={importSettings}/>
    </div>
   </SettingsSection>
  </div> },
 ];
 return <div className="voice-editor editor-workspace">
  <ModuleHeader module="tts" guide="tts-heading" title="Texto a voz" subtitle="Una voz que suena como tu comunidad." compatibility={false}
   actions={<>
    <Badge className={dirty?'warn':'success'}>{saving?'Guardando…':dirty?'Cambios pendientes':'Guardado'}</Badge>
    <ModulePlatformCompatibility module="tts"/>
    <ModuleTourButton module="tts"/>
    {!r.pocketBundled&&<Button variant="outline" size="sm" title="Instala el motor local y descarga el modelo en español" disabled={!r.pocketSetupAvailable||task?.running||t.speaking} onClick={repair}><Wrench size={15}/>Reparar voces</Button>}
    {repairPending&&<Button variant="outline" size="sm" disabled={task?.running} onClick={()=>api('tts/refresh')}><RefreshCw size={15}/>Detectar voces y audio</Button>}
   </>}/>
  {!r.pocketBundled&&!r.pocketSetupAvailable&&<p role="alert" className="notice notice-warning">Reinicia Bambalinas para cargar la versión actual del servidor.</p>}
  {repairPending&&<Card className="task" role="status"><strong>{repairTask.name}</strong><p>{repairTask.message}</p><progress max="100" value={repairTask.progress||0}/></Card>}
  <div className="voice-grid editor-workspace-grid">
   <Card className="voice-settings editor-workspace-settings" data-guide="tts-settings">
    <form onSubmit={e=>{e.preventDefault();void save();}}>
     <ModuleIntro title="Texto a voz" description="Elige qué comentarios se leen y cómo suena la voz en tu directo." data-guide="tts-activation">
      <Toggle name="Enabled" label="Lectura de comentarios" settings={settings} update={update}/>
     </ModuleIntro>
     <EditorTabs value={tab} onChange={setTab} label="Ajustes de Texto a voz" tabs={tabs}/>
     {error&&<div className="voice-save-error" role="alert"><p>{error}</p><Button variant="outline" size="sm" disabled={!online||saving} onClick={()=>void save()}>Reintentar guardado</Button></div>}
    </form>
   </Card>
   <div className="voice-monitor editor-workspace-monitor">
    <Card className="voice-preview-card" data-guide="tts-preview">
     <div className="section-heading voice-preview-head">
      <div><h2>Escucha tu voz</h2><p className="help">Encuentra el sonido de tu directo.</p></div>
      <Badge>PRUEBA LOCAL</Badge>
     </div>
     <Field label="Texto de prueba">{id=><Textarea id={id} rows={3} value={preview} onChange={e=>setPreview(e.target.value)}/>}</Field>
     <Button className="full-width" disabled={!preview.trim()} onClick={()=>api('tts/preview',{text:preview,settings})}><Volume2 size={16}/>Probar estos ajustes</Button>
     <p className="help">Prueba sin guardar ni aplicar filtros. Reanuda la cola si está pausada.</p>
     <details>
      <summary>Simular comentario del chat</summary>
      <div className="voice-simulate">
       <Field label="Comentario">{id=><Textarea id={id} value={comment} onChange={e=>setComment(e.target.value)} placeholder="!tts Hola"/>}</Field>
       <div className="actions voice-inline-actions"><Button variant="outline" disabled={!comment.trim()} onClick={()=>api('test',{text:comment})}>Enviar comentario</Button></div>
       <p className="help">Usa los ajustes guardados y sus filtros.</p>
       {settings.TimeoutOnBlocked&&<>
        <div className="actions voice-inline-actions"><Button variant="outline" size="sm" disabled={!timeoutExample} title={!timeoutExample?'Añade una palabra bloqueada para probar el tiempo fuera.':undefined} onClick={()=>api('test',{text:timeoutExample})}>Probar ejemplo de tiempo fuera</Button></div>
        {timeoutExample&&<p className="help">El ejemplo envía «{timeoutExample}» como comentario simulado.</p>}
       </>}
      </div>
     </details>
     <div className="voice-preview-meta">
      <span><Radio size={13}/>{t.connected?'TikTok conectado':'Sin conectar'}</span>
      <span><Volume2 size={13}/>Salida: {audioDeviceName}</span>
      <span>{settings.Enabled?'Lectura activada':'Lectura desactivada'}</span>
     </div>
    </Card>
    <Card data-guide="tts-queue">
     <div className="section-heading">
      <div><h2>Cola de voz</h2><p className="help">{t.queued} en cola · {t.paused?'Pausado':t.speaking?'Reproduciendo':'Listo para leer'}</p></div>
      <Badge>{t.metrics?.completed||0} LEÍDOS</Badge>
     </div>
     <div className="actions queue-actions">
      <Button variant="outline" size="sm" onClick={()=>api('pause')}>{t.paused?<Play size={14}/>:<Pause size={14}/>} {t.paused?'Reanudar':'Pausar'}</Button>
      <Button variant="outline" size="sm" onClick={()=>api('skip')}><SkipForward size={14}/>Saltar</Button>
      <Button variant="destructive" size="sm" onClick={()=>api('stop')}><Square size={13}/>Detener</Button>
     </div>
     <div className="current-message"><AudioLines size={20}/><p>{t.current?`${t.current.user}: ${t.current.text}`:'Sin mensaje en reproducción'}</p></div>
     <div className="queue-list">{(t.items||[]).map(item=><div key={item.id}>
      <p><strong>{item.user}</strong><br/>{item.text}</p>
      <Button variant="ghost" size="icon" aria-label={'Quitar mensaje de '+item.user} onClick={()=>api('tts/remove',{id:item.id})}><Trash2 size={14}/></Button>
     </div>)}</div>
     <div className="actions voice-inline-actions"><Button variant="ghost" size="sm" onClick={()=>api('tts/clear')}><Trash2 size={14}/>Vaciar pendientes</Button></div>
     {(t.lastError||r.error)&&<p className="error" role="alert">{t.lastError||r.error}</p>}
    </Card>
   </div>
  </div>
 </div>;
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
