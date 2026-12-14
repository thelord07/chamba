import { z } from 'zod';
import { getModel } from '../models/catalog.js';
import {
  AGENT_ROLES,
  type AgentRole,
  EFFORT_LEVELS,
  type Effort,
  REASONING_PRIORITIES,
  type ReasoningPriority,
} from './roles.js';

export const effortSchema = z.enum([...EFFORT_LEVELS] as [Effort, ...Effort[]]);
export const reasoningPrioritySchema = z.enum([...REASONING_PRIORITIES] as [
  ReasoningPriority,
  ...ReasoningPriority[],
]);
export const roleSchema = z.enum([...AGENT_ROLES] as [AgentRole, ...AgentRole[]]);

/** A model id that must exist in the catalog. */
export const modelSchema = z.string().refine(
  (id) => getModel(id) !== undefined,
  (id) => ({
    message: `unknown model '${id}'; run the config 'models' command to list valid model ids`,
  }),
);

export const agentConfigSchema = z.object({
  model: modelSchema,
  effort: effortSchema,
  reasoning_priority: reasoningPrioritySchema,
});

export const partialAgentConfigSchema = agentConfigSchema.partial();

/** A relative, traversal-free path component (no `..`, not absolute). */
const safePathSchema = z.string().refine((s) => !s.includes('..') && !s.startsWith('/'), {
  message: 'must be a relative path without ".."',
});

/** A valid environment-variable name (used as a `z.record` key). */
const envKeySchema = z
  .string()
  .min(1)
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'must be a valid env var name');

/** A repo name as it appears in `Workspace.projects[].name` (CHAMBA-022, N11). */
const repoNameSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, 'invalid repo name');

/**
 * A `verify` command for `chamba_task action='verify'` (CHAMBA-022, D-4/O7).
 * `command` is the bare executable — never a shell string: no whitespace, no
 * shell metacharacters. Args go in `args` as a plain array; chamba never
 * parses a string into argv (that's where injection is born).
 */
export const verifyCommandSchema = z
  .object({
    // Doubles as the evidence filename (`tests-<name>.md`) — restricted to
    // chars valid on all three OSes.
    name: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/, 'must be lowercase kebab-case'),
    command: z
      .string()
      .min(1)
      .refine((s) => !/[\s;&|`$(){}<>"'*?~[\]!]/.test(s), {
        message: 'el comando no puede tener espacios ni metacaracteres; separá los args en `args`',
      }),
    args: z.array(z.string()).max(32).default([]),
    cwd: safePathSchema.optional(),
    timeoutSec: z.number().int().min(1).max(1800).default(600),
    /** Escape hatch (O7): extra env vars on top of the allowlist. */
    env: z.record(envKeySchema, z.string()).optional(),
    /** Opt-in (O7): inherit the full parent env instead of the allowlist. */
    inheritEnv: z.boolean().default(false),
  })
  .strict();

export type VerifyCommandConfig = z.infer<typeof verifyCommandSchema>;

/** One `repos.<repo>` entry: the repo's `verify` commands. */
const repoEntrySchema = z.object({ verify: z.array(verifyCommandSchema).max(10) }).strict();

/** The `worktrees` block of a config file (all fields optional). */
export const worktreeConfigSchema = z
  .object({
    layout: z.enum(['sibling', 'nested']).optional(),
    root: safePathSchema.optional(),
    branchPrefix: z
      .string()
      .refine((s) => !s.includes('..') && !/\s/.test(s), {
        message: 'branchPrefix must have no spaces and no ".."',
      })
      .optional(),
    baseBranch: z
      .union([z.string().min(1), z.record(z.string().min(1), z.string().min(1))])
      .optional(),
    copyEnvFiles: z.boolean().optional(),
    envPruneDirs: z.array(z.string()).optional(),
    editorWorkspace: z.enum(['code-workspace']).nullable().optional(),
    repos: z.array(z.string()).nullable().optional(),
    command: z.string().nullable().optional(),
    maxParallel: z.number().int().positive().nullable().optional(),
    perWorkerMemMB: z.number().int().positive().nullable().optional(),
    ports: z
      .object({
        enabled: z.boolean().optional(),
        base: z.number().int().min(1).max(65535).optional(),
        step: z.number().int().positive().max(10000).optional(),
        envKey: z
          .string()
          .min(1)
          .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'envKey must be a valid env var name')
          .optional(),
      })
      .strict()
      .nullable()
      .optional(),
    overlap: z.object({ failOnOverlap: z.boolean().optional() }).strict().optional(),
  })
  .strict();

/** The `vault` block of a config file. */
const vaultConfigSchema = z.object({ syncEvidence: z.boolean().default(false) }).strict();

/**
 * The `domi` block (CHAMBA-028): whether chamba sends its clarification
 * questions and a close notice to Cowork through domi. Everything is off by
 * default; nothing here is a secret (the trigger id lives in `.domi/config.json`).
 */
export const domiConfigSchema = z
  .object({
    /** Send the clarification gate's questions to Cowork. */
    questions: z.boolean().default(false),
    /** Send Cowork a notice (paths only) after `chamba_task close`. */
    closeNotice: z.boolean().default(false),
    /** Minutes to wait for Cowork before showing the normal console dialog. */
    questionTimeoutMin: z.number().int().min(1).max(240).default(15),
    /** Ask Cowork's opinion on approvals only the user can give (opinion only, never a decision). */
    adviseOnApprovals: z.boolean().default(false),
  })
  .strict();

export type DomiConfig = z.infer<typeof domiConfigSchema>;

/** The `domi` block with every default applied (all off, 15 min). */
export const DEFAULT_DOMI_CONFIG: DomiConfig = domiConfigSchema.parse({});

/**
 * What a config file on disk may contain. `defaults`/`overrides` are optional
 * and partial per role; `worktrees` is the optional multi-repo worktree policy.
 * Unknown roles, unknown models and unknown keys are rejected with clear messages.
 */
export const configFileSchema = z
  .object({
    version: z.literal(1),
    defaults: z.record(roleSchema, partialAgentConfigSchema).optional(),
    overrides: z.record(roleSchema, partialAgentConfigSchema).optional(),
    worktrees: worktreeConfigSchema.optional(),
    /** Per-repo `verify` commands for `chamba_task` (CHAMBA-022). */
    repos: z.record(repoNameSchema, repoEntrySchema).optional(),
    /**
     * Vault-wide sync policy (CHAMBA-022, O1 — owner decision). Default
     * `syncEvidence: false`: images under a task's evidence subtree
     * (`tareas/<id>/evidencia/...`) are excluded from
     * `chamba_vault_sync`/autosync; `report.md`/`tests-*.md` always sync.
     * Setting it `true` opts into syncing the images too.
     */
    vault: vaultConfigSchema.optional(),
    /** CHAMBA-028: questions and close notice through domi (all off by default). */
    domi: domiConfigSchema.optional(),
  })
  .strict();

export type ConfigFile = z.infer<typeof configFileSchema>;

export type ParseResult = { ok: true; value: ConfigFile } | { ok: false; error: string };

/** One part of a config layer that failed validation and was left out. */
export interface ConfigDrop {
  /** Where the part lives, e.g. `overrides.implementer` or `repos.domi`. */
  path: string;
  /** Why it was left out (zod messages, joined). */
  message: string;
}

/**
 * Result of reading one config layer part by part (CHAMBA-030).
 * - `applied`: everything validated.
 * - `partial`: some roles / repos / blocks failed and were dropped (`dropped`);
 *   the rest of the layer applies.
 * - `invalid`: nothing trustworthy to read (not an object, bad `version`,
 *   unknown top-level key, or a section that is not an object).
 */
export type ConfigLayerParseResult =
  | { status: 'applied' | 'partial'; file: ConfigFile; dropped: ConfigDrop[] }
  | { status: 'invalid'; error: string };

const sectionRecordSchema = z.record(z.string(), z.unknown());

/** Top-level shape only: which keys exist, `version`, and that sections are objects. */
const configShellSchema = z
  .object({
    version: z.literal(1),
    defaults: sectionRecordSchema.optional(),
    overrides: sectionRecordSchema.optional(),
    worktrees: z.unknown().optional(),
    repos: sectionRecordSchema.optional(),
    vault: z.unknown().optional(),
    domi: z.unknown().optional(),
  })
  .strict();

function formatIssues(issues: z.ZodIssue[]): string {
  return issues
    .map((i) => (i.path.length > 0 ? `${i.path.join('.')}: ${i.message}` : i.message))
    .join('; ');
}

/**
 * Validate a config layer part by part (CHAMBA-030). A broken role, repo,
 * `worktrees`, `vault` or `domi` block is dropped on its own and reported in
 * `dropped`; the rest of the file still applies. Never throws.
 *
 * Writes keep using the strict `parseChambaConfig`: a file chamba writes must
 * validate as a whole.
 */
export function parseChambaConfigLayer(raw: unknown): ConfigLayerParseResult {
  const shell = configShellSchema.safeParse(raw);
  if (!shell.success) {
    const error = shell.error.issues
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('; ');
    return { status: 'invalid', error };
  }
  const layer = shell.data;
  const dropped: ConfigDrop[] = [];
  const kept: Record<string, unknown> = { version: 1 };

  for (const section of ['defaults', 'overrides'] as const) {
    const entries = layer[section];
    if (entries === undefined) continue;
    const out: Record<string, unknown> = {};
    for (const [role, patch] of Object.entries(entries)) {
      const path = `${section}.${role}`;
      if (!roleSchema.safeParse(role).success) {
        dropped.push({
          path,
          message: `unknown role '${role}'; valid roles: ${AGENT_ROLES.join(', ')}`,
        });
        continue;
      }
      const parsed = partialAgentConfigSchema.safeParse(patch);
      if (parsed.success) out[role] = parsed.data;
      else dropped.push({ path, message: formatIssues(parsed.error.issues) });
    }
    kept[section] = out;
  }

  if (layer.repos !== undefined) {
    const out: Record<string, unknown> = {};
    for (const [repo, entry] of Object.entries(layer.repos)) {
      const path = `repos.${repo}`;
      const name = repoNameSchema.safeParse(repo);
      if (!name.success) {
        dropped.push({ path, message: formatIssues(name.error.issues) });
        continue;
      }
      const parsed = repoEntrySchema.safeParse(entry);
      if (parsed.success) out[repo] = parsed.data;
      else dropped.push({ path, message: formatIssues(parsed.error.issues) });
    }
    kept.repos = out;
  }

  for (const [block, schema] of [
    ['worktrees', worktreeConfigSchema],
    ['vault', vaultConfigSchema],
    ['domi', domiConfigSchema],
  ] as const) {
    const value = layer[block];
    if (value === undefined) continue;
    const parsed = schema.safeParse(value);
    if (parsed.success) kept[block] = parsed.data;
    else dropped.push({ path: block, message: formatIssues(parsed.error.issues) });
  }

  // Everything kept already validated; this pass only fills zod defaults.
  const final = configFileSchema.safeParse(kept);
  if (!final.success) {
    return { status: 'invalid', error: formatIssues(final.error.issues) };
  }
  return { status: dropped.length > 0 ? 'partial' : 'applied', file: final.data, dropped };
}

/** Validate raw (parsed-JSON) data as a chamba config file. */
export function parseChambaConfig(raw: unknown): ParseResult {
  const result = configFileSchema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  const error = result.error.issues
    .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('; ');
  return { ok: false, error };
}
