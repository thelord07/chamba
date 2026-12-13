---
"@chamba/core": minor
"@chamba/mcp": minor
"@chamba/claude-extras": minor
"@chamba/cursor-extras": minor
"@chamba/opencode-extras": minor
---

CHAMBA-030: modelos 5.5 por defecto y config que falla por partes.

- Defaults y presets pasan a la generación 5.5: `claude-opus-5-5`, `claude-sonnet-5-5` y `claude-haiku-5-5` (nuevo en el catálogo). El effort por rol no cambia. Quien fijó modelos en su config no ve cambios.
- Una config con un error dentro de un rol o de un `repos.<repo>` descarta solo esa parte; el resto del archivo (otros roles, `repos`, `worktrees`, `vault`) se aplica. JSON roto, `version` inválido o una clave desconocida de nivel superior siguen invalidando el archivo entero.
- `config show` marca la capa como `partial` y lista lo descartado; `doctor`, `chamba_get_agent_config`, `chamba_task verify` y el close gate nombran la config con errores en vez de quedarse en «no tiene verify configurado».
