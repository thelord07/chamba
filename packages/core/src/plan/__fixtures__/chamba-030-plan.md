---
title: CHAMBA-030
date: 2026-12-13
type: plan
summary: "Plan CHAMBA-030: defaults a modelos 5.5, Haiku 5.5 en el catálogo y config leída por partes (un rol o repo inválido se descarta solo), visible en config show, doctor, verify y close gate."
tags:
  - chamba
  - plan
keywords: [CHAMBA-030, claude-haiku-5-5, parseChambaConfigLayer, readConfigLayer, config show, partial, readReposLayer, verify-runner, doctor, close-gate]
work_item: CHAMBA-030
related:
  - tareas/chamba-030.md
temas_propuestos: [chamba]
source: chamba
agent: chamba/save_plan@1.18.0
written_at: "2026-12-13T17:09:32.205Z"
estado: propuesto
---
# CHAMBA-030

# CHAMBA-030 — Modelos 5.5 por defecto y config que falla por partes

## Objetivo
1. Defaults y presets en la generación 5.5, `claude-haiku-5-5` en el catálogo.
2. Una capa de config con un error dentro de un rol o de un repo descarta solo esa parte, no la capa entera, y lo dice.

## Repos
- **chamba** (único): `packages/core` (config, models, doctor, close gate), `packages/mcp` (verify-runner, task, get-agent-config, parche/vault-config), `packages/claude-extras` (`config show`, README). cursor/opencode-extras solo ajustan tests que fijan el modelo por defecto.

## Contexto consultado
- `chamba_load_context` y `chamba_load_skills` no devolvieron notas ni skills para esta tarea.
- Código leído: `core/src/config/{loader,schema,defaults,presets,types}.ts`, `core/src/models/catalog.ts`, `core/src/doctor/doctor.ts` (checkConfig), `core/src/tasks/close-gate.ts`, `mcp/src/tasks/verify-runner.ts`, `mcp/src/tools/{task,get-agent-config}.ts`, `mcp/src/parche/vault-config.ts`, `claude-extras/src/{config-cli,config-store}.ts`.

## Subtasks (chamba)

### S1 — Catálogo y defaults (A)
- `core/src/models/catalog.ts`: nuevo `claude-haiku-5-5` (anthropic, `ANTHROPIC_EFFORT`). El precio por tramos va en `description` ($0.10/$0.50 por 1M hasta 100k de prompt; $0.50/$2.50 por encima), no en `pricing_note`, porque `pricing_note` se muestra como advertencia de adopción en el wizard y en el frontmatter de los subagentes.
- Descripciones: Opus 5.5 / Sonnet 5.5 / Haiku 5.5 como defaults actuales; Opus 5, Sonnet 5 y Haiku 4.5 como generación anterior.
- `core/src/config/defaults.ts` y `presets.ts`: Opus → `claude-opus-5-5`, Sonnet → `claude-sonnet-5-5`, Haiku → `claude-haiku-5-5`. Effort sin cambios (A3/Q1).
- A4: los defaults solo aplican donde la config no fija valor (sin cambios en `applyLayer`).
- Tests: catálogo, defaults, presets y los tests que fijan el default viejo.

### S2 — Lectura por partes (B)
- `core/src/config/schema.ts`: `parseChambaConfigLayer(raw)` → `{ status: 'applied'|'partial'|'invalid', file?, dropped: ConfigDrop[], error? }`.
  - invalid (capa entera): raíz no objeto, `version` ≠ 1, clave top-level desconocida (B4), o `defaults`/`overrides`/`repos` que no son objeto.
  - Descarte por partes: cada rol de `defaults`/`overrides` (B2), cada `repos.<repo>` (B3); `worktrees` y `vault` como bloque (supuesto).
  - Lo que sobrevive pasa por `configFileSchema` para los defaults de zod.
- `parseChambaConfig` estricto se queda para las escrituras de `config-store`.
- `core/src/config/loader.ts`: estado `partial` + `dropped`; `readConfigLayer(fs, path)` exportado.
- `mcp/src/tasks/config-layers.ts`: `readReposLayers(services, wsRoot)` → `{ layers, problems }`, usado por verify-runner y task.ts (B5). `parche/vault-config.ts` usa `readConfigLayer`.

### S3 — Que se vea (C)
- `config show`: `[partial]` + una línea por descarte.
- `chamba_task verify` y close gate (`configProblems`) mencionan la capa con errores.
- doctor: warn en `partial` e `invalid`. get-agent-config: aviso en `partial`.

### S4 — Docs y changeset
- `packages/claude-extras/README.md`: tabla de defaults 5.5 y `config show` con `partial`.
- Changeset `minor` en lockstep.

## Tests (matriz del ticket)
1. Catálogo: `claude-haiku-5-5` válido; defaults y presets con ids 5.5 existentes.
2. Loader: rol con modelo desconocido → `partial`, ese rol cae a la capa anterior, los demás se aplican.
3. Loader: JSON roto, `version: 2` y clave top-level desconocida → `invalid`.
4. Verify: capa global con modelo inválido y `repos.x.verify` válido → comandos de x (regresión).
5. Verify: `repos.x` mal formado → solo x se descarta y se informa.
6. `config show` con `partial`; close gate y doctor mencionan la capa con errores.
7. Línea base de todos los paquetes en verde.

## Acceptance criteria → subtareas
- AC-1 → S1–S3 + `chamba_task verify` con `repos=['chamba']`.
- AC-2 → fixture con `HOME` aislado: `config show` de 1.18.0 publicado (antes) vs worktree (después); evidencia en `.chamba/qa-evidence/CHAMBA-030-manual/`.
- AC-3 → S4.
- AC-4 → `chamba_task_metrics end` + `metrics --phases`.

## Risks
- Una capa parcial aplica `repos` de una config con errores: mitigado mostrando `partial` en config show, doctor, verify y close gate.
- Cambian los defaults para quien no fijó modelos: objetivo del ticket.
- La señal «auth: rol» del clasificador es un falso positivo (rol de modelo, no permisos).

## Supuestos (sin pausa)
- Q1: effort por rol sin cambios. Q2: `summarizer` → `claude-haiku-5-5` `low`.
- Rol desconocido dentro de `defaults`/`overrides` → `partial`.
- `worktrees`/`vault` inválidos se descartan como bloque.
- Precio de Haiku 5.5 tomado del ticket, sin verificar.

## Revisión del plan
- `chamba_review_plan`, 2 rondas. Ronda 1: faltaban `Subtasks`/`Risks` (corregido). Ronda 2: `no-subtasks` es un falso positivo: `core/src/plan/validator.ts` solo cuenta viñetas directas bajo `## Subtasks`, no dentro de `###`.

## Open questions
Ninguna.
