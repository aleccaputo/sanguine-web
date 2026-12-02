import { useState } from 'react';
import { Input, InputProps } from '~/components/input';
import { parseWholeNumber } from '~/utils/whole-number';

interface IWholeNumberInputProps
  extends Omit<InputProps, 'value' | 'onChange' | 'type' | 'min' | 'max'> {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

/**
 * A number field bound to a number in state. Binding the input straight to
 * the number makes it impossible to clear: an empty field parses back to the
 * minimum, so "0" reappears and typing 5 gives "05". This keeps the text being
 * typed separately and only reports a value once the text is a usable number;
 * leaving the field snaps it back to the last good value.
 */
export function WholeNumberInput({
  value,
  min,
  max,
  onChange,
  ...props
}: IWholeNumberInputProps) {
  // The text mid-edit; null when the field is just showing `value`
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <Input
      {...props}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={draft ?? String(value)}
      // Typing replaces the old number instead of appending to it
      onFocus={e => e.target.select()}
      onChange={e => {
        setDraft(e.target.value);
        const parsed = parseWholeNumber(e.target.value, min, max);
        if (parsed !== null) {
          onChange(parsed);
        }
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
