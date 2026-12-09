import { useId } from 'react';

// Seçenekli ayar: etiket solda, seçenekler düğme olarak hep görünür (tek dokunuşla seçim).
// `hint` verilirse seçilen seçeneğin açıklaması düğmelerin hemen altında görünür.
export default function ChoiceGroup<T extends string>({ label, value, options, onChange, hint }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; hint?: string }) {
    const id = useId();
    const buttons = (
        <div className="segmented" role="group" aria-labelledby={id} aria-describedby={hint ? `${id}-hint` : undefined}>
            {options.map(o => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
        </div>
    );
    return (
        <div className={`choice${hint ? ' choice--hinted' : ''}`}>
            <span className="field-label" id={id}>{label}</span>
            {hint ? (
                <div className="choice-body">
                    {buttons}
                    <p className="field-hint choice-hint" id={`${id}-hint`} aria-live="polite">{hint}</p>
                </div>
            ) : buttons}
        </div>
    );
}
