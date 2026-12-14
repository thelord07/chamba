---
"@chamba/core": minor
"@chamba/mcp": minor
"@chamba/claude-extras": minor
"@chamba/cursor-extras": minor
"@chamba/opencode-extras": minor
---

CHAMBA-028: chamba pregunta por domi.

- Config nueva `domi` (`questions`, `closeNotice`, `questionTimeoutMin` = 15, `adviseOnApprovals`), todo apagado por defecto y validado por partes.
- `chamba_task` suma la acción `question`: `stage='ask'` registra las preguntas del gate y, con domi activo, arma el mensaje para `domi_send`; `stage='answer'` registra la respuesta de Joys o valida la de Cowork (`from: cowork`, `reply_to` igual al archivo de la pregunta, formato `Q<n>:`). Las rutas de contexto deben estar dentro del workspace (la única carpeta que ve Cowork): una ruta en `/tmp` o fuera del workspace se rechaza y no se envía nada. Gana la primera respuesta y la segunda se anota como ignorada; las líneas fuera de formato vuelven como datos y nunca se ejecutan; Cowork no puede bajar la ruta de `risky`. `open`/`get` devuelven el estado de domi y `close` un aviso para Cowork (solo rutas) con `domi.closeNotice`.
- El documento de tarea suma `## Preguntas` (pregunta, respuesta, quién respondió y cuándo) y `chamba_task_metrics` el evento `question` (`answeredBy`, `latencyMs`, nunca el texto), agregado como `questions` en la línea de métricas.
- `/ticket` manda el lote del gate por domi cuando está activo (consola sin diálogo modal, timeout de vuelta al diálogo) y el aviso de cierre; las aprobaciones, el login de QA y la revisión final siguen siendo solo de Joys. `/orq` solo pide la opinión de Cowork con `adviseOnApprovals`. Sin domi, el flujo no cambia.
