import { textEffects, textEffectColorCount, textEffectColorKeys, textEffectColors } from '../../../shared/text-effects';
import { Field } from './fields';
import { Input, Select } from './ui';

export function TextEffectPreview({ effect, colors }) {
  const style = Object.fromEntries(colors.map((color, index) => ['--sb-fx-' + (index + 1), color]));
  return <div className="text-effect-preview" data-text-effect={effect} style={style}>
    <span className="sb-text-fx">Así se verá</span>
  </div>;
}

export function TextEffectSettings({ settings, update, hint, preview = true }) {
  const effect = settings.textEffect || 'solid';
  const colors = textEffectColors(settings);
  const count = textEffectColorCount(effect);
  return <div className="text-effect-settings">
    <Field label="Efecto de texto" hint={hint}>{id =>
      <Select id={id} value={effect} onChange={event => update('textEffect', event.target.value)}>
        {textEffects.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Select>
    }</Field>
    <div className="text-effect-colors">
      {textEffectColorKeys.slice(0, count).map((key, index) => <Field key={key} label={count === 1 ? 'Color' : 'Color ' + (index + 1)}>{id =>
        <Input id={id} type="color" value={colors[index]} onChange={event => update(key, event.target.value)}/>
      }</Field>)}
    </div>
    {preview && <TextEffectPreview effect={effect} colors={colors.slice(0, count)}/>}
  </div>;
}
