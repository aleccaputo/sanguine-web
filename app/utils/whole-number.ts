/**
 * What a number field's text means while it is being typed: the whole number
 * it holds, capped at `max`, or null when there is nothing usable yet (empty,
 * a lone minus sign, a decimal, or below `min`). Null means "keep the previous
 * value", so a field can be cleared and retyped without snapping back.
 */
export const parseWholeNumber = (
  raw: string,
  min: number,
  max: number,
): number | null => {
  if (raw.trim() === '') {
    return null;
  }
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= min
    ? Math.min(parsed, max)
    : null;
};
