---
"@chamba/mcp": patch
---

docs: los ejemplos del README usan un mundo inventado (Acme) en lugar de nombres de una empresa real — `project: acme-api` y el tema `lms` descrito como "Plataforma de cursos de Acme". Los fixtures, tests y snapshots del vault usan el mismo mundo, y un test de guarda falla si un archivo del repo vuelve a nombrar una empresa, cliente o servicio interno ajeno al proyecto. Sin cambios de comportamiento ni de API.
