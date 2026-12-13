import {
  type AgentConfig,
  type AgentRole,
  type Effort,
  getModel,
  modelCaveat,
  resolveEffort,
} from '@chamba/core';

/**
 * Which shipped subagent asset file maps to which config role. These subagents
 * exist as files; the remaining roles (orchestrator, summarizer) are reachable via
 * `chamba_get_agent_config` and the `chamba-config` CLI, not as `~/.claude/agents/*.md`.
 * The orchestrator is the main session. `researcher` is shipped as `diagnostician.md`.
 */
export const AGENT_ROLE_BY_FILE: Record<string, AgentRole> = {
  'planner.md': 'planner',
  'implementer.md': 'implementer',
  'reviewer.md': 'reviewer',
  'tester.md': 'tester',
  'qa.md': 'qa',
  // The read-only /triage investigator reuses the researcher tier (investigate + synthesize).
  'diagnostician.md': 'researcher',
};

/**
 * The subagent frontmatter is always consumed by Claude Code, which always runs
 * an Anthropic model — so effort is emitted in Claude Code's vocabulary
 * (low|medium|high|xhigh|max), with chamba's abstract `extreme` becoming `max`.
 */
const CLAUDE_CODE_EFFORT: Record<Effort, string> = {
  low: 'low',
  medium: 'medium',
  high: 'high',
  extreme: 'max',
};

export interface ParsedAgent {
  name: string;
  description: string;
  body: string;
}

/** Split a subagent asset file into its name, description and prompt body. */
export function parseAgentMarkdown(text: string): ParsedAgent {
  const fm = text.match(/^---\n([\s\S]*?)\n---\n?/);
  const meta: Record<string, string> = {};
  if (fm?.[1]) {
    for (const line of fm[1].split('\n')) {
      const m = line.match(/^(\w+):\s*(.*)$/);
      if (m?.[1]) meta[m[1]] = (m[2] ?? '').trim();
    }
  }
  const body = fm ? text.slice(fm[0].length) : text;
  return {
    name: meta.name ?? '',
    description: meta.description ?? '',
    body: body.trim(),
  };
}

/**
 * Render a subagent `.md` with `model` + `effort` injected from the config.
 * If the configured model is not an Anthropic model, Claude Code cannot run it,
 * so `model:` is omitted (the subagent inherits the session model) and a comment
 * records why. `effort` is emitted in Claude Code vocabulary — except for an
 * Anthropic model with no effort levels (Claude Haiku 4.5, CHAMBA-031), where it
 * is omitted rather than sending a value the model doesn't understand.
 */
export function renderAgentMarkdown(parsed: ParsedAgent, cfg: AgentConfig): string {
  const model = getModel(cfg.model);
  const isAnthropic = model?.provider === 'anthropic';
  const effort = CLAUDE_CODE_EFFORT[cfg.effort];

  const caveat = model ? modelCaveat(model) : undefined;
  const lines = ['---', `name: ${parsed.name}`, `description: ${parsed.description}`];
  if (isAnthropic) {
    lines.push(`model: ${cfg.model}`);
    if (caveat) lines.push(`# ${cfg.model}: ${caveat}`);
  } else {
    lines.push(
      `# requested model '${cfg.model}' is not an Anthropic model; Claude Code uses the session model (inherit)`,
    );
  }
  if (isAnthropic && model && resolveEffort(model, cfg.effort) === null) {
    lines.push(`# ${cfg.model} has no effort levels; effort '${cfg.effort}' omitted`);
  } else {
    lines.push(`effort: ${effort}`);
  }
  lines.push('---');

  return `${lines.join('\n')}\n\n${parsed.body}\n`;
}
