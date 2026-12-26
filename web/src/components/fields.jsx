import { Input, Switch, Textarea, Select } from './ui';
import { useId } from 'react';
import './fields.css';
export function Field({ label, hint, children, className = '' }) { const id = useId(); return <div className={'field' + (className ? ' ' + className : '')}><label htmlFor={id}>{label}</label>{typeof children === 'function' ? children(id) : children}{hint && <p className="help">{hint}</p>}</div>; }
export function Setting({ name, label, settings, update, options, multiline, ...props }) {
 return <Field label={label}>{id => options ? <Select id={id} value={settings[name]} onChange={e => update(name, name === 'Speaker' ? Number(e.target.value) : e.target.value)} {...props}>{options.map(o => <option key={o.id ?? o.path} value={o.id ?? o.path}>{o.name}</option>)}</Select> : multiline ? <Textarea id={id} value={Array.isArray(settings[name]) ? settings[name].join('\n') : settings[name]} onChange={e => update(name, e.target.value.split('\n'))} rows={4} {...props} /> : <Input id={id} value={settings[name]} onChange={e => update(name, props.type === 'number' ? Number(e.target.value) : e.target.value)} {...props} />}</Field>;
}
export function ToggleRow({ label, description, checked, disabled, onCheckedChange }) {
  const id = useId();
  return <div className="toggle-row">
    <div><label htmlFor={id}>{label}</label>{description && <p className="help">{description}</p>}</div>
    <Switch id={id} checked={Boolean(checked)} disabled={disabled} onCheckedChange={onCheckedChange}/>
  </div>;
}
export function Toggle({ name, settings, update, ...props }) {
  return <ToggleRow {...props} checked={settings[name]} onCheckedChange={value => update(name, value)}/>;
}

export function OverlayColors({ settings, update, extra = [] }) {
  const colors = [['background', 'Fondo'], ['color', 'Texto'], ['accent', 'Acento'], ...extra];
  return <div className="color-field-grid">{colors.map(([key, label]) =>
    <ColorField key={key} label={label} value={settings[key]} onChange={value => update(key, value)}/>
  )}</div>;
}

export function WidthSetting({ settings, update, min = 280, max = 1600, labels = {} }) {
  const mode = settings.widthMode === 'percent' ? 'percent' : 'px';
  const modeLabel = labels.mode ?? 'Medida del ancho';
  const percentLabel = labels.percent ?? 'Ancho';
  const pxLabel = labels.px ?? 'Ancho';
  return <>
    <Field label={modeLabel}>
      {id => <Select id={id} value={mode} onChange={event => update('widthMode', event.target.value)}>
        <option value="px">Píxeles</option>
        <option value="percent">% de la salida</option>
      </Select>}
    </Field>
    {mode === 'percent'
      ? <Field label={percentLabel} hint={labels.hint ?? 'Porcentaje del ancho de la salida, de 10 a 100.'}>{id => <Input id={id} type="number" min={10} max={100} value={settings.widthPercent ?? 50} onChange={event => update('widthPercent', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>
      : <Field label={pxLabel} hint={labels.hint ?? `En píxeles, de ${min} a ${max}.`}>{id => <Input id={id} type="number" min={min} max={max} value={settings.width ?? 420} onChange={event => update('width', event.target.value === '' ? '' : Number(event.target.value))}/>}</Field>}
  </>;
}

export function NumberSettings({ fields, settings, update, required, className = '' }) {
  return <div className={'form-row' + (className ? ' ' + className : '')}>{fields.map(([key, label, min, max]) =>
    <Field key={key} label={label}>{id =>
      <Input id={id} type="number" min={min} max={max} required={required} value={settings[key]}
        onChange={({ target }) => update(key, target.value === '' ? '' : Number(target.value))}/>
    }</Field>
  )}</div>;
}

export function RangeField({ label, hint, value, min, max, step = 1, display, onChange, disabled, className = '' }) {
  return <Field label={label} hint={hint}>{id => <div className={'range-field' + (className ? ' ' + className : '')}>
    <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled}
      onChange={event => onChange(Number(event.target.value))}/>
    <output htmlFor={id}>{display ? display(value) : value}</output>
  </div>}</Field>;
}

export function ColorField({ label, value, onChange, disabled, ariaLabel }) {
  return <label className="color-field">
    <input type="color" value={value} disabled={disabled} aria-label={ariaLabel ?? label} onChange={event => onChange(event.target.value)}/>
    <span className="color-field-swatch" style={{ background: value }} aria-hidden="true"/>
    <span className="color-field-text">
      <span className="color-field-label">{label}</span>
      <span className="color-field-value">{String(value).toUpperCase()}</span>
    </span>
  </label>;
}

export function SwitchList({ children, className = '' }) {
  return <div className={'switch-list' + (className ? ' ' + className : '')}>{children}</div>;
}

export function SettingsSection({ title, meta, children, className = '', ...props }) {
  return <section className={'settings-section' + (className ? ' ' + className : '')} {...props}>
    {(title || meta) && <div className="settings-section-head">
      {title && <h3>{title}</h3>}
      {meta && <span className="settings-section-meta">{meta}</span>}
    </div>}
    {children}
  </section>;
}

export function ModuleIntro({ title, description, children, ...props }) {
  return <div className="module-intro" {...props}>
    <div className="module-intro-heading">
      <div>
        <h2>{title}</h2>
        {description && <p className="help">{description}</p>}
      </div>
      {children}
    </div>
  </div>;
}
