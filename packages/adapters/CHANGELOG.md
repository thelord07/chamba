# @chamba/adapters

## 1.20.1

### Patch Changes

- @chamba/core@1.20.1

## 1.20.0

### Patch Changes

- Updated dependencies [af163da]
  - @chamba/core@1.20.0

## 1.19.0

### Patch Changes

- Updated dependencies [6ba15c4]
- Updated dependencies [ca6b128]
- Updated dependencies [804ba7a]
  - @chamba/core@1.19.0

## 1.18.0

### Patch Changes

- Updated dependencies [c8b3493]
  - @chamba/core@1.18.0

## 1.17.0

### Minor Changes

- 244345c: CHAMBA-022: ODD paso 2 — tarea viva en el vault y cierre con evidencia real, para que
  "terminado" signifique verificado, no afirmado.

  - **`chamba_task` (`@chamba/mcp`):** nuevo tool — `open` / `update` / `scope_change` /
    `evidence` / `verify` / `close` / `get`. Mantiene `tareas/<work_item>.md` como fuente
    de verdad del ticket (nunca vía `VaultWriter`, reindex explícito solo en `open`/`close`):
    criterios de aceptación con **texto inmutable** (la única vía a `descartado` es
    `scope_change(change='discard')`, que exige `reason` y `requestedByUser: true`),
    checklist, progreso, cambios de alcance y corridas de `verify`. Ruta `trivial` nunca
    tiene documento.
  - **`verify` ejecuta de verdad (`@chamba/core` + `@chamba/adapters`):** nuevo método
    opcional `ProcessPort.run?()` con `spawn` + buffer anillo (200 líneas / 256 KiB,
    el proceso siempre termina) y tree-kill en timeout (POSIX `detached`+`SIGTERM→SIGKILL`,
    Windows `taskkill /T /F`). Los comandos salen de `repos.<nombre>.verify`, leído
    **solo** de `~/.chamba/config.json` y `<raíz-del-workspace>/.chamba/config.json` —
    nunca de un worktree ni de un repo clonado. `command` + `args` como array, nunca un
    string parseado a shell; entorno con **allowlist** por defecto (`cmd.env`/
    `inheritEnv: true` como escape hatch por comando); redacción de secretos sobre la
    salida antes de escribir cualquier evidencia.
  - **Compuerta de cierre:** `chamba_task(action='close')` rechaza cerrar con un AC
    pendiente sin razón, un AC "pasa" sin evidencia, una corrida de verify fallida, un
    repo `risky` sin `verify` configurado, un AC en `falla`, o un AC descartado sin
    registro en el log de cambios de alcance. `partial: true` + `approvedByUser: true`
    exime las primeras cinco reglas (nunca la sexta) y queda registrado en el documento
    con fecha y "cierre parcial aprobado por el usuario". Al cerrar, `chamba_task_metrics`
    prefiere `testsPassed`/`delivered` medidos por `close` sobre lo que el agente declare.
  - **Evidencia de QA:** `chamba_task(action='evidence', kind='qa')` copia con límites
    (2 MB/imagen, 20 MB/run, 200 archivos; el resto se enlaza, nunca se descarta).
    Config nueva `vault.syncEvidence` (default `false`): las imágenes de evidencia solo
    sincronizan al vault compartido si está en `true`, y la primera sincronización bajo
    esa opción avisa una vez que las capturas no se escanean por secretos.
  - **`/ticket` y `/orq` (`@chamba/claude-extras`):** activan la fase `verify`
    (`phase_start verify` → `chamba_task(action='verify')` → `phase_end verify`) y llaman
    `open` tras clasificar, `update` por hito, `close` antes de `chamba_summarize_to_vault`
    (pegando el `closeBlockMarkdown` que devuelve), y nuevo bloque `resume` que reconcilia
    el documento contra `git status`/`git diff --stat` del worktree real. Si chamba
    rechaza el cierre, el prompt no lo rodea: resuelve lo que falta o pide cierre parcial
    con aprobación explícita. Los agentes `implementer`/`tester`/`qa` quedan al tanto de
    que no escriben al vault ni fabrican evidencia — eso es trabajo de `chamba_task`.

  Sin cambios destructivos: `close` no borra nada, la evidencia que excede el presupuesto
  se enlaza en vez de truncarse, y el tree-kill del timeout solo mata el árbol del proceso
  que chamba lanzó.

### Patch Changes

- Updated dependencies [244345c]
  - @chamba/core@1.17.0

## 1.16.0

### Patch Changes

- Updated dependencies [ea30ca1]
  - @chamba/core@1.16.0

## 1.15.1

### Patch Changes

- Updated dependencies [bee3853]
  - @chamba/core@1.15.1

## 1.15.0

### Patch Changes

- Updated dependencies [f719d2a]
  - @chamba/core@1.15.0

## 1.14.0

### Patch Changes

- Updated dependencies [00ccd69]
- Updated dependencies [f8d3097]
  - @chamba/core@1.14.0

## 1.13.0

### Patch Changes

- Updated dependencies [a053b78]
  - @chamba/core@1.13.0

## 1.12.0

### Patch Changes

- Updated dependencies [b1c5799]
  - @chamba/core@1.12.0

## 1.11.0

### Minor Changes

- b5cbb5a: CHAMBA-014: the parche sync survives normal networks. No more `HEAD` per blob: `vault sync` pushes first and uploads only the blobs the server reports missing (422), up to 3 rounds per batch, so 86 new files are 1 push + 86 PUT + 1 push over one reused connection (measured: 100 new files went from 102 TCP connections to 1). `NodeHttp` now runs on `node:http`/`node:https` with keep-alive agents and a 5 s connect timeout (30 s total), and the new `RetryingHttp` retries transient errors (connect timeouts, resets, DNS, 502/503/504, 429 with `Retry-After` capped at 10 s) with full-jitter backoff, 4 attempts; `join` is only retried when the request never left. The caller's abort signal cuts retries at once. Errors now say what happened — `parche: no se pudo conectar a <host> tras <n> intentos (<code>: …)` with the command to re-run — instead of a bare `fetch failed`, in the CLI, the MCP tools, auto-sync and the fatal handler, never including tokens or headers.
- 5bf4cfb: CHAMBA-015: the parche client works on Windows. `vault join/link/sync/resync/unlink` accept absolute Windows paths (`D:\workspace\vault`, `d:/…`, UNC `\\server\share\…`) via new pure local-path helpers in core (wire paths stay POSIX); drive-relative (`C:foo`) and device paths (`\\?\`, `\\.\`) are rejected with a clear error (`unsupported_path`; `unsupported_platform` is kept in the type but never produced). Windows system folders are rejected like on macOS/Linux, and path comparisons are case-insensitive on Windows. `credentials.json` gets a user-only ACL via `icacls` after every write (warning if it fails). Files whose names are invalid on Windows are skipped on pull without ever pushing a delete, retried on each sync and counted in `vault status`; pushing such a name from macOS/Linux warns. CI runs on ubuntu, windows and macOS.

### Patch Changes

- Updated dependencies [b5cbb5a]
- Updated dependencies [5bf4cfb]
  - @chamba/core@1.11.0

## 1.10.0

### Patch Changes

- Updated dependencies [adb366b]
- Updated dependencies [e86acd9]
- Updated dependencies [9af9555]
  - @chamba/core@1.10.0

## 1.9.0

### Minor Changes

- 375d9c6: **PARCHE-009: vault en ruta propia (`--dir`) + adopción segura**

  - `vault join --dir <path>` y `vault link <slug> --dir <path>` permiten usar cualquier carpeta como vault.
  - Gate de adopción universal: cuando la carpeta tiene archivos sincronizables, se muestra un resumen y se requiere `--yes` (o confirmación TTY) antes de subir nada.
  - `pendingAdoption` en el estado bloquea `vault sync`, autosync y la tool `chamba_vault_sync` hasta confirmar.
  - `VaultDirMissingError`: si la carpeta guardada ya no existe, el sync falla con mensaje claro sugiriendo `vault link`.
  - `SYSTEM_DIRS` ampliada (macOS, Linux, Windows) — match exacto, subcarpetas permitidas.
  - `realpath` en `FilesystemPort` (lexical en tests, Node `fs.realpath` en producción con tolerancia ENOENT).
  - `resolveVaultDir` es la única construcción del path default `~/.chamba/vaults/<slug>`.
  - `ensureVaultGitignored` acepta parámetro `extra` para añadir `.chamba-sync/` solo cuando el vault está en un repo.
  - Tool `chamba_vault_join`: nuevos campos `dir?` y `confirmUpload?`; si `in_repo` sin `--allow-in-repo`, devuelve `isError` sugiriendo la CLI.
  - `active-vault.ts`: guard `realpath` evita autosync de dirs abandonados tras `vault link`.
  - README: sección bilingüe "Usar tu propio vault / Use your own vault".

### Patch Changes

- Updated dependencies [375d9c6]
  - @chamba/core@1.9.0

## 1.8.0

### Minor Changes

- 35bebe3: PARCHE-004: cliente de parche — vault join/sync/status/leave (CLI + tools MCP) + sync automático

  - `@chamba/core`: nuevos ports `HttpPort` / `HashPort`; métodos `readBytes` / `writeBytes` / `rename` / `stat` en `FilesystemPort`; `vault-sync/runner` (scanLocal + syncOnce + joinOnce), `vault-sync/credentials`, `vault-sync/state-store`, `vault-sync/server-url`, `vault-sync/parche-client`; `memory/FilesystemMemoryStore` con `opts.dir` configurable; fakes `FakeParche` / `FakeHash` exportados desde `@chamba/core`.
  - `@chamba/adapters`: implementaciones `NodeHttp` / `NodeHash`; extensión de `NodeFilesystem` con `readBytes` / `writeBytes` (atómico, mode 0600) / `rename` / `stat`.
  - `@chamba/mcp`: CLI `vault join|sync|status|leave`; tools MCP `chamba_vault_join` / `chamba_vault_sync` / `chamba_parche_status`; auto-sync no-bloqueante (presupuesto 10 s) en `summarize_to_vault` / `load_context` / `remember` / `recall`; memorias de grupo en `<vault>/memory/` (gate decision 4); pino `redact` para el token; README con sección parche.

### Patch Changes

- Updated dependencies [35bebe3]
  - @chamba/core@1.8.0

## 1.7.0

### Patch Changes

- Updated dependencies [6825d68]
  - @chamba/core@1.7.0

## 1.6.0

### Minor Changes

- Per-repo base branches. `worktrees.baseBranch` now accepts either a single branch
  (applied to every repo, as before) or a per-repo map keyed by repo name with an
  optional `"*"` fallback, e.g. `{ "delivery-app": "main", "ms-delivery": "develop", "*": "main" }`.

  `create_worktrees` forks each repo from its own base, and `conflict_preview`,
  `worktree_status`, `list_worktrees` and `partition` compare each repo against its
  real base branch. Backward compatible (a string keeps working), no LLM.

### Patch Changes

- Updated dependencies
  - @chamba/core@1.6.0

## 1.5.0

### Minor Changes

- 70f3cce: Safe parallelism 2.0: worktree status + file overlap, merge-tree conflict preview (never merges), partition waves, and opt-in per-worktree PORT in `.env.local`.

### Patch Changes

- Updated dependencies [70f3cce]
  - @chamba/core@1.5.0

## 1.4.0

### Patch Changes

- @chamba/core@1.4.0

## 1.3.0

### Patch Changes

- @chamba/core@1.3.0

## 1.2.0

### Patch Changes

- @chamba/core@1.2.0

## 1.1.0

### Patch Changes

- @chamba/core@1.1.0

## 1.0.0

### Patch Changes

- @chamba/core@1.0.0

## 0.21.0

### Patch Changes

- @chamba/core@0.21.0

## 0.20.1

### Patch Changes

- @chamba/core@0.20.1

## 0.20.0

### Patch Changes

- Updated dependencies
  - @chamba/core@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies
  - @chamba/core@0.19.0

## 0.18.0

### Patch Changes

- Updated dependencies
  - @chamba/core@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies
  - @chamba/core@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies
  - @chamba/core@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies
  - @chamba/core@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies
  - @chamba/core@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies
  - @chamba/core@0.13.0

## 0.12.0

### Patch Changes

- Updated dependencies
  - @chamba/core@0.12.0

## 0.11.1

### Patch Changes

- @chamba/core@0.11.1

## 0.11.0

### Patch Changes

- Updated dependencies [ea415bf]
  - @chamba/core@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [64ce3be]
- Updated dependencies [ddd5298]
- Updated dependencies [d7208fa]
  - @chamba/core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [a515a71]
  - @chamba/core@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [9c0b22f]
  - @chamba/core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [4ec6bda]
  - @chamba/core@0.7.0

## 0.6.2

### Patch Changes

- @chamba/core@0.6.2

## 0.6.1

### Patch Changes

- @chamba/core@0.6.1

## 0.6.0

### Patch Changes

- Updated dependencies [1c9d77d]
  - @chamba/core@0.6.0

## 0.5.2

### Patch Changes

- Updated dependencies [477bbd5]
  - @chamba/core@0.5.2

## 0.5.1

### Patch Changes

- @chamba/core@0.5.1

## 0.5.0

### Patch Changes

- Updated dependencies [a3c707a]
  - @chamba/core@0.5.0

## 0.4.0

### Minor Changes

- 918451b: Multi-editor coding rules in context.

  chamba now discovers each repo's coding-rule files across editor conventions —
  `.cursor/rules`, `.cursorrules`, `CLAUDE.md`, `.claude/rules`, `.windsurfrules`,
  `.trae`, `.github/copilot-instructions.md`, `.clinerules`, `AGENTS.md` — and reads
  them **non-exclusively** (Claude Code users still get the Cursor/Trae rules).

  - **core**: new `rules.ts` (catalog + `detectRuleSources` + `readRuleExcerpts`).
    The scanner enumerates the workspace's repos (root + child git repos + projects)
    and records a `ruleSources` inventory; `workspace.md` gains a `## Coding rules`
    section. `ContextBuilder` adds a `## Coding rules` block that reads each rule
    file fresh (clamped, budgeted) — so the rules in context are always current and
    never copied to the vault (no drift).
  - **mcp**: `chamba_load_context` gains `includeRules` (default true).

### Patch Changes

- Updated dependencies [918451b]
  - @chamba/core@0.4.0

## 0.3.2

### Patch Changes

- 8ac35e8: Obsidian vault: diagnostics + auto-correct a `.obsidian` path.

  - **core**: `ObsidianDetector` now auto-corrects a vault path that points at the
    `.obsidian` folder to its parent (the actual vault). A common misconfiguration
    made chamba write summaries into `.obsidian/proyectos/` and search notes inside
    `.obsidian/` instead of the real vault. New `listVaultNotes` + `normalizeVaultPath`.
  - **mcp**: new `chamba_vault_status` tool (#16) — shows the resolved vault path,
    whether it came from the env var or autodetection, and the markdown notes chamba
    can actually see (the same set `chamba_load_context` searches).
  - **claude-extras**: new `/vault` slash command to run the diagnostic.

- Updated dependencies [8ac35e8]
  - @chamba/core@0.3.2

## 0.3.1

### Patch Changes

- @chamba/core@0.3.1

## 0.3.0

### Minor Changes

- 7e3098e: Multi-repo worktrees, generic and workspace-aware.

  - **core**: a `worktrees` config block (layout, root, branchPrefix, baseBranch,
    copyEnvFiles, editorWorkspace, repos, command), pure planning (per-repo paths,
    a shared `<branchPrefix><ticket>` branch, `.code-workspace` content), and a
    `MultiRepoWorktreeManager` over the ports — reuses an existing local/remote
    branch or forks from the base, optionally copies git-ignored `.env*`, and never
    deletes branches or uses `--force`. `loadConfig` now also resolves `worktrees`.
  - **mcp**: `chamba_create_worktrees` and `chamba_cleanup_worktrees` (tools 14–15).
    Config-driven and workspace-aware (autodetects git repos), with a
    `worktrees.command` escape hatch to shell out to a team's own script.
  - **claude-extras**: a generic `/ticket` orchestrator-worker command that delegates
    to the configured subagents (planner/reviewer/implementer/tester), runs to the
    end with a single final gate, and never commits/merges/pushes; a new `planner`
    subagent; `config worktrees <show|init>`; `/orq` updated to delegate explicitly.

### Patch Changes

- Updated dependencies [7e3098e]
  - @chamba/core@0.3.0

## 0.2.1

### Patch Changes

- 678ba4a: Workspace scanner: skip linked git worktrees.

  A linked worktree has a `.git` _file_ (a gitdir pointer) rather than a `.git`
  directory. The scanner now detects and skips nested worktrees so their
  checked-out copies no longer show up as duplicate projects in
  `.chamba/workspace.md`. If chamba is pointed straight at a worktree, it's still
  scanned (depth 0 is respected).

- Updated dependencies [678ba4a]
  - @chamba/core@0.2.1

## 0.2.0

### Minor Changes

- 313229c: Per-agent configuration (model + effort per role).

  - **core**: model catalog (Anthropic, OpenAI, Gemini, Ollama), agent roles,
    hardcoded recommended defaults, Zod schema, and a layered loader
    (defaults ← global ← project, merged per role and per field). Corrupt configs
    degrade to defaults with a warning. chamba still never calls an LLM — this is
    declarative metadata.
  - **mcp**: new read-only tool `chamba_get_agent_config` exposing the resolved
    model + effort + hint per role to any MCP editor.
  - **claude-extras**: subagent frontmatter (`model` + `effort`) is now generated
    from the config; an install wizard (non-blocking, CI-safe with `--defaults`)
    and a `config` CLI (`show`/`models`/`set`/`reset`/`wizard`/`apply`/`edit`) let
    you pick and reconfigure models per role. `effort` is provider-neutral
    (`low|medium|high|extreme`) and mapped per provider (e.g. `extreme` → `max`
    in Claude Code).

### Patch Changes

- Updated dependencies [313229c]
  - @chamba/core@0.2.0

## 0.1.0

### Minor Changes

- First public release of chamba: an MCP server that adds orchestration, workspace
  context, git worktrees and Obsidian memory to any MCP-capable editor — no API key,
  the editor's model does the reasoning.

  Twelve tools: workspace init/show/reload, load context, summarize to vault, generate
  plan, review plan (heuristic, no LLM), create/list/cleanup worktree, remember, recall.
  Plus the optional `@chamba/claude-extras` installer (slash commands, subagents, hooks)
  for Claude Code.

### Patch Changes

- Updated dependencies
  - @chamba/core@0.1.0
