---
"@chamba/core": minor
"@chamba/mcp": minor
"@chamba/claude-extras": minor
"@chamba/cursor-extras": minor
"@chamba/opencode-extras": minor
---

CHAMBA-026: ODD paso 3 — un solo agente por defecto, delegar solo con una razón con nombre y reviewer en limpio.

- **Prompts (`@chamba/claude-extras`, propagados a `@chamba/cursor-extras` y `@chamba/opencode-extras`):** `/ticket` y `/orq` hacen el trabajo en línea en todas las rutas; los subagentes se lanzan solo con una de cinco razones (`exploration`, `parallel_writers`, `context_backstop`, `independent_verifier` —solo en risky— y `cheaper_model`). Sale `plan_review` como fase aparte (el revisor heurístico `chamba_review_plan` sigue dentro de `plan`). Una sola lista de pausas, en presente, que incluye la reconfirmación cuando la escalada lleva a risky; causas válidas para preguntar en el gate. La escalada ya no cuenta archivos. El reviewer recibe rutas, no resúmenes (`## Inputs`). Limpieza de IDs opacos y boosters; `diagnostician` con objetivo y entregables; `vault` y `worktrees` con argument-hints completos.
- **Métricas (`@chamba/core` + `@chamba/mcp`):** `chamba_task_metrics` acepta `kind='delegation'` con `agent` y `reason` (enums cerrados); `tasks.jsonl` guarda `delegations: {count, byReason, byAgent}` (retrocompatible) y `metrics --phases` las muestra por ruta, razón y agente.
- **Tiempo transcurrido:** `chamba_task` y `chamba_task_metrics` devuelven `elapsed` desde el `start` de métricas, sin presupuestos.
- **Español neutro** en los mensajes del close gate y de `chamba_task`.
- `metrics --since` usa el reloj inyectado.
