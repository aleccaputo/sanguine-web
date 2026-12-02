import { describe, expect, it } from 'vitest';
import { parseWholeNumber } from './whole-number';

describe('parseWholeNumber', () => {
  it('reads a whole number in range', () => {
    expect(parseWholeNumber('5', 0, 100)).toBe(5);
    expect(parseWholeNumber('0', 0, 100)).toBe(0);
    // A leading zero left over from the old value is still the number typed
    expect(parseWholeNumber('05', 0, 100)).toBe(5);
  });

  it('has no value yet for an empty or half-typed field', () => {
    expect(parseWholeNumber('', 0, 100)).toBeNull();
    expect(parseWholeNumber('  ', 0, 100)).toBeNull();
    expect(parseWholeNumber('-', 0, 100)).toBeNull();
    expect(parseWholeNumber('1.5', 0, 100)).toBeNull();
    expect(parseWholeNumber('abc', 0, 100)).toBeNull();
  });

  it('ignores a number below the minimum and caps one above the maximum', () => {
    expect(parseWholeNumber('0', 1, 100)).toBeNull();
    expect(parseWholeNumber('-3', 0, 100)).toBeNull();
    expect(parseWholeNumber('5000', 1, 1000)).toBe(1000);
  });
});
