import { describe, expect, it } from 'vitest';
import { formatElapsed } from './elapsed.js';

describe('formatElapsed', () => {
  it('formats zero', () => {
    expect(formatElapsed(0)).toBe('0s');
  });

  it('formats under a minute as seconds', () => {
    expect(formatElapsed(42_000)).toBe('42s');
  });

  it('formats under an hour as minutes + seconds', () => {
    expect(formatElapsed(724_000)).toBe('12m 04s');
  });

  it('formats an hour or more as hours + minutes', () => {
    expect(formatElapsed(7_620_000)).toBe('2h 07m');
  });

  it('clamps negative values to 0 instead of going negative', () => {
    expect(formatElapsed(-5000)).toBe('0s');
  });

  it('never produces NaN', () => {
    expect(formatElapsed(Number.NaN)).toBe('0s');
  });
});
