---
"@chamba/core": patch
"@chamba/claude-extras": patch
---

CHAMBA-031: `config set` funciona sobre una config `partial`, y Haiku 4.5 sin niveles de effort.

- `config set`, `config preset` y `config worktrees init` leen el archivo por partes: solo cambian la parte que tocan (si no queda válida, no escriben nada), conservan tal cual las partes rotas que no tocan y avisan si el archivo sigue con errores o si quedó válido. JSON roto o `version` inválido siguen fallando.
- `claude-haiku-4-5` ya no declara niveles de effort: los subagentes generados para un rol en Haiku 4.5 omiten `effort:`, `config models` lo muestra como `no-effort` y el hint dice que el effort es orientativo.
