import { describe, expect, it } from 'vitest';
import { FakeProcess, type ProcessHandler } from '../testing/fake-process.js';
import { MemoryFilesystem } from '../testing/memory-filesystem.js';
import { type DoctorInput, renderDoctorReport, runDoctor } from './doctor.js';

const gitOk: ProcessHandler = (cmd, args) => {
  if (cmd !== 'git') return {};
  if (args[0] === '--version') return { stdout: 'git version 2.43.0' };
  if (args[0] === 'rev-parse') return { stdout: 'true\n' };
  if (args[0] === 'worktree') {
    return { stdout: 'worktree /proj\nHEAD abc123\nbranch refs/heads/main\n' };
  }
  return {};
};

function input(over: Partial<DoctorInput> = {}, handler: ProcessHandler = gitOk): DoctorInput {
  return {
    fs: new MemoryFilesystem({
      '/vault/.obsidian/app.json': '{}',
      '/vault/note.md': '# note\n',
      '/proj/.chamba/workspace.md': '# Workspace\n',
    }),
    process: new FakeProcess(handler),
    cwd: '/proj',
    homedir: '/home/test',
    obsidianVaultPath: '/vault',
    obsidianSearchRoots: [],
    nodeVersion: 'v22.3.0',
    resources: { totalMemBytes: 16 * 1024 ** 3, freeMemBytes: 8 * 1024 ** 3, cpus: 8, loadAvg1: 0 },
    ...over,
  };
}

function byId(checks: { id: string }[], id: string) {
  const c = checks.find((x) => x.id === id);
  if (!c) throw new Error(`no check ${id}`);
  return c as { id: string; status: string; detail: string; hint?: string };
}

describe('runDoctor', () => {
  it('reports healthy when everything is in place', async () => {
    const report = await runDoctor(input());
    expect(report.healthy).toBe(true);
    expect(report.fail).toBe(0);
    expect(byId(report.checks, 'node').status).toBe('ok');
    expect(byId(report.checks, 'system').status).toBe('ok');
    expect(byId(report.checks, 'system').detail).toContain('parallel');
    expect(byId(report.checks, 'git').status).toBe('ok');
    expect(byId(report.checks, 'git-repo').status).toBe('ok');
    expect(byId(report.checks, 'workspace').status).toBe('ok');
    expect(byId(report.checks, 'config').status).toBe('ok');
    expect(byId(report.checks, 'vault').status).toBe('ok');
    expect(byId(report.checks, 'logs').status).toBe('ok');
    // worktrees check only runs inside a git repo
    expect(byId(report.checks, 'worktrees').detail).toContain('main only');
  });

  it('fails on Node older than 22', async () => {
    const report = await runDoctor(input({ nodeVersion: 'v20.11.0' }));
    expect(byId(report.checks, 'node').status).toBe('fail');
    expect(report.healthy).toBe(false);
  });

  it('warns (not fails) on an unreadable Node version', async () => {
    const report = await runDoctor(input({ nodeVersion: undefined }));
    expect(byId(report.checks, 'node').status).toBe('warn');
  });

  it('fails when git is not on PATH', async () => {
    const noGit: ProcessHandler = (cmd, args) => {
      if (cmd === 'git' && args[0] === '--version') return { exitCode: 127 };
      return gitOk(cmd, args);
    };
    const report = await runDoctor(input({}, noGit));
    expect(byId(report.checks, 'git').status).toBe('fail');
    expect(report.healthy).toBe(false);
  });

  it('warns and skips worktrees outside a git repo', async () => {
    const notRepo: ProcessHandler = (cmd, args) => {
      if (cmd === 'git' && args[0] === 'rev-parse') return { stdout: '', exitCode: 128 };
      return gitOk(cmd, args);
    };
    const report = await runDoctor(input({}, notRepo));
    expect(byId(report.checks, 'git-repo').status).toBe('warn');
    expect(report.checks.find((c) => c.id === 'worktrees')).toBeUndefined();
    expect(report.healthy).toBe(true); // warn does not break healthy
  });

  it('treats a multi-repo container as ok, not a false-positive warn', async () => {
    const notRepo: ProcessHandler = (cmd, args) => {
      if (cmd === 'git' && args[0] === 'rev-parse') return { stdout: '', exitCode: 128 };
      return gitOk(cmd, args);
    };
    const fs = new MemoryFilesystem({
      '/proj/.chamba/workspace.md': '# Workspace\n',
      '/proj/api/.git/config': '',
      '/proj/web/.git/config': '',
    });
    const report = await runDoctor(input({ fs }, notRepo));
    const repo = byId(report.checks, 'git-repo');
    expect(repo.status).toBe('ok');
    expect(repo.detail).toContain('multi-repo workspace');
    expect(repo.detail).toContain('2 git repos');
    // the worktree list is meaningless on the container → skipped
    expect(report.checks.find((c) => c.id === 'worktrees')).toBeUndefined();
    expect(report.healthy).toBe(true);
  });

  it('warns when the vault lives inside a git repo (notes could be committed)', async () => {
    const fs = new MemoryFilesystem({
      '/proj/.git/HEAD': 'ref: refs/heads/main\n',
      '/proj/.chamba/workspace.md': '# Workspace\n',
      '/proj/notes/.obsidian/app.json': '{}',
      '/proj/notes/n.md': '# n\n',
    });
    const report = await runDoctor(input({ fs, obsidianVaultPath: '/proj/notes' }));
    const vault = byId(report.checks, 'vault');
    expect(vault.status).toBe('warn');
    expect(vault.detail).toContain('inside a git repo');
    expect(report.healthy).toBe(true); // warn doesn't break healthy
  });

  it('stays ok when an in-repo vault has its artifacts gitignored', async () => {
    const fs = new MemoryFilesystem({
      '/proj/.git/HEAD': 'ref: refs/heads/main\n',
      // anchored patterns at the repo root (like chamba's own .gitignore)
      '/proj/.gitignore':
        '/.obsidian/\n/Workspace overview.md\n/proyectos/\n/plans/\n/.chamba/memory/\n',
      '/proj/.chamba/workspace.md': '# Workspace\n',
      '/proj/notes/.obsidian/app.json': '{}',
    });
    const report = await runDoctor(input({ fs, obsidianVaultPath: '/proj/notes' }));
    const vault = byId(report.checks, 'vault');
    expect(vault.status).toBe('ok');
    expect(vault.detail).toContain('gitignored');
  });

  it('warns when chamba is registered inconsistently across MCP configs', async () => {
    const fs = new MemoryFilesystem({
      '/proj/.chamba/workspace.md': '# Workspace\n',
      // global launches via npx with no vault; project uses the binary + a vault
      '/home/test/.claude.json': JSON.stringify({
        mcpServers: { chamba: { command: 'npx', args: ['-y', '@chamba/mcp'] } },
      }),
      '/proj/.mcp.json': JSON.stringify({
        mcpServers: {
          chamba: { command: 'chamba-mcp', env: { CHAMBA_OBSIDIAN_VAULT_PATH: '/vault' } },
        },
      }),
    });
    const report = await runDoctor(input({ fs }));
    const mcp = byId(report.checks, 'mcp');
    expect(mcp.status).toBe('warn');
    expect(mcp.detail).toContain('2 configs');
    expect(report.healthy).toBe(true); // warn doesn't break healthy
  });

  it('is ok with a single chamba registration', async () => {
    const fs = new MemoryFilesystem({
      '/proj/.chamba/workspace.md': '# Workspace\n',
      '/proj/.mcp.json': JSON.stringify({ mcpServers: { chamba: { command: 'chamba-mcp' } } }),
    });
    const report = await runDoctor(input({ fs }));
    const mcp = byId(report.checks, 'mcp');
    expect(mcp.status).toBe('ok');
    expect(mcp.detail).toContain('chamba-mcp');
  });

  it('stays ok when the same chamba registration appears in two configs', async () => {
    const entry = { mcpServers: { chamba: { command: 'npx', args: ['-y', '@chamba/mcp'] } } };
    const fs = new MemoryFilesystem({
      '/proj/.chamba/workspace.md': '# Workspace\n',
      '/home/test/.claude.json': JSON.stringify(entry),
      '/proj/.mcp.json': JSON.stringify(entry),
    });
    const report = await runDoctor(input({ fs }));
    expect(byId(report.checks, 'mcp').status).toBe('ok');
  });

  it('warns when the workspace file and vault are missing', async () => {
    const report = await runDoctor(
      input({ fs: new MemoryFilesystem({}), obsidianVaultPath: undefined }),
    );
    expect(byId(report.checks, 'workspace').status).toBe('warn');
    expect(byId(report.checks, 'vault').status).toBe('warn');
    expect(report.healthy).toBe(true);
  });

  it('warns on an invalid config file', async () => {
    const fs = new MemoryFilesystem({
      '/proj/.chamba/workspace.md': '# Workspace\n',
      '/proj/.chamba/config.json': '{ not valid json',
    });
    const report = await runDoctor(input({ fs }));
    const cfg = byId(report.checks, 'config');
    expect(cfg.status).toBe('warn');
    expect(cfg.detail).toContain('invalid config');
  });

  it('warns on a partial config and names what was dropped (CHAMBA-030)', async () => {
    const fs = new MemoryFilesystem({
      '/proj/.chamba/workspace.md': '# Workspace\n',
      '/proj/.chamba/config.json': JSON.stringify({
        version: 1,
        overrides: {
          implementer: { model: 'claude-sonnet-4-8' },
          tester: { effort: 'low' },
        },
      }),
    });
    const report = await runDoctor(input({ fs }));
    const cfg = byId(report.checks, 'config');
    expect(cfg.status).toBe('warn');
    expect(cfg.detail).toContain('partial config at /proj/.chamba/config.json');
    expect(cfg.detail).toContain("overrides.implementer: model: unknown model 'claude-sonnet-4-8'");
    expect(cfg.hint).toContain('rest of the file still applies');
  });

  it('renders a report with icons and a summary footer', async () => {
    const text = renderDoctorReport(await runDoctor(input()));
    expect(text).toContain('chamba doctor');
    expect(text).toMatch(/[✓⚠✗]/u);
    expect(text).toMatch(/\d+ ok · \d+ warn · \d+ fail/u);
  });

  // N1: CHAMBA_WORKSPACE_ROOT edge cases
  it('N1 — CHAMBA_WORKSPACE_ROOT points to non-existent dir → parche check warns', async () => {
    const fs = new MemoryFilesystem({
      '/vault/.obsidian/app.json': '{}',
      '/proj/.chamba/workspace.md': '# Workspace\n',
    });
    // /nonexistent does not exist in the MemoryFilesystem
    const report = await runDoctor(
      input({ fs, workspaceRoot: '/nonexistent', workspaceRootSource: 'env' }),
    );
    const parche = byId(report.checks, 'parche');
    expect(parche.status).toBe('warn');
    expect(parche.detail).toContain('CHAMBA_WORKSPACE_ROOT');
    expect(parche.detail).toContain('no existe');
    expect(parche.detail).toContain('/nonexistent');
  });

  it('N1 — CHAMBA_WORKSPACE_ROOT exists but has no workspace.md → parche check warns', async () => {
    const fs = new MemoryFilesystem({
      '/vault/.obsidian/app.json': '{}',
      '/proj/.chamba/workspace.md': '# Workspace\n',
      '/nomarker/somefile.txt': 'hello',
    });
    const report = await runDoctor(
      input({ fs, workspaceRoot: '/nomarker', workspaceRootSource: 'env' }),
    );
    const parche = byId(report.checks, 'parche');
    expect(parche.status).toBe('warn');
    expect(parche.detail).toContain('CHAMBA_WORKSPACE_ROOT');
    expect(parche.detail).toContain('workspace.md');
    expect(parche.detail).toContain('/nomarker');
  });
});

describe('CHAMBA-021 S14: vault-governance check', () => {
  it('a propuesto note 31 days old ⇒ warn with the path', async () => {
    const fs = new MemoryFilesystem({
      '/vault/.obsidian/app.json': '{}',
      '/vault/notas/old.md':
        '---\ntitle: Vieja\nestado: propuesto\nwritten_at: 2025-12-01T00:00:00.000Z\n---\nCuerpo.\n',
      '/proj/.chamba/workspace.md': '# Workspace\n',
    });
    const report = await runDoctor(input({ fs, now: '2026-01-05T00:00:00.000Z' }));
    const gov = byId(report.checks, 'vault-governance');
    expect(gov.status).toBe('warn');
    expect(gov.detail).toContain('notas/old.md');
  });

  it('a propuesto note 29 days old ⇒ ok', async () => {
    const fs = new MemoryFilesystem({
      '/vault/.obsidian/app.json': '{}',
      '/vault/notas/fresh.md':
        '---\ntitle: Fresca\nestado: propuesto\nwritten_at: 2026-01-01T00:00:00.000Z\n---\nCuerpo.\n',
      '/proj/.chamba/workspace.md': '# Workspace\n',
    });
    const report = await runDoctor(input({ fs, now: '2026-01-30T00:00:00.000Z' }));
    const gov = byId(report.checks, 'vault-governance');
    expect(gov.status).toBe('ok');
  });

  it('a propuesto note with no written_at falls back to date', async () => {
    const fs = new MemoryFilesystem({
      '/vault/.obsidian/app.json': '{}',
      '/vault/notas/old.md':
        '---\ntitle: Vieja\nestado: propuesto\ndate: 2025-01-01\n---\nCuerpo.\n',
      '/proj/.chamba/workspace.md': '# Workspace\n',
    });
    const report = await runDoctor(input({ fs, now: '2026-01-05T00:00:00.000Z' }));
    const gov = byId(report.checks, 'vault-governance');
    expect(gov.status).toBe('warn');
  });

  it('a canonical (or estado-absent) old note never appears', async () => {
    const fs = new MemoryFilesystem({
      '/vault/.obsidian/app.json': '{}',
      '/vault/notas/old.md': '---\ntitle: Vieja\ndate: 2020-01-01\n---\nCuerpo.\n',
      '/proj/.chamba/workspace.md': '# Workspace\n',
    });
    const report = await runDoctor(input({ fs, now: '2026-01-05T00:00:00.000Z' }));
    const gov = byId(report.checks, 'vault-governance');
    expect(gov.status).toBe('ok');
    expect(gov.detail).not.toContain('notas/old.md');
  });

  it('no vault connected ⇒ ok, never fails', async () => {
    const report = await runDoctor(
      input({ obsidianVaultPath: undefined, obsidianSearchRoots: [] }),
    );
    const gov = byId(report.checks, 'vault-governance');
    expect(gov.status).toBe('ok');
  });
});
