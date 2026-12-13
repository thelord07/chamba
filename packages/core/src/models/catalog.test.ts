import { describe, expect, it } from 'vitest';
import { EFFORT_LEVELS } from '../config/roles.js';
import {
  getModel,
  MODEL_CATALOG,
  type ModelInfo,
  modelCaveat,
  modelsByProvider,
  resolveEffort,
} from './catalog.js';

function mustGet(id: string): ModelInfo {
  const model = getModel(id);
  if (!model) throw new Error(`expected model ${id} in catalog`);
  return model;
}

describe('model catalog', () => {
  it('has unique ids', () => {
    const ids = MODEL_CATALOG.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('maps every effort level for every model', () => {
    for (const model of MODEL_CATALOG) {
      for (const effort of EFFORT_LEVELS) {
        expect(model.effortMap).toHaveProperty(effort);
      }
    }
  });

  it('maps extreme to max for Anthropic and xhigh for OpenAI', () => {
    expect(resolveEffort(mustGet('claude-opus-4-8'), 'extreme')).toBe('max');
    expect(resolveEffort(mustGet('gpt-5.5'), 'extreme')).toBe('xhigh');
  });

  it('returns null effort for Ollama models', () => {
    expect(resolveEffort(mustGet('deepseek-r1:7b'), 'high')).toBeNull();
  });

  it('exposes Fable 5 as an opt-in premium model, not the default', () => {
    // Opus 5.5 is first so it's the visual/default entry (the recommended reasoning model).
    expect(MODEL_CATALOG[0]?.id).toBe('claude-opus-5-5');
    const fable = mustGet('claude-fable-5');
    expect(fable.provider).toBe('anthropic');
    expect(fable.requires_data_retention).toBe(true);
    // Reuses ANTHROPIC_EFFORT, so extreme still maps to max (never xhigh here).
    expect(resolveEffort(fable, 'extreme')).toBe('max');
  });

  it('reports adoption caveats only for gated models', () => {
    const caveat = modelCaveat(mustGet('claude-fable-5'));
    expect(caveat).toContain('data retention');
    expect(modelCaveat(mustGet('claude-opus-4-8'))).toBeUndefined();
  });

  it('includes the 5.5 / 5.1 generation so configs naming them validate', () => {
    for (const id of ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-1']) {
      expect(mustGet(id).provider).toBe('anthropic');
      expect(resolveEffort(mustGet(id), 'extreme')).toBe('max');
    }
    // Fable 5.1 carries the same premium caveats as Fable 5; Opus/Sonnet 5.5 carry none.
    expect(modelCaveat(mustGet('claude-fable-5-1'))).toContain('data retention');
    expect(modelCaveat(mustGet('claude-opus-5-5'))).toBeUndefined();
    expect(modelCaveat(mustGet('claude-sonnet-5-5'))).toBeUndefined();
  });

  it('includes Haiku 5.5 with Anthropic effort levels and its tiered price (CHAMBA-030)', () => {
    const haiku = mustGet('claude-haiku-5-5');
    expect(haiku.provider).toBe('anthropic');
    expect(resolveEffort(haiku, 'low')).toBe('low');
    expect(resolveEffort(haiku, 'extreme')).toBe('max');
    expect(haiku.description).toContain('$0.10/$0.50');
    expect(haiku.description).toContain('$0.50/$2.50');
    // A cheap model carries no adoption caveat (pricing_note is for premium tiers).
    expect(modelCaveat(haiku)).toBeUndefined();
  });

  it('marks the 5.5 models as defaults and the 5 / 4.5 models as the previous generation', () => {
    for (const id of ['claude-opus-5-5', 'claude-sonnet-5-5']) {
      expect(mustGet(id).description).not.toMatch(/not a default/i);
    }
    for (const id of ['claude-opus-5', 'claude-sonnet-5', 'claude-haiku-4-5']) {
      expect(mustGet(id).description).toMatch(/previous-gen/i);
    }
  });

  it('declares Haiku 4.5 without effort levels (Haiku 5.5 is the first with them, CHAMBA-031)', () => {
    const haiku45 = mustGet('claude-haiku-4-5');
    for (const effort of EFFORT_LEVELS) {
      expect(resolveEffort(haiku45, effort), effort).toBeNull();
    }
    expect(resolveEffort(mustGet('claude-haiku-5-5'), 'low')).toBe('low');
  });

  it('looks up by id and by provider', () => {
    expect(getModel('claude-haiku-4-5')?.provider).toBe('anthropic');
    expect(getModel('nope')).toBeUndefined();
    expect(modelsByProvider('ollama').length).toBeGreaterThanOrEqual(3);
    expect(modelsByProvider('anthropic').every((m) => m.provider === 'anthropic')).toBe(true);
  });
});
