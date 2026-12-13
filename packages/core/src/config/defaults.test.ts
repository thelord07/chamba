import { describe, expect, it } from 'vitest';
import { getModel } from '../models/catalog.js';
import { DEFAULT_CONFIG } from './defaults.js';
import { AGENT_ROLES } from './roles.js';
import { agentConfigSchema } from './schema.js';

describe('DEFAULT_CONFIG', () => {
  it('defines all eight roles', () => {
    for (const role of AGENT_ROLES) {
      expect(DEFAULT_CONFIG.defaults[role]).toBeDefined();
    }
  });

  it('every default passes the agent-config schema', () => {
    for (const role of AGENT_ROLES) {
      expect(agentConfigSchema.safeParse(DEFAULT_CONFIG.defaults[role]).success).toBe(true);
    }
  });

  it('every default model exists in the catalog', () => {
    for (const role of AGENT_ROLES) {
      expect(getModel(DEFAULT_CONFIG.defaults[role].model)).toBeDefined();
    }
  });

  it('uses the documented reparto for the brain and the cheap roles', () => {
    expect(DEFAULT_CONFIG.defaults.planner).toEqual({
      model: 'claude-opus-5-5',
      effort: 'high',
      reasoning_priority: 'thoroughness',
    });
    expect(DEFAULT_CONFIG.defaults.implementer.model).toBe('claude-sonnet-5-5');
    expect(DEFAULT_CONFIG.defaults.summarizer).toEqual({
      model: 'claude-haiku-5-5',
      effort: 'low',
      reasoning_priority: 'speed',
    });
  });

  it('every default model is from the 5.5 generation (CHAMBA-030)', () => {
    for (const role of AGENT_ROLES) {
      expect(DEFAULT_CONFIG.defaults[role].model, role).toMatch(/^claude-(opus|sonnet|haiku)-5-5$/);
    }
  });

  it('keeps the per-role effort levels unchanged by the 5.5 move (CHAMBA-030 A3)', () => {
    const efforts = Object.fromEntries(
      AGENT_ROLES.map((role) => [role, DEFAULT_CONFIG.defaults[role].effort]),
    );
    expect(efforts).toEqual({
      orchestrator: 'high',
      planner: 'high',
      reviewer: 'high',
      implementer: 'medium',
      tester: 'medium',
      qa: 'high',
      summarizer: 'low',
      researcher: 'high',
    });
  });
});
