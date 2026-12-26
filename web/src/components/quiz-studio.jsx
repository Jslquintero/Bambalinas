import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Brain,
  Check,
  Copy,
  Download,
  FileJson,
  ImagePlus,
  ListChecks,
  Medal,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  SkipForward,
  Square,
  Timer,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {
  buildQuestionTemplate,
  defaultQuiz,
  isQuizLetter,
  parseQuestionPack,
  questionPackData,
  quizImage,
  quizPositions,
  quizOutputPath,
  quizTemplateFormats,
  safeAvatar,
  validateQuestions,
  validateQuiz,
} from '../../../modules/quiz/config';
import { downloadFile } from '../lib/download-file';
import { useStudio } from '../hooks/use-studio';
import { useOutputOrigin } from '../hooks/use-output-origin';
import { useNotificationSettings } from '../hooks/use-notification-settings';
import { boardStyle } from '../lib/widget-css';
import { AutoFitPreview } from './auto-fit-preview';
import { EditorTabs } from './editor-tabs';
import { EditorViewSwitch } from './editor-view-switch';
import { Field, ModuleIntro, OverlayColors, RangeField, SettingsSection, SwitchList, Toggle, ToggleRow } from './fields';
import { ModuleHeader, ModulePlatformCompatibility } from './module-header';
import { ModuleTourButton } from './module-tour';
import { OutputLinks } from './output-controls';
import { TextEffectSettings } from './text-effects';
import { Badge, Button, Card, Dialog, Input, Select, Textarea } from './ui';
import { MediaFileField, FilePicker } from './ui/file-picker';
import './quiz.css';
import './editor-workspace.css';
import './quiz-studio.css';

const storage = { key: 'live-studio.quiz.pending.v1', validate: validateQuiz, migrate: validateQuiz, action: 'quiz/save' };
const phaseLabels = { idle: 'Listo', question: 'Pregunta activa', reveal: 'Mostrando respuesta', summary: 'Podio en pantalla' };
const maxQuestions = 60;
const maxImageBytes = 10 * 1024 * 1024;

let questionSequence = 0;

function makeId() {
  questionSequence += 1;
  return 'pregunta-' + Date.now().toString(36) + '-' + questionSequence.toString(36) + '-' + Math.random().toString(36).slice(2, 6);
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer ' + file.name));
    reader.readAsDataURL(file);
  });
}

function localQuestionView(question, maxErrors) {
  if (!question) return null;
  return {
    ...question,
    image: quizImage(question.image),
    board: question.mode === 'hangman'
      ? Array.from(question.word || '').map(char => {
        if (/\s/.test(char)) return { char: ' ', space: true };
        if (!isQuizLetter(char)) return { char, literal: true };
        return { char: '', letter: true, hidden: true };
      })
      : null,
    wrong: 0,
    maxErrors,
    wrongLetters: [],
    revealedLetters: [],
  };
}

function useTick(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

function useDialogDismiss(open, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const key = event => { if (event.key === 'Escape') close.current(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);
}

function useCountdown(startedAt, endsAt, active) {
  const now = useTick(active);
  const total = Math.max(1, Number(endsAt) - Number(startedAt));
  const remaining = Math.max(0, Number(endsAt) - now);
  return {
    seconds: Math.ceil(remaining / 1000),
    progress: Math.max(0, Math.min(1, remaining / total)),
  };
}

function QuizAvatar({ person, className = '' }) {
  const [failed, setFailed] = useState('');
  const src = safeAvatar(person?.avatar);
  const initial = Array.from(String(person?.name || '?'))[0]?.toUpperCase() || '?';
  return <span className={('quiz-avatar ' + className).trim()}>
    {src && failed !== src
      ? <img src={src} alt={'Foto de ' + (person?.name || 'espectador')} referrerPolicy="no-referrer" onError={() => setFailed(src)}/>
      : <span aria-hidden="true">{initial}</span>}
  </span>;
}

function QuizOptions({ question, reveal = false }) {
  return <ol className="quiz-options" aria-label="Opciones de la pregunta">
    {question.options.map((option, index) => {
      const correct = reveal && index === question.correctIndex;
      return <li key={index} className={correct ? 'is-correct' : ''}>
        <span className="quiz-option-letter">{String.fromCharCode(65 + index)}</span>
        <span className="quiz-option-text">{option}</span>
        {correct && <Check size={18} aria-label="Respuesta correcta"/>}
      </li>;
    })}
  </ol>;
}

function QuizHangman({ question }) {
  return <div className="quiz-hangman">
    <div className="quiz-word" aria-label="Palabra del ahorcado">
      {question.board?.map((cell, index) => cell.space
        ? <span key={index} className="quiz-word-space" aria-hidden="true"/>
        : <span key={index} className={'quiz-letter ' + (cell.hidden ? 'is-hidden' : cell.literal ? 'is-literal' : 'is-revealed')}>
          {cell.hidden ? '' : cell.char}
        </span>)}
    </div>
    <div className="quiz-attempts">
      <span>{question.maxErrors > 0 ? question.wrong + ' / ' + question.maxErrors + ' fallos' : 'Sin límite de fallos'}</span>
      {question.wrongLetters?.length > 0 && <span className="quiz-wrong-letters">Falladas: {question.wrongLetters.join(' · ')}</span>}
    </div>
  </div>;
}

function QuizMedia({ question, success = false }) {
  const [failed, setFailed] = useState('');
  const src = question?.image || '';
  if (src && failed !== src) {
    return <div className="quiz-media">
      <img src={src} alt="Imagen de la pregunta" referrerPolicy="no-referrer" onError={() => setFailed(src)}/>
    </div>;
  }
  return <div className="quiz-media">
    <span className={'quiz-media-icon' + (success ? ' is-success' : '')} aria-hidden="true">{success ? <Check/> : <Brain/>}</span>
  </div>;
}

function QuizQuestion({ config, question, countdown, step, preview = false }) {
  const points = Number(config.pointsPerCorrect) || 0;
  return <div className="quiz-card">
    <QuizMedia question={question}/>
    <div className="quiz-content">
      <div className="quiz-meta">
        <span className="quiz-step">{preview ? 'Vista previa' : step}</span>
        <span className="quiz-timer"><Timer size={16} aria-hidden="true"/>{countdown.seconds} s</span>
        {points > 0 && <span className="quiz-points">+{points} pts</span>}
      </div>
      <p className="quiz-prompt">{question.prompt}</p>
      {question.mode === 'hangman'
        ? <QuizHangman question={question}/>
        : question.answerMode === 'options'
          ? <><QuizOptions question={question}/><p className="quiz-hint">Escribe A, B, C o D en el chat</p></>
          : <p className="quiz-hint">Escribe tu respuesta en el chat</p>}
      <div className="quiz-progress" aria-hidden="true"><span style={{ width: (countdown.progress * 100).toFixed(2) + '%' }}/></div>
    </div>
  </div>;
}

function QuizReveal({ config, tool }) {
  const question = tool.question;
  const solved = tool.solvedBy?.[0];
  const result = tool.questionResult;
  const label = result === 'correct' ? '¡Respuesta correcta!' : result === 'failed' ? 'Se agotaron los intentos' : result === 'skipped' ? 'Pregunta saltada' : 'Se acabó el tiempo';
  const points = Number(config.pointsPerCorrect) || 0;
  return <div className="quiz-card quiz-reveal-card">
    <QuizMedia question={question} success/>
    <div className="quiz-content">
      <p className="quiz-reveal-label">{label}</p>
      {question?.prompt && <p className="quiz-reveal-question">{question.prompt}</p>}
      <p className="quiz-reveal-answer">{tool.lastAnswer || 'Sin respuesta'}</p>
      {solved
        ? <div className="quiz-solver">
          <QuizAvatar person={solved}/>
          <strong className="sb-text-fx">{solved.name}</strong>
          {points > 0 && <span>+{points} pts</span>}
        </div>
        : <p className="quiz-no-solver">Nadie acertó esta vez.</p>}
      {question?.mode === 'hangman' && <QuizHangman question={question}/>}
      {question?.mode === 'trivia' && question.answerMode === 'options' && <QuizOptions question={question} reveal/>}
    </div>
  </div>;
}

function QuizPodium({ summary }) {
  const top = (summary?.ranking || []).filter(person => person.correct > 0).slice(0, 3);
  return <div className="quiz-podium">
    <div className="quiz-podium-head">
      <span className="quiz-podium-icon" aria-hidden="true"><Trophy/></span>
      <div>
        <p>Ronda terminada</p>
        <strong>TOP 3</strong>
      </div>
    </div>
    {top.length
      ? <ol className="quiz-podium-list">
        {top.map((person, index) => <li key={person.id} data-place={index + 1}>
          <span className="quiz-medal" data-place={index + 1} aria-label={index === 0 ? 'Medalla de oro' : index === 1 ? 'Medalla de plata' : 'Medalla de bronce'}>{index + 1}</span>
          <QuizAvatar person={person}/>
          <div className="quiz-podium-copy">
            <strong className="sb-text-fx">{person.name}</strong>
            <span>{person.correct} {person.correct === 1 ? 'acierto' : 'aciertos'}{person.points > 0 ? ' · +' + person.points + ' pts' : ''}</span>
          </div>
          <span className="quiz-podium-place">{index + 1}º</span>
        </li>)}
      </ol>
      : <p className="quiz-no-winners">Nadie acertó esta ronda.</p>}
  </div>;
}

function quizDesign(config) {
  return {
    ...config,
    width: Number(config.width) || defaultQuiz.width,
    fontSize: Number(config.fontSize) || defaultQuiz.fontSize,
    opacity: Number.isFinite(Number(config.opacity)) ? Number(config.opacity) : defaultQuiz.opacity,
    borderOpacity: Number.isFinite(Number(config.borderOpacity)) ? Number(config.borderOpacity) : defaultQuiz.borderOpacity,
    radius: Number.isFinite(Number(config.radius)) ? Number(config.radius) : defaultQuiz.radius,
  };
}

function QuizBoard({ config, tool, preview = false, previewQuestion = null }) {
  const phase = preview ? 'preview' : tool.phase;
  const question = preview ? (previewQuestion || tool.previewQuestion) : tool.question;
  const activeTimer = !preview && tool.phase === 'question';
  const fallbackSeconds = Math.max(1, Number(config.answerSeconds) || 20);
  const startedAt = activeTimer ? Number(tool.startedAt) || Date.now() : Date.now();
  const endsAt = activeTimer ? Number(tool.endsAt) || Date.now() + fallbackSeconds * 1000 : Date.now() + fallbackSeconds * 1000;
  const countdown = useCountdown(startedAt, endsAt, activeTimer);
  const style = boardStyle('quiz', quizDesign(config));
  const step = !preview && Number(tool.totalQuestions) > 0
    ? 'Pregunta ' + (Number(tool.questionIndex) + 1) + ' / ' + tool.totalQuestions
    : 'Pregunta';
  return <section className="quiz-board" data-text-effect={config.textEffect || 'solid'} style={style} aria-label="Quiz del chat">
    {config.showTitle && <header className="quiz-head">
      <Brain aria-hidden="true"/>
      <strong className="quiz-title sb-text-fx">{config.title}</strong>
    </header>}
    {phase === 'summary'
      ? <QuizPodium summary={tool.summary}/>
      : phase === 'reveal'
        ? <QuizReveal config={config} tool={tool}/>
        : question
          ? <QuizQuestion config={config} question={question} countdown={countdown} step={step} preview={phase === 'preview'}/>
          : <p className="quiz-empty">Añade una pregunta para ver la vista previa.</p>}
  </section>;
}

export function QuizOutput() {
  const { state, online } = useStudio('quiz');
  const tool = state?.tools?.quiz;
  useEffect(() => {
    document.documentElement.classList.add('quiz-output');
    document.documentElement.style.colorScheme = 'normal';
    return () => {
      document.documentElement.classList.remove('quiz-output');
      document.documentElement.style.removeProperty('color-scheme');
    };
  }, []);
  if (!online || !tool) return null;
  const config = { ...defaultQuiz, ...(tool.config || {}) };
  const preview = config.previewInOutput && tool.phase === 'idle';
  const visible = config.enabled && (tool.phase !== 'idle' || preview);
  return <div className={'quiz-stage ' + (config.position || 'center')}>
    {visible && <QuizBoard config={config} tool={tool} preview={preview}/>}
  </div>;
}

export function QuizStudio({ tool, api, notice, online }) {
  const outputOrigin = useOutputOrigin();
  const { config, setConfig, dirty, saving, error, save } = useNotificationSettings(tool.config, tool.revision, api, online, storage);
  const [tab, setTab] = useState('questions');
  const [mobileView, setMobileView] = useState('editor');
  const [selectedId, setSelectedId] = useState(() => config.questions?.[0]?.id || '');
  const [editingId, setEditingId] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [resetScores, setResetScores] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [templateFormat, setTemplateFormat] = useState('libre');
  const [templateTopic, setTemplateTopic] = useState('');
  const [templateCount, setTemplateCount] = useState(10);
  const [uploadBusy, setUploadBusy] = useState(false);
  const promptRef = useRef(null);
  const url = new URL(quizOutputPath, outputOrigin).href;
  const questions = config.questions || [];
  const selected = questions.find(question => question.id === selectedId) || questions[0] || null;
  const editing = editingId && selected?.id === editingId ? selected : null;
  const phase = tool.phase || 'idle';
  const ranking = tool.ranking || tool.summary?.ranking || [];
  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));
  const updateQuestion = patch => setConfig(current => ({
    ...current,
    questions: current.questions.map(question => question.id === selected?.id ? { ...question, ...patch } : question),
  }));
  const openQuestion = id => {
    setSelectedId(id);
    setEditingId(id);
    setConfirmDelete(false);
  };
  const closeQuestion = () => {
    setEditingId('');
    setConfirmDelete(false);
  };
  useDialogDismiss(Boolean(editing), closeQuestion);
  useDialogDismiss(templateOpen, () => setTemplateOpen(false));

  useEffect(() => {
    if (questions.some(question => question.id === selectedId)) return;
    setSelectedId(questions[0]?.id || '');
  }, [questions, selectedId]);

  useEffect(() => {
    if (!editingId || questions.some(question => question.id === editingId)) return;
    setEditingId('');
  }, [questions, editingId]);

  useEffect(() => {
    if (!editingId) return;
    const timer = window.setTimeout(() => promptRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [editingId]);

  const phaseText = phase === 'question'
    ? 'Pregunta ' + (Number(tool.questionIndex) + 1) + ' de ' + (Number(tool.totalQuestions) || 0)
    : phase === 'reveal'
      ? 'Respuesta: ' + (tool.lastAnswer || '—')
      : phase === 'summary'
        ? 'Podio de la última ronda'
        : 'Sin ronda activa';
  const saveStatus = saving ? 'Guardando…' : dirty ? 'Cambios pendientes' : 'Guardado';
  const act = async (action, message, body = {}) => {
    const ok = await api(action, body);
    if (ok) notice(message);
    return ok;
  };
  const startRound = async () => {
    if (dirty && !(await save())) return;
    await act('quiz/start', 'Ronda de quiz iniciada.');
  };
  const addQuestion = mode => {
    if (questions.length >= maxQuestions) {
      notice('El quiz admite hasta ' + maxQuestions + ' preguntas.', { type: 'warning' });
      return;
    }
    const id = makeId();
    const question = mode === 'hangman'
      ? { id, mode, prompt: 'Adivina la palabra', image: '', answerMode: 'free', answers: [], options: [], correctIndex: 0, word: 'Palabra' }
      : { id, mode, prompt: 'Nueva pregunta', image: '', answerMode: 'free', answers: ['Respuesta'], options: [], correctIndex: 0, word: '' };
    setConfig(current => ({ ...current, questions: [...current.questions, question] }));
    setSelectedId(id);
    setEditingId(id);
    setTab('questions');
  };
  const duplicateQuestion = () => {
    if (!selected) return;
    if (questions.length >= maxQuestions) {
      notice('El quiz admite hasta ' + maxQuestions + ' preguntas.', { type: 'warning' });
      return;
    }
    const id = makeId();
    const next = { ...structuredClone(selected), id, prompt: selected.prompt.slice(0, 280) + ' (copia)' };
    setConfig(current => ({ ...current, questions: [...current.questions, next] }));
    setSelectedId(id);
    setEditingId(id);
  };
  const removeQuestion = id => {
    const remaining = questions.filter(question => question.id !== id);
    setConfig(current => ({ ...current, questions: current.questions.filter(question => question.id !== id) }));
    if (selected?.id === id) setSelectedId(remaining[0]?.id || '');
    if (editingId === id) setEditingId('');
  };
  const moveQuestion = (id, direction) => {
    const index = questions.findIndex(question => question.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[index], next[target]] = [next[target], next[index]];
    setConfig(current => ({ ...current, questions: next }));
  };
  const changeMode = mode => {
    if (!selected || selected.mode === mode) return;
    if (mode === 'hangman') {
      updateQuestion({ mode, word: selected.word || 'Palabra', answerMode: 'free', answers: [], options: [], correctIndex: 0 });
    } else {
      updateQuestion({ mode, word: '', answerMode: 'free', answers: selected.answers?.length ? selected.answers : ['Respuesta'], options: [], correctIndex: 0 });
    }
  };
  const changeAnswerMode = answerMode => {
    if (!selected) return;
    if (answerMode === 'options') {
      const options = selected.options?.length >= 2 ? selected.options : ['Opción 1', 'Opción 2'];
      updateQuestion({ answerMode, answers: [], options, correctIndex: Math.min(Number(selected.correctIndex) || 0, options.length - 1) });
    } else {
      updateQuestion({ answerMode, answers: selected.answers?.length ? selected.answers : ['Respuesta'], options: [], correctIndex: 0 });
    }
  };
  const updateOption = (index, value) => {
    if (!selected) return;
    const options = [...selected.options];
    options[index] = value;
    updateQuestion({ options });
  };
  const addOption = () => {
    if (!selected || selected.options.length >= 4) return;
    updateQuestion({ options: [...selected.options, 'Opción ' + (selected.options.length + 1)] });
  };
  const removeOption = index => {
    if (!selected || selected.options.length <= 2) return;
    const options = selected.options.filter((_, position) => position !== index);
    let correctIndex = Number(selected.correctIndex) || 0;
    if (index === correctIndex) correctIndex = 0;
    else if (index < correctIndex) correctIndex -= 1;
    updateQuestion({ options, correctIndex });
  };
  const uploadImage = async file => {
    if (!online) {
      notice('Conecta con el centro para subir imágenes.', { type: 'warning' });
      return;
    }
    if (!file || !selected) return;
    if (file.size > maxImageBytes) {
      notice('La imagen supera 10 MB.', { type: 'warning' });
      return;
    }
    setUploadBusy(true);
    try {
      const data = await readAsDataUrl(file);
      const result = await api('quiz/upload', { data }, { throwOnError: true });
      if (!result?.image) throw new Error('No se pudo guardar la imagen.');
      updateQuestion({ image: result.image });
      notice('Imagen de la pregunta actualizada.');
    } catch (exception) {
      notice(exception.message, { type: 'error' });
    } finally {
      setUploadBusy(false);
    }
  };
  const exportQuestions = async () => {
    if (!questions.length) {
      notice('Añade al menos una pregunta antes de exportar.', { type: 'warning' });
      return;
    }
    try {
      const date = new Date().toISOString().slice(0, 10);
      const result = await downloadFile('quiz-preguntas-' + date + '.json', JSON.stringify(questionPackData(validateQuestions(questions)), null, 2), 'application/json;charset=utf-8');
      if (result.saved) notice('Banco de preguntas exportado.');
    } catch (exception) {
      notice('No se pudo exportar: ' + (exception?.message || 'banco inválido'), { type: 'error' });
    }
  };
  const importQuestions = async file => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      notice('El archivo supera 2 MB.', { type: 'warning' });
      return;
    }
    if (questions.length >= maxQuestions) {
      notice('El banco ya tiene ' + maxQuestions + ' preguntas.', { type: 'warning' });
      return;
    }
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const imported = parseQuestionPack(JSON.parse(text), makeId);
      const available = maxQuestions - questions.length;
      const accepted = imported.slice(0, available);
      setConfig(current => ({ ...current, questions: [...current.questions, ...accepted] }));
      setSelectedId(accepted[0]?.id || selectedId);
      setTab('questions');
      const omitted = imported.length - accepted.length;
      notice(accepted.length + (accepted.length === 1 ? ' pregunta importada.' : ' preguntas importadas.') + (omitted > 0 ? ' Se omitieron ' + omitted + ' por el límite del banco.' : ''));
    } catch (exception) {
      notice('No se pudo importar: ' + (exception?.message || 'archivo inválido'), { type: 'error' });
    }
  };
  const downloadTemplate = async () => {
    try {
      const template = buildQuestionTemplate(templateFormat, { topic: templateTopic, count: templateCount });
      const result = await downloadFile('quiz-plantilla-' + templateFormat + '.json', JSON.stringify(template, null, 2), 'application/json;charset=utf-8');
      if (result.saved) {
        notice('Plantilla generada. Pásasela a tu agente de IA y después importa el JSON resultante.');
        setTemplateOpen(false);
      }
    } catch (exception) {
      notice(exception?.message || 'No se pudo generar la plantilla.', { type: 'error' });
    }
  };

  const previewQuestion = useMemo(() => localQuestionView(selected, config.maxErrors), [selected, config.maxErrors]);

  return <>
    <div className="quiz-editor editor-workspace" style={{ '--quiz-accent': config.accent }}>
    <ModuleHeader module="quiz" guide="quiz-header" title="Quiz del chat"
      subtitle="Trivia con imagen, preguntas de opciones y ahorcado. El primer acierto suma puntos y la ronda termina con un podio."
      connections={[]}
      statusText={online ? questions.length + (questions.length === 1 ? ' pregunta' : ' preguntas') + ' · ' + (Number(config.answerSeconds) || 20) + ' s por pregunta · ' + (Number(config.pointsPerCorrect) || 0) + ' pts por acierto' : 'Sin conexión con el servidor.'}
      compatibility={false}
      actions={<>
        <Badge className={dirty || saving ? 'warn' : 'success'}>{saveStatus}</Badge>
        <ModulePlatformCompatibility module="quiz"/>
        <ModuleTourButton module="quiz"/>
        <OutputLinks notice={notice} url={url} message="Enlace del Quiz copiado." copyLabel="Copiar enlace" openLabel="Abrir salida" iconSize={15} size="sm"/>
      </>}/>
    <EditorViewSwitch view={mobileView} change={setMobileView} editorLabel="Configuración" monitorLabel="Vista previa y control"/>
    <div className="editor-workspace-grid" data-view={mobileView}>
      <Card className="quiz-settings editor-workspace-settings">
        <ModuleIntro title="Quiz del chat" description="Elige el banco de preguntas, las reglas de la ronda y cómo se ve en tu directo.">
          <Toggle name="enabled" label="Mostrar en el directo" settings={config} update={update}/>
        </ModuleIntro>
        <EditorTabs label="Ajustes del quiz" value={tab} onChange={setTab} tabs={[
          {
            id: 'questions',
            label: 'Preguntas',
            icon: ListChecks,
            content: <div className="settings-tab" data-guide="quiz-questions">
              <SettingsSection title="Banco de preguntas" meta={`${questions.length} preguntas`}>
                <p className="help">Añade trivias o ahorcados. Selecciona una pregunta para verla en la vista previa y pulsa «Editar» para abrirla en una ventana. La ronda respeta el orden de esta lista si no activas el orden aleatorio.</p>
                <div className="quiz-block-actions">
                  <Button size="sm" onClick={() => addQuestion('trivia')} disabled={questions.length >= maxQuestions}><Plus size={14}/>Trivia</Button>
                  <Button size="sm" variant="outline" onClick={() => addQuestion('hangman')} disabled={questions.length >= maxQuestions}><Plus size={14}/>Ahorcado</Button>
                </div>
                {questions.length > 0
                  ? <ul className="quiz-question-list" aria-label="Preguntas del quiz">
                    {questions.map((question, index) => <li key={question.id} className={question.id === selected?.id ? 'is-selected' : ''} data-selected={question.id === selected?.id ? 'true' : undefined}>
                      <button type="button" className="quiz-question-select" onClick={() => setSelectedId(question.id)} aria-pressed={question.id === selected?.id} aria-label={'Seleccionar ' + (question.prompt || 'pregunta ' + (index + 1))}>
                        <span className="quiz-question-index">{index + 1}</span>
                        <span className="quiz-question-copy">
                          <strong>{question.prompt || 'Pregunta sin texto'}</strong>
                          <small>{question.mode === 'hangman' ? 'Ahorcado · ' + (question.word || 'sin palabra') : 'Trivia · ' + (question.answerMode === 'options' ? (question.options?.length || 0) + ' opciones' : (question.answers?.length || 0) + ' respuestas')}</small>
                        </span>
                      </button>
                      <div className="quiz-question-actions">
                        <Button variant="ghost" size="sm" aria-label={'Editar ' + (question.prompt || 'pregunta ' + (index + 1))} title={'Editar ' + (question.prompt || 'pregunta ' + (index + 1))} onClick={() => openQuestion(question.id)}><Pencil size={14}/>Editar</Button>
                        <Button variant="ghost" size="icon" aria-label={'Subir pregunta ' + (index + 1)} title={'Subir pregunta ' + (index + 1)} disabled={index === 0} onClick={() => moveQuestion(question.id, -1)}><ArrowUp size={14}/></Button>
                        <Button variant="ghost" size="icon" aria-label={'Bajar pregunta ' + (index + 1)} title={'Bajar pregunta ' + (index + 1)} disabled={index === questions.length - 1} onClick={() => moveQuestion(question.id, 1)}><ArrowDown size={14}/></Button>
                      </div>
                    </li>)}
                  </ul>
                  : <p className="help">Aún no hay preguntas. Pulsa «Trivia» o «Ahorcado» para crear la primera.</p>}
              </SettingsSection>
              <SettingsSection title="Compartir banco">
                <div className="quiz-bank-tools">
                  <Button variant="outline" size="sm" onClick={exportQuestions}><Download size={14}/>Exportar</Button>
                  <FilePicker label="Importar" inputLabel="Importar preguntas desde un archivo JSON" accept=".json,application/json"
                    icon={Upload} onFile={file => void importQuestions(file)} title="Importa un archivo JSON con preguntas prehechas"
                    disabled={questions.length >= maxQuestions}/>
                  <Button variant="outline" size="sm" onClick={() => setTemplateOpen(true)}><FileJson size={14}/>Generar plantilla</Button>
                  <span className="help">Comparte el banco como JSON o cárgalo en otro perfil. Al importar se añaden al banco actual; para imágenes compartidas usa una URL https.</span>
                </div>
              </SettingsSection>
            </div>,
          },
          {
            id: 'round',
            label: 'Ronda',
            icon: Settings2,
            content: <div className="settings-tab" data-guide="quiz-round">
              <SettingsSection title="Reglas de la ronda">
                <SwitchList>
                  <ToggleRow label="Orden aleatorio de preguntas" description="Mezcla el banco antes de elegir las preguntas de la ronda."
                    checked={config.randomOrder} onCheckedChange={value => update('randomOrder', value)}/>
                </SwitchList>
                <p className="help">Solo el <strong>primer</strong> usuario que acierta cada pregunta recibe los puntos. El podio final ordena por aciertos y muestra el top 3.</p>
              </SettingsSection>
              <SettingsSection title="Tiempos">
                <div className="field-stack">
                  <RangeField label="Tiempo para responder" hint="Segundos que el chat tiene para responder (5 a 180)." min={5} max={180} value={Number(config.answerSeconds)} display={value => value + ' s'} onChange={value => update('answerSeconds', value)}/>
                  <RangeField label="Mostrar respuesta" hint="Segundos que se muestra la respuesta antes de pasar a la siguiente pregunta." min={0} max={30} value={Number(config.revealSeconds)} display={value => value + ' s'} onChange={value => update('revealSeconds', value)}/>
                  <Field label="Mostrar podio" hint="Segundos que se muestra el podio. 0 = permanece hasta pulsar «Limpiar podio».">{id => <Input id={id} type="number" min={0} max={600} value={config.summarySeconds} onChange={event => update('summarySeconds', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
                </div>
              </SettingsSection>
              <SettingsSection title="Puntuación y límites">
                <div className="field-stack">
                  <Field label="Puntos por acierto" hint="Puntos que recibe el primer usuario que acierta cada pregunta.">{id => <Input id={id} type="number" min={0} max={1000000} value={config.pointsPerCorrect} onChange={event => update('pointsPerCorrect', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
                  <RangeField label="Preguntas por ronda" hint="0 = todas las preguntas del banco." min={0} max={maxQuestions} value={Number(config.questionsPerRound)} display={value => value === 0 ? 'Todas' : value} onChange={value => update('questionsPerRound', value)}/>
                  <RangeField label="Fallos del ahorcado" hint="0 = sin límite de fallos." min={0} max={12} value={Number(config.maxErrors)} display={value => value === 0 ? 'Sin límite' : value} onChange={value => update('maxErrors', value)}/>
                </div>
              </SettingsSection>
            </div>,
          },
          {
            id: 'design',
            label: 'Diseño',
            icon: ImagePlus,
            content: <div className="settings-tab" data-guide="quiz-design">
              <SettingsSection title="Título">
                <div className="field-stack">
                  <Field label="Título">{id => <Input id={id} value={config.title} maxLength={80} onChange={event => update('title', event.target.value)}/>}</Field>
                </div>
                <SwitchList>
                  <Toggle name="showTitle" label="Mostrar título" description="Muestra el título en la cabecera del quiz." settings={config} update={update}/>
                </SwitchList>
              </SettingsSection>
              <SettingsSection title="Disposición y medidas">
                <div className="field-stack">
                  <Field label="Posición">{id => <Select id={id} value={config.position} onChange={event => update('position', event.target.value)}>{quizPositions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>}</Field>
                  <RangeField label="Ancho" hint="En píxeles, de 280 a 1200." min={280} max={1200} value={Number(config.width)} onChange={value => update('width', value)}/>
                  <RangeField label="Tamaño del texto" hint="En píxeles, de 14 a 64." min={14} max={64} value={Number(config.fontSize)} onChange={value => update('fontSize', value)}/>
                  <RangeField label="Opacidad del fondo" hint="0 = fondo transparente; 100 = fondo sólido." min={0} max={100} value={Number(config.opacity)} onChange={value => update('opacity', value)}/>
                  <RangeField label="Opacidad del borde" hint="0 = borde invisible." min={0} max={100} value={Number(config.borderOpacity)} onChange={value => update('borderOpacity', value)}/>
                  <RangeField label="Bordes redondeados" hint="En píxeles, de 0 a 80." min={0} max={80} value={Number(config.radius)} onChange={value => update('radius', value)}/>
                </div>
              </SettingsSection>
              <SettingsSection title="Color">
                <OverlayColors settings={config} update={update}/>
              </SettingsSection>
              <SettingsSection title="Efecto de texto">
                <TextEffectSettings settings={config} update={update} hint="Se aplica al título del quiz y a los nombres del podio."/>
              </SettingsSection>
            </div>,
          },
        ]}/>
        {error && <p role="alert" className="error quiz-status">{error}</p>}
      </Card>
      <div className="quiz-monitor editor-workspace-monitor">
        <Card data-guide="quiz-preview">
          <div className="quiz-editor-heading">
            <div><h2>Vista previa</h2><p className="help">{phaseLabels[phase] || 'Listo'}</p></div>
            <Toggle name="previewInOutput" label="Ver ejemplo" settings={config} update={update}
              description="Muestra el quiz en la salida mientras no hay ninguna ronda activa."/>
          </div>
          <AutoFitPreview width={Number(config.width) || 640} className="quiz-preview">
            <div className="quiz-preview-stage">
              <QuizBoard config={{ ...config, enabled: true }} tool={tool} preview={phase === 'idle'} previewQuestion={previewQuestion}/>
            </div>
          </AutoFitPreview>
          <p className="help">La salida muestra la pregunta con imagen o icono a la izquierda, la cuenta atrás, el tablero del ahorcado y el podio con medallas. {config.enabled ? 'Se muestra en la salida.' : 'No se muestra en la salida.'}</p>
        </Card>
        <Card data-guide="quiz-control">
          <div className="quiz-editor-heading">
            <h2>Control de la ronda</h2>
            <Badge className={phase === 'question' ? 'success' : ''}>{phaseLabels[phase] || 'Listo'}</Badge>
          </div>
          <p className="quiz-round-state">{phaseText}</p>
          {tool.error && <p className="error">{tool.error}</p>}
          <div className="actions quiz-controls">
            <Button disabled={!online || saving || !config.enabled || !questions.length || (phase !== 'idle' && phase !== 'summary')} onClick={startRound}><Play size={15}/>Iniciar ronda</Button>
            <Button variant="outline" disabled={!online || (phase !== 'question' && phase !== 'reveal')} onClick={() => act('quiz/next', phase === 'reveal' ? 'Siguiente pregunta.' : 'Pregunta saltada.')}><SkipForward size={15}/>{phase === 'reveal' ? 'Siguiente' : 'Saltar'}</Button>
            <Button variant="outline" disabled={!online || (phase !== 'question' && phase !== 'reveal')} onClick={() => act('quiz/stop', 'Ronda terminada.')}><Square size={14}/>Terminar ronda</Button>
            <Button variant="outline" disabled={!online || phase !== 'summary'} onClick={() => act('quiz/clear', 'Podio oculto.')}><RotateCcw size={14}/>Limpiar podio</Button>
            {!resetScores && <Button variant="ghost" disabled={!online} onClick={() => setResetScores(true)}><RotateCcw size={14}/>Reiniciar puntuación</Button>}
          </div>
          {resetScores && <div className="quiz-confirm" role="alert">
            <p>¿Reiniciar las puntuaciones y el podio? Esta acción no se puede deshacer.</p>
            <div className="actions">
              <Button disabled={!online} onClick={async () => { if (await api('quiz/reset')) { setResetScores(false); notice('Puntuaciones y podio reiniciados.'); } }}>Confirmar reinicio</Button>
              <Button variant="outline" onClick={() => setResetScores(false)}>Cancelar</Button>
            </div>
          </div>}
          <p className="help">El primer acierto cierra la pregunta. En el ahorcado, las letras acertadas se comparten entre todos los usuarios y la palabra completa da los puntos.</p>
          <div className="quiz-ranking">
            <div className="quiz-ranking-head"><h3>Ranking de la ronda</h3><Badge>{ranking.length} participantes</Badge></div>
            {ranking.length > 0
              ? <ol className="quiz-ranking-list">
                {ranking.slice(0, 30).map((person, index) => <li key={person.id}>
                  <span className="quiz-ranking-place">{index + 1}</span>
                  <QuizAvatar person={person}/>
                  <div><strong>{person.name}</strong><span>{person.correct} {person.correct === 1 ? 'acierto' : 'aciertos'}{person.points > 0 ? ' · +' + person.points + ' pts' : ''}</span></div>
                  {index < 3 && person.correct > 0 && <Medal size={17} aria-label={index === 0 ? 'Oro' : index === 1 ? 'Plata' : 'Bronce'}/>}
                </li>)}
              </ol>
              : <p className="help">Todavía no hay aciertos en esta ronda.</p>}
            {ranking.length > 30 && <p className="help">Mostrando 30 de {ranking.length} participantes. La salida solo muestra el top 3.</p>}
          </div>
        </Card>
      </div>
    </div>
    </div>
    {editing && <Dialog open onClose={closeQuestion} className="quiz-dialog" backdropClassName="quiz-dialog-backdrop" aria-labelledby="quiz-question-title">
      <header className="quiz-dialog-header">
        <div className="quiz-dialog-heading">
          <span className="quiz-dialog-icon" aria-hidden="true"><ListChecks size={18}/></span>
          <div>
            <h2 id="quiz-question-title">Editar pregunta {questions.findIndex(question => question.id === editing.id) + 1} de {questions.length}</h2>
            <p className="help">Los cambios se guardan automáticamente en el banco de preguntas.</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={closeQuestion} aria-label="Cerrar editor de pregunta" title="Cerrar editor de pregunta"><X size={18}/></Button>
      </header>
      <div className="quiz-dialog-body">
        <div className="quiz-dialog-form">
          <SettingsSection title="Pregunta">
            <div className="field-stack">
              <Field label="Tipo de pregunta">{id => <Select id={id} value={editing.mode} onChange={event => changeMode(event.target.value)}>
                <option value="trivia">Trivia</option>
                <option value="hangman">Ahorcado</option>
              </Select>}</Field>
              {editing.mode === 'trivia' && <Field label="Formato de respuesta">{id => <Select id={id} value={editing.answerMode} onChange={event => changeAnswerMode(event.target.value)}>
                <option value="free">Respuesta libre</option>
                <option value="options">Opciones A/B/C/D</option>
              </Select>}</Field>}
              <Field label="Pregunta o pista">{id => <Textarea ref={promptRef} id={id} rows={2} maxLength={300} value={editing.prompt} placeholder="¿A quién pertenece esta habilidad?" onChange={event => updateQuestion({ prompt: event.target.value })}/>}</Field>
              <Field label="URL de imagen" hint="También puedes pegar un enlace https, por ejemplo una imagen de una wiki. Si subes un archivo, se usará el archivo.">
                {id => <Input id={id} value={editing.image || ''} maxLength={2048} inputMode="url" placeholder="https://ejemplo.com/imagen.png"
                  onChange={event => updateQuestion({ image: event.target.value })}/>}
              </Field>
              <MediaFileField kind="image" title="Imagen de la pregunta" src={quizImage(editing.image)} busy={uploadBusy} disabled={!online}
                onFile={file => void uploadImage(file)} onRemove={() => updateQuestion({ image: '' })} removeLabel="Quitar imagen"
                hint="Opcional · se muestra a la izquierda de la pregunta. PNG, JPG, WebP o GIF de hasta 10 MB."/>
            </div>
          </SettingsSection>
          <SettingsSection title="Respuesta">
            {editing.mode === 'trivia' && editing.answerMode === 'free' && <Field label="Respuestas aceptadas" hint="Una por línea. Se ignoran tildes, mayúsculas y signos. Puedes añadir varias variantes de la misma respuesta.">
              {id => <Textarea id={id} rows={4} value={(editing.answers || []).join('\n')} placeholder={'Leonardo da Vinci\nLeonardo'} onChange={event => updateQuestion({ answers: event.target.value.split('\n') })}/>}
            </Field>}
            {editing.mode === 'trivia' && editing.answerMode === 'options' && <div className="quiz-options-editor">
              <div className="quiz-block-head"><div><h3><Check size={15} aria-hidden="true"/> Opciones y respuesta correcta</h3><p className="help">El chat puede responder con la letra (A, B, C…), el número o el texto de la opción.</p></div><Badge>{editing.options?.length || 0} de 4</Badge></div>
              <ul>
                {(editing.options || []).map((option, index) => {
                  const letter = String.fromCharCode(65 + index);
                  const correct = index === editing.correctIndex;
                  return <li key={index}>
                    <Button type="button" variant={correct ? 'default' : 'outline'} size="icon" className={correct ? 'quiz-option-mark is-correct' : 'quiz-option-mark'} aria-pressed={correct} aria-label={correct ? 'Opción ' + letter + ' correcta' : 'Marcar opción ' + letter + ' como correcta'} title={correct ? 'Opción ' + letter + ' correcta' : 'Marcar opción ' + letter + ' como correcta'} onClick={() => updateQuestion({ correctIndex: index })}>{letter}</Button>
                    <Input value={option} maxLength={80} aria-label={'Opción ' + letter} onChange={event => updateOption(index, event.target.value)}/>
                    <Button variant="ghost" size="icon" aria-label={'Eliminar opción ' + letter} title={'Eliminar opción ' + letter} disabled={(editing.options?.length || 0) <= 2} onClick={() => removeOption(index)}><Trash2 size={14}/></Button>
                  </li>;
                })}
              </ul>
              <Button variant="outline" size="sm" disabled={(editing.options?.length || 0) >= 4} onClick={addOption}><Plus size={14}/>Añadir opción</Button>
            </div>}
            {editing.mode === 'hangman' && <div className="quiz-hangman-editor">
              <Field label="Palabra o frase secreta" hint="Se ocultan las letras; los espacios y guiones quedan visibles. El chat puede adivinar letras o la palabra completa.">
                {id => <Input id={id} value={editing.word || ''} maxLength={80} placeholder="Gato" onChange={event => updateQuestion({ word: event.target.value })}/>}
              </Field>
              <p className="help">Fallos permitidos en toda la ronda: <strong>{config.maxErrors === 0 ? 'sin límite' : config.maxErrors}</strong>. Se configura en la pestaña «Ronda».</p>
              <div className="quiz-hangman-preview" aria-hidden="true">
                {Array.from(editing.word || '').map((char, index) => {
                  if (/\s/.test(char)) return <span key={index} className="quiz-word-space"/>;
                  const letter = isQuizLetter(char);
                  return <span key={index} className={letter ? 'quiz-letter is-hidden' : 'quiz-letter is-literal'}>{letter ? '' : char}</span>;
                })}
              </div>
            </div>}
          </SettingsSection>
        </div>
        <aside className="quiz-dialog-preview">
          <div className="quiz-dialog-preview-head"><h3>Vista previa</h3><Badge>{editing.mode === 'hangman' ? 'Ahorcado' : 'Trivia'}</Badge></div>
          <AutoFitPreview width={Number(config.width) || 640} className="quiz-dialog-preview-stage">
            <QuizBoard config={{ ...config, enabled: true }} tool={tool} preview previewQuestion={localQuestionView(editing, config.maxErrors)}/>
          </AutoFitPreview>
          <p className="help">La imagen y la pregunta se muestran en la salida. Los cambios se guardan automáticamente en el banco.</p>
        </aside>
      </div>
      <footer className="quiz-dialog-footer">
        {confirmDelete
          ? <div className="quiz-dialog-confirm" role="alert">
            <span>¿Eliminar esta pregunta?</span>
            <div className="actions">
              <Button variant="destructive" onClick={() => { removeQuestion(editing.id); closeQuestion(); }}><Trash2 size={15}/>Eliminar pregunta</Button>
              <Button variant="outline" onClick={() => setConfirmDelete(false)}>Cancelar</Button>
            </div>
          </div>
          : <>
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}><Trash2 size={15}/>Eliminar</Button>
            <div className="actions">
              <Button variant="ghost" onClick={duplicateQuestion} disabled={questions.length >= maxQuestions}><Copy size={15}/>Duplicar</Button>
              <Button onClick={closeQuestion}>Listo</Button>
            </div>
          </>}
      </footer>
    </Dialog>}
    {templateOpen && <Dialog open onClose={() => setTemplateOpen(false)} className="quiz-dialog quiz-template-dialog" backdropClassName="quiz-dialog-backdrop" aria-labelledby="quiz-template-title">
      <header className="quiz-dialog-header">
        <div className="quiz-dialog-heading">
          <span className="quiz-dialog-icon" aria-hidden="true"><FileJson size={18}/></span>
          <div>
            <h2 id="quiz-template-title">Generar plantilla de preguntas</h2>
            <p className="help">Descarga un JSON con instrucciones para que ChatGPT, Claude, Gemini u otro agente genere el quiz.</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setTemplateOpen(false)} aria-label="Cerrar generador de plantilla" title="Cerrar generador de plantilla"><X size={18}/></Button>
      </header>
      <div className="quiz-template-body">
        <div className="field-stack">
          <Field label="Formato del quiz">{id => <Select id={id} value={templateFormat} onChange={event => setTemplateFormat(event.target.value)}>
            {quizTemplateFormats.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>}</Field>
          <Field label="Cantidad de preguntas" hint="Entre 1 y 60 preguntas.">{id => <Input id={id} type="number" min={1} max={maxQuestions} value={templateCount}
            onChange={event => setTemplateCount(event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
          <Field label="Tema (opcional)" hint="Por ejemplo: League of Legends, historia de España, anime, cultura general…">
            {id => <Input id={id} value={templateTopic} maxLength={120} placeholder="League of Legends" onChange={event => setTemplateTopic(event.target.value)}/>}
          </Field>
        </div>
        <div className="quiz-template-note">
          <p className="help">El archivo incluye un campo <code>prompt_para_el_agente</code> con las reglas y ejemplos. Pásaselo tal cual a tu IA y pídele que rellene <code>questions</code>. Después importa el JSON resultante con «Importar».</p>
        </div>
      </div>
      <footer className="quiz-dialog-footer">
        <span className="help">La plantilla no modifica tu banco actual.</span>
        <div className="actions">
          <Button variant="ghost" onClick={() => setTemplateOpen(false)}>Cancelar</Button>
          <Button onClick={downloadTemplate} disabled={!Number.isInteger(Number(templateCount)) || Number(templateCount) < 1 || Number(templateCount) > maxQuestions}><Download size={15}/>Descargar plantilla</Button>
        </div>
      </footer>
    </Dialog>}
  </>;
}
