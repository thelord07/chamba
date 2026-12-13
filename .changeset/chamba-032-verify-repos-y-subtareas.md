---
"@chamba/core": patch
"@chamba/mcp": patch
"@chamba/claude-extras": patch
"@chamba/cursor-extras": patch
"@chamba/opencode-extras": patch
---

CHAMBA-032: `chamba_task verify` sin `repos` corre solo los repos de la tarea (`repos` de `open` → nombre del repo del worktree) en vez de todos los del workspace; si no puede determinarlos, devuelve un error que pide `repos` y no corre nada. Cada corrida registra sus repos y de dónde salió la lista (`explicit` | `task` | `worktree`). El revisor de planes cuenta cada `###` bajo `## Subtasks` como una subtarea (sin contar doble sus viñetas) y, en general, una sección incluye sus subsecciones más profundas (Risks, Open questions, QA, Acceptance criteria).
