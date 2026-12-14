# chamba — Backlog / cosas por hacer

> Índice vivo de lo pendiente. Ideas robadas de gentle-ai + surgidas dogfooding.
> Todo respeta los principios: **cero LLM en chamba**, editor-agnóstico, no-destructivo.
> Leyenda: ✅ hecho · 🔜 próximo · 🔭 después · 🐛 fix · 💭 parkeado

---

## ✅ Tier 1 — HECHO (0.10.0, publicado)
Detalle en [tier1-doctor-memory-presets.md](tier1-doctor-memory-presets.md).
- **`chamba_doctor`** — health check (tool MCP + `npx @chamba/mcp doctor`).
- **Memoria index-first + dedup** — `INDEX.md` por carpeta + agrupamiento `proyectos/<owner-repo>/`.
- **Presets** — `config preset <budget|balanced|quality|fast>`.

---

## ✅ 0.11.0 / 0.11.1 — PUBLICADO
- **qa como co-piloto (HECHO)** — el agente `qa` ya no crea usuarios de identity
  provider (Auth0/Firebase/Cognito → te los pide/confirma); el **login siempre es
  humano** (abre el browser y pausa, no automatiza credenciales); multi-user →
  re-login por actor; sigue aplicando el data-seed local. Archivos: `qa.md`,
  `planner.md`, comandos `ticket.md` + `qa.md`. Changeset: `qa-copilot` (patch).
- **Detección de auth en el workspace (HECHO)** — `workspace_init` escanea deps y
  escribe una sección `## Auth` (Auth0/Firebase/Cognito/Clerk/Supabase/…) con
  provider + packages + proyectos; si no detecta nada, te pide documentarlo. Es la
  **base** para el qa co-piloto y el planner. Archivos: `scanner.ts`, `workspace.ts`,
  tests. Changeset: `workspace-auth` (minor → el próximo release sería **0.11.0**).
- **Seguridad: ningún agente borra sin preguntar (HECHO)** — tras un QA que pudo
  borrar la DB local: regla dura en los 5 agentes (nunca drop/reset/truncate DB,
  borrar archivos/datos, force-push, borrar ramas sin confirmación → STOP y pregunta);
  seed del qa additive/no-destructivo; el hook `PreToolUse-warn-destructive.sh` ahora
  también pregunta ante wipes de DB (`prisma migrate reset`, `--force-reset`,
  `DROP`/`TRUNCATE`, `db:reset`…) y más borrados fs/git/docker. Changeset:
  `never-delete-without-asking` (patch).
- **qa: evidencia + reuso de users (HECHO, 0.11.1)** — screenshots numeradas por criterio
  (PASS/FAIL) en carpeta categorizada **fuera de todo repo git**; "discover before you
  create" (inventaria users/roles/RBAC existentes y los reusa en vez de crear cuentas
  descartables). Archivos: `qa.md`, comandos `ticket.md` + `qa.md`.

---

## ✅ 0.12.0 — PUBLICADO
- **Paralelismo consciente de recursos (RAM/CPU)** — ver Tier 2 · C abajo (detalle completo).
- **doctor multi-repo fix** — ver 🐛 abajo.

---

## ✅ Tier 2 — HECHO (0.13.0)
Detalle en [tier2-rollback-gwt.md](tier2-rollback-gwt.md).

### A. Backup/rollback del instalador — ✅ HECHO (0.13.0)
- `install --force` y `uninstall` hacen **snapshot** de `~/.claude.json` + assets bajo
  `~/.chamba/backups/` antes de tocar nada. Nuevo `chamba-install rollback`
  (`--list` / `<id>` / `--pin`). Dedup por hash (FNV-1a), retención newest-5 + pineados.
  `SnapshotStore` puro sobre `FilesystemPort`.

### B. Aceptación en Given/When/Then — ✅ HECHO (0.13.0)
- El `planner` emite los criterios del `## QA plan` como **Given/When/Then**
  (Dado/Cuando/Entonces); el reviewer heurístico (sin LLM) warnea `qa-criteria-not-testable`
  si el QA plan no los estructura así.

### C. Paralelismo consciente de recursos (RAM/CPU) — ✅ HECHO (0.12.0)
Detalle en [resource-aware-parallelism.md](resource-aware-parallelism.md).
- Tool determinista `chamba_resource_budget` (mide vía `node:os`, aritmética pura, cero LLM);
  `create_worktrees` devuelve `recommendedParallelism`; `/ticket` y `/orq` corren por **oleadas**.
  Cap en `worktrees.maxParallel` / `worktrees.perWorkerMemMB`. Doctor suma línea `system`.

---

## 🔭 Tier 3 — en curso (0.14.0+)

### 0.5. Design sources enlazables + preferencia de arquitectura — ✅ HECHO (0.18.0)
Detalle en [design-sources.md](design-sources.md).
- Registro `.chamba/design/*.md` que **enlaza** fuentes de diseño externas (carpeta de mockups,
  Figma, prompt/spec, o el zip/standalone de Claude Code). Tool `chamba_load_design` (determinista)
  las resuelve por ticket; `chamba_design_prefs` guarda la arquitectura de UI (Atomic Design / FSD /
  … , web y móvil por separado): el planner pregunta una vez y reusa. Cablea planner/implementer/qa
  + comando `/design`. chamba enlaza y lee; el modelo del editor hace lo visual.

### 0. QA móvil (React Native / Expo) — ✅ HECHO (0.16.0)
Detalle en [mobile-qa-expo.md](mobile-qa-expo.md).
- El scanner detecta RN/Expo (managed/bare, EAS, dev-client, e2e Detox/Maestro/Appium) → sección
  `## Mobile`. Nuevo tool `chamba_qa_capabilities` (read-only, cero LLM): enumera simuladores/
  emuladores disponibles (`xcrun simctl` / `adb` / `emulator -list-avds`) + tooling E2E. El `qa`
  gana el modo móvil (usa el MCP de device del editor si está; si no, co-pilotea en simulador/
  emulador o Expo Go). chamba detecta y lista; el device lo maneja el MCP/terminal, no chamba.

### 1. Ticket "design-aware" (Figma MCP) — ✅ HECHO (0.14.0)
Detalle en [tier3-design-aware.md](tier3-design-aware.md).
- `planner` emite `## Design` para tickets visuales; `implementer` saca tokens/medidas de un
  Figma MCP si está (si no, screenshots); `qa` suma check visual contra la referencia;
  reviewer heurístico warnea `missing-design-capture` (link figma sin `## Design`). Honesto:
  design-accurate, no "pixel perfect". chamba no llama a Figma; el MCP del editor sí.

### 2. Registry de skills/playbooks (index-first) — ✅ HECHO (0.15.0)
Detalle en [tier3-skills-registry.md](tier3-skills-registry.md).
- Tool `chamba_load_skills`: `.chamba/skills/*.md` (proyecto + `~/.chamba/skills`) con frontmatter
  `{name, description, scope?}`; matchea tarea↔description (index-first, cero LLM), devuelve las
  relevantes con cuerpo + el catálogo. Wired en `/ticket` y `/orq`. Vacío/opt-in.

### 3. Más editores (examples/) — ✅ HECHO (0.17.0)
Detalle en [tier3-more-editors.md](tier3-more-editors.md).
- Guías de setup para Gemini CLI, Codex, Kiro, Zed, JetBrains, Trae + detección de sus archivos
  de reglas (`GEMINI.md`, `.junie/guidelines.md`, `.kiro/steering`, `.rules`). MCP-first: "soportar"
  = un snippet de config. Barato, agranda el TAM.

### 4. Calidad de release (proceso) — ✅ HECHO (0.19.0)
Detalle en [tier3-release-quality.md](tier3-release-quality.md).
- **Golden tests** del reviewer/plan (snapshot de veredictos heurísticos) → cambios de comportamiento visibles en el diff.
- **`doctor` como gate** en CI (el CLI ya sale con código 1 si `!healthy`).
- Modo **no-interactivo `--yes`** en el instalador (alias de `--defaults`/no-TTY, para CI/scripts).
- Doc de **checklist de release** (`RELEASING.md`).

---

## 🐛 Fixes / mejoras encontradas

### `config apply` ignora el override por-proyecto (Claude Code) — 🔜 PENDIENTE
Encontrado dogfooding pidiendo `planner → fable` sólo para un repo. El sistema de config
resuelve `defaults ← global ← project` (y `chamba_get_agent_config` **sí** lee
`./.chamba/config.json` en vivo, así que Cursor y la sesión principal lo toman). Pero los
**subagentes de Claude Code** corren del `model:` horneado por `config apply`, y `apply`
(`installer.resolveConfig`) pasa **sólo** `globalConfigPath` a `loadConfig` — nunca el
project path — y escribe en `~/.claude/agents/` (user scope, global). Resultado: un override
por-proyecto del planner **no llega** al subagente planner de Claude Code; hay que ponerlo
global.
- **Fix propuesto:**
  1. `config apply` (y `config show`) leen también `<cwd>/.chamba/config.json` cuando se
     corre dentro de un repo, pasando `projectPath` a `loadConfig`.
  2. Poder escribir subagentes **project-scoped** en `.claude/agents/` del repo (flag tipo
     `config apply --project`) para que un override por-repo no se filtre a los demás.
  3. Documentar el matiz en el README de claude-extras (hoy sugiere que el override por
     proyecto aplica siempre; sólo aplica vía `get_agent_config` en vivo, no al subagente
     horneado).
- Toca: `packages/claude-extras/src/installer.ts` (`resolveConfig`/`applyConfig`),
  `config-cli.ts`, README. Cero LLM, editor-agnóstico.

### Evidencia de QA: sólo por prompt, no configurable ni multi-editor — 🔜 PENDIENTE
La ubicación de los pantallazos de QA vive **sólo** en el prompt del agente (`qa.md`): regla
determinista fuera de todo repo (`<workspace>/.chamba/qa-evidence/` o
`~/.chamba/qa-evidence/<slug>/`) + backstop de auto-gitignore. Huecos: (a) no es
**overridable** (no hay `CHAMBA_QA_EVIDENCE_PATH` ni campo en config, a diferencia de la
vault); (b) es **sólo Claude Code** — Cursor/otros usan el MCP pero no ven ese prompt, así
que a su modelo nadie le dice dónde guardar.
- **Fix propuesto:** tool `chamba_qa_evidence_path` (sin LLM) que resuelve+devuelve el root
  aplicando esa regla, honrando un override (`CHAMBA_QA_EVIDENCE_PATH` o `.chamba/config.json`),
  creando y gitignoreando la carpeta. El agente `qa` lo llama en vez de razonar el path →
  determinista, overridable y visible para todos los editores. Gemelo de `chamba_vault_status`.

### Vault sembrado dentro del repo — ✅ HECHO (0.20.0)
Detalle en [repo-safe-vault.md](repo-safe-vault.md). Encontrado dogfooding en **asisten**.
`workspace_init` sembraba el vault en la raíz del workspace; si era repo git, `.obsidian/` +
notas + memoria quedaban commiteables. Fix: bootstrap a `~/.chamba/vault` (global, fuera de
repos) + autodetección; backstop `ensureVaultGitignored` para vaults legacy dentro de un repo;
`doctor` warnea si el vault vive dentro de un work tree git.

### Doctor: falso-positivo en workspaces multi-repo — ✅ HECHO (0.12.0)
Encontrado dogfooding en **finalis**. El check "Git repo" corría `git rev-parse` sólo en el `cwd`; en un workspace multi-repo (el top-level es contenedor, los sub-repos son git) warneaba de más.
- Fix: cuando el `cwd` no es work tree, usa `detectGitRepos` y reporta *"multi-repo workspace — N git repos"* (ok) en vez de ⚠; salta el check de worktrees en el contenedor.

---

## parche

> parche — servidor privado de sync de vault Obsidian-compatible entre miembros de un grupo.
> El protocolo vive en `@chamba/core` (MIT) para que server + cliente validen con el mismo schema.

- **PARCHE-002 — protocolo de sync v1 en `@chamba/core` (✅ HECHO — 1.7.0)**
  Schemas zod, sync-filter, conflict helpers, planPush/planPull/applyPushResults, roles + `can()`.
  Repo: chamba · `packages/core/src/vault-sync/`. Changeset minor. Sin red, sin fs, sin LLM.
  Refs: `.planning/2026-10-27-parche-vault-sync-arquitectura.md`, `.planning/reviews/parche-design-v1-review.md`.
- **PARCHE-004 — cliente de parche (✅ HECHO — 1.8.0)**
  CLI `vault join|sync|status|leave`, tools `chamba_vault_join` / `chamba_vault_sync` / `chamba_parche_status`,
  auto-sync no bloqueante (10 s) en las tools de contexto y memoria, memoria de grupo en `<vault>/memory/`.
  Ports `HttpPort` / `HashPort` en core; `NodeHttp` / `NodeHash` en adapters. Sin LLM.
- **PARCHE-009 — vault en ruta propia + adopción segura (✅ HECHO — 1.9.0)**
  `vault join --dir`, `vault link <slug> --dir`, `pendingAdoption` bloquea sync/autosync hasta confirmar,
  `VaultDirMissingError`, `realpath` en `FilesystemPort`. Sin LLM.
- **PARCHE-011 — parche por workspace (✅ HECHO — 1.10.0)**
  `.chamba/parche.json` por workspace (global en `~/.chamba/parche.json`), precedencia workspace → env → global,
  `vault join --scope`, `vault unlink`, `autoSync` por vínculo, `CHAMBA_WORKSPACE_ROOT`, vínculo en doctor / vault_status. Sin LLM.
- **PARCHE-010 — comando `/parche` + tools link/unlink/resync (✅ HECHO — 1.10.0)**
  `chamba_vault_link`, `chamba_vault_unlink`, `chamba_vault_resync`, `scope` en `chamba_vault_join`, `vault resync` en la CLI,
  `/parche` en Claude Code, Cursor y OpenCode. Sin LLM.

---

## 💭 Parkeado / "lo que teníamos antes"
- **Service registry + drift detection** (roadmap original #6): mapear servicios/contratos entre repos y detectar drift.
- **V2 del README**: búsqueda semántica del vault, MCP sampling, más bases de conocimiento.
- **Landing + docs**: seguir actualizando fase por fase (regla del proyecto).
- **Mermaid en los planes** (explorado 2026-08-08, bajo aporte) — a raíz del `artifact-diagramming`
  de Anthropic. Idea: que el `planner` emita un `## Diagram` con un bloque ` ```mermaid ` (deps
  entre repos / secuencia / grafo de subtasks) y que `chamba_review_plan` avise suave `missing-diagram`
  en planes multi-repo. Renderiza portable (Obsidian donde guardamos los planes, GitHub, Artifacts) y
  respeta los principios (cero LLM en chamba, editor-agnóstico). **Descartado por ahora:** poco valor
  real vs. el ruido de otra sección en el plan. La feature de Artifacts en sí es Claude-only (SVG inline),
  no aplica al core editor-agnóstico.

---

## Estado de releases
- ✅ **0.10.0** — Tier 1: doctor, memoria index-first, presets.
- ✅ **0.11.0** — auth detection, qa co-piloto, delete-guard.
- ✅ **0.11.1** — qa: evidencia con screenshots + reuso de users.
- ✅ **0.12.0** — paralelismo consciente de recursos + fix doctor multi-repo.
- ✅ **0.13.0** — Tier 2: rollback del instalador + aceptación Given/When/Then.
- ✅ **0.14.0** — Tier 3 #1: ticket design-aware (Figma).
- ✅ **0.15.0** — Tier 3 #2: registry de skills/playbooks (index-first).
- ✅ **0.16.0** — Tier 3 #0: QA móvil (React Native / Expo) + `chamba_qa_capabilities`.
- ✅ **0.17.0** — Tier 3 #3: más editores (Gemini CLI, Codex, JetBrains, Trae, Zed, Kiro).
- ✅ **0.18.0** — Tier 3 #0.5: design sources enlazables + preferencia de arquitectura de UI.
- ✅ **0.19.0** — Tier 3 #4: calidad de release (golden tests, doctor gate en CI, `--yes`, RELEASING.md).
- ✅ **0.20.0** — fix: vault repo-safe (bootstrap a `~/.chamba/vault`, backstop gitignore, warning del doctor).
- ✅ **0.20.1** — sync del README de npm (lista de tools completa).
- ✅ **0.21.0** — `/triage` read-only: pre-diagnóstico + plan de fix sin ejecutar (`chamba_triage_ticket` sin LLM, agente `diagnostician`).
- ✅ **1.0.0** — primer estable: el server MCP reporta su versión real en el handshake, superficie de 24 tools revisada, docs endurecidas (grid de la landing 24/24), catálogo de modelos re-verificado. Sin features nuevas.
- ✅ **1.7.0** — protocolo de sync de vault v1 (parche) en `@chamba/core`: schemas, roles, conflictos, planificador puro. Sin tools nuevas.
- ✅ **1.8.0** — cliente de parche: vault join/sync/status/leave (CLI + 3 tools MCP) + sync automático; memoria de grupo en el vault.
- ✅ **1.9.0** — parche: vault en ruta propia (`--dir`, `vault link`) + gate de adopción segura antes de subir archivos existentes.
- ✅ **1.10.0** — parche por workspace (`.chamba/parche.json`) + comando `/parche` y tools `vault_link/unlink/resync`; agentes conscientes de rendimiento y concurrencia; catálogo de modelos 5.5; CI compila antes del typecheck.
- ✅ **1.11.0** — CHAMBA-014: sync de parche resiliente a la red (push-first, keep-alive, reintentos con backoff, errores claros); CHAMBA-015: cliente de parche en Windows + CI ubuntu/windows/macOS.
- ✅ **1.12.0** — CHAMBA-016: red de conocimiento en el vault (temas jerárquicos, vocabulario humano, hubs/índices/Bases deterministas); tools `vault_topics`, `vault_classify`, `vault_reindex`.
- ✅ **1.13.0** — CHAMBA-017: navegación de la red de conocimiento (`chamba_vault_navigate`, mapa del vault en `load_context`, regla "navega antes de leer" en los prompts).
- ✅ **1.14.0** — CHAMBA-020: rutas proporcionales (`chamba_classify_task`, 4 rutas en `/ticket` y `/orq`, `chamba_task_metrics` + CLI `metrics`); CHAMBA-019: subcomandos de `/vault` en inglés.
- ✅ **1.15.0** — CHAMBA-021: vault compartido seguro (escáner de secretos de 14 reglas, procedencia + `estado: propuesto | canonico`, `chamba_vault_promote`, `chamba_vault_allow_secret`, notas devueltas como datos contra prompt-injection).
- ✅ **1.15.1** — CHAMBA-023: cliente compatible con el gate de secretos del servidor de parche (header `X-Parche-Secret-Allow`, `422 secret_detected` por archivo sin cortar el push), fix de falso positivo en `assignment`, reglas de Stripe, escaneo por contenido UTF-8.
- ✅ **1.16.0** — CHAMBA-024: métricas de tiempo por fase y de atención humana (`phase_start/end`, `human_wait_start/end`, `workItem` en create_worktree(s), CLI `metrics --phases`).
- ✅ **1.17.0** — CHAMBA-022: tarea viva en el vault y cierre con evidencia real (`chamba_task`: open/update/scope_change/evidence/verify/close/get; `verify` ejecuta `repos.<n>.verify`; compuerta de cierre).
- ✅ **1.18.0** — CHAMBA-026: un solo agente por defecto, delegación solo con razón con nombre (`kind='delegation'` en métricas), reviewer con rutas; CHAMBA-029: CLAUDE.md al día.
- ✅ **1.19.0** — CHAMBA-030: modelos 5.5 por defecto (opus/sonnet/haiku 5.5) y config que falla por partes; CHAMBA-031: `config set` sobre config parcial, Haiku 4.5 sin effort; CHAMBA-032: `verify` solo con los repos de la tarea, subtareas `###` en el revisor.
- ✅ **1.20.0** — CHAMBA-028: preguntas de aclaración por domi (config `domi` opt-in, `chamba_task action='question'`, `## Preguntas` en el documento de tarea, evento `question` en métricas, aviso de cierre).

## Orden sugerido (lo que sigue)
1. ✅ **1.0.0** — Tier 3 completo. Pulido y estabilización: superficie de tools revisada, docs
   endurecidas, y primer tag estable. **Hecho.**
2. **Post-1.0 / V2** (parkeado): service registry + drift detection, búsqueda semántica del vault,
   MCP sampling. Sin fecha — se retoma cuando haya tracción.
