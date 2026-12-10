'use client';
import type { AnswerFields as Fields } from '@/lib/model/types';
import { RichTextField } from '@/components/RichTextField';

type Props = {
  value: Fields;
  onChange(patch: Partial<Fields>): void;
  readOnly: boolean;
  onActivate(): Promise<boolean>;
  idPrefix: string;
  /** Shown at the right of the "Answer" label (comment bubble). */
  labelAside?: React.ReactNode;
};

const ROWS: { key: keyof Fields; label: string; placeholder: string }[] = [
  { key: 'accept', label: 'Accept', placeholder: 'other acceptable answers' },
  { key: 'prompt', label: 'Prompt on', placeholder: 'partial answers' },
  { key: 'reject', label: 'Reject', placeholder: 'answers to reject' },
];

export function AnswerFields({ value, onChange, readOnly, onActivate, idPrefix, labelAside }: Props) {
  return (
    <div className="grid gap-2">
      <div>
        <div className="flex items-end justify-between gap-2">
          <span className="field-label" id={`${idPrefix}-answer`}>Answer</span>
          {labelAside}
        </div>
        <RichTextField label="Answer" value={value.answer} onChange={(v) => onChange({ answer: v })} readOnly={readOnly} onActivate={onActivate}
          placeholder="Mark the required part with Req" />
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        {ROWS.map((r) => (
          <div key={r.key}>
            <span className="field-label">{r.label}</span>
            <RichTextField label={r.label} value={value[r.key]} onChange={(v) => onChange({ [r.key]: v })} readOnly={readOnly} onActivate={onActivate} placeholder={r.placeholder} />
          </div>
        ))}
      </div>
      <div>
        <span className="field-label">Notes, printed in parentheses after the answer line</span>
        <RichTextField label="Answer notes" value={value.answerNotes} onChange={(v) => onChange({ answerNotes: v })} readOnly={readOnly} onActivate={onActivate} />
      </div>
    </div>
  );
}
