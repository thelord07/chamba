/**
 * tasks/task-store.test.ts — CHAMBA-026 (H/T-P12)
 *
 * Español neutro: `validateTaskNotePath` es el único helper de este archivo
 * que devuelve un mensaje exportable sin montar todo el server MCP — el
 * mensaje de integridad ("editado a mano…") se cubre a nivel de tool en
 * tools/task.test.ts (test "N1: a hand-edit … blocks close", que también
 * comprueba la ausencia de voseo sobre ese mensaje).
 */

import { describe, expect, it } from 'vitest';
import { validateTaskNotePath } from './task-store.js';

/**
 * CHAMBA-026 (ronda de arreglos): ya no es una lista negra de palabras puntuales
 * (se queda corta ante cualquier imperativo voseante nuevo, p. ej. "revertí", que
 * no estaba en la lista anterior). Es un patrón general — palabra terminada en
 * á/é/í acentuada, la terminación del imperativo voseante rioplatense — con una
 * lista blanca explícita de palabras españolas legítimas que terminan así sin ser
 * voseo.
 */
const VOSEO_WHITELIST = new Set([
  'está',
  'también',
  'aquí',
  'así',
  'más',
  'qué',
  'allí',
  'ahí',
  'café',
]);
function hasVoseoImperative(text: string): boolean {
  const words = text.toLowerCase().match(/[a-záéíóúñ]+/gu) ?? [];
  return words.some((w) => /[áéí]$/.test(w) && !VOSEO_WHITELIST.has(w));
}

describe('validateTaskNotePath — español neutro (CHAMBA-026 H)', () => {
  it('an invalid workItem id (Windows-reserved device name) reports the error without voseo', () => {
    // normalizeWorkItemId('CON') -> 'con' -> 'tareas/con.md' -> stem 'con'
    // matches the Windows-reserved-device-name check in isInvalidPath.
    const result = validateTaskNotePath('CON');
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected invalid path');
    expect(result.error).toContain('usa solo caracteres alfanuméricos');
    expect(hasVoseoImperative(result.error)).toBe(false);
  });

  it('hasVoseoImperative discriminates: catches "revertí", not whitelisted words', () => {
    expect(hasVoseoImperative('o revierte la edición manual')).toBe(false);
    expect(hasVoseoImperative('o revertí la edición manual')).toBe(true);
    expect(hasVoseoImperative('esto ya está bien, aquí también así, qué más')).toBe(false);
  });
});
