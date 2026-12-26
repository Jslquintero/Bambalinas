import { Check, X } from 'lucide-react';
import { Button, Card } from './ui';

export function FirstRun({ copied, live, onDismiss }) {
  const steps = [
    { id: 'copy', title: 'Copia la URL', description: 'Pulsa «Copiar» en la tarjeta que quieras emitir.', done: copied },
    { id: 'paste', title: 'Pégala en LIVE Studio', description: 'Añade una fuente de navegador con esa URL (1920 × 1080, fondo transparente).', done: false },
    { id: 'watch', title: 'Mírala en pantalla', description: 'Cuando la fuente cargue, la tarjeta pasará a «En pantalla».', done: live },
  ];
  return <Card className="first-run" data-guide="home-onboarding">
    <div className="first-run-head">
      <div>
        <p className="first-run-eyebrow">Primeros pasos</p>
        <h2>Conecta tu primera salida</h2>
      </div>
      <Button variant="ghost" size="icon" onClick={onDismiss} aria-label="Cerrar guía" title="Cerrar guía"><X size={17}/></Button>
    </div>
    <ol className="first-run-steps">
      {steps.map((step, index) => <li key={step.id} className={step.done ? 'is-done' : ''}>
        <span className="first-run-check" aria-hidden="true">{step.done ? <Check size={13}/> : index + 1}</span>
        <div>
          <strong>{step.title}</strong>
          <p>{step.description}</p>
        </div>
      </li>)}
    </ol>
  </Card>;
}
