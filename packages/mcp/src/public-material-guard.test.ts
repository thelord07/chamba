/**
 * public-material-guard.test.ts — CHAMBA-033: el material público de chamba
 * (README en npm, repo, fixtures) usa ejemplos inventados o los propios. Este
 * barrido falla si un archivo del repo nombra una empresa, un cliente o un
 * servicio interno ajeno al proyecto.
 *
 * Los nombres no están en texto plano: se guarda el sha256 de cada uno en
 * minúsculas y se compara por token. Un token es una corrida de [a-z0-9-] en
 * minúsculas; para atrapar nombres con guion dentro de otro mayor
 * (`x-nombre-api`) se prueban también todas las sub-secuencias contiguas de sus
 * partes separadas por guion.
 *
 * Archivos: `git ls-files --cached --others --exclude-standard` desde la raíz
 * del repo (respeta .gitignore, así que node_modules y dist quedan fuera). Se
 * excluye el lockfile.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const EXCLUDED = new Set(['pnpm-lock.yaml']);

/** sha256 (hex) de cada nombre prohibido, en minúsculas. Lista del ticket CHAMBA-033. */
const FORBIDDEN_SHA256: ReadonlySet<string> = new Set([
  '8d2c48d2b5bf54eff028cdf0ba493ab741c5df1cf4f9255ebee32d5f0753d82a',
  '1819058d4ed73a1f4493185c3957740cd35bc96331ad8cf8ba31197dc64cd624',
  '0337c46732a40d585d464b03a20d888538295fa6eb4b3f9f71d50be2f9a528a6',
  '011b2b09d521569677fd61d95fb06dce75085c5ede7ff42fa1540ea6cba4ecdd',
  'c86adee1c2b9fb9df0ec9c28db6481bc955d7457416caa1cdef5f8079f4ca831',
  '04c3d6c3d0f82529ee2bb4d45b06efc4ca53f36cce0f237de0b43435906893f6',
]);

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/** Candidatos de una línea: cada token y cada sub-secuencia contigua de sus partes con guion. */
function candidates(line: string): Set<string> {
  const out = new Set<string>();
  for (const token of line.toLowerCase().split(/[^a-z0-9-]+/)) {
    const parts = token.split('-').filter((p) => p !== '');
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j <= parts.length; j++) out.add(parts.slice(i, j).join('-'));
    }
  }
  return out;
}

function findForbidden(path: string, text: string, hashes: ReadonlySet<string>): string[] {
  const hits: string[] = [];
  text.split('\n').forEach((line, i) => {
    for (const c of candidates(line)) {
      if (hashes.has(sha256(c))) {
        hits.push(`${path}:${i + 1}`);
        return;
      }
    }
  });
  return hits;
}

function repoFiles(): string[] {
  const out = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  return out.split('\0').filter((p) => p !== '' && !EXCLUDED.has(p));
}

describe('material público sin nombres ajenos (CHAMBA-033)', () => {
  // Palabra ficticia, solo para estos casos: nunca entra en FORBIDDEN_SHA256.
  const TEST_HASHES = new Set([sha256('palabraprohibida'), sha256('nombre-con-guion')]);

  it('detecta la palabra como token, sin distinguir mayúsculas', () => {
    expect(findForbidden('x.md', 'ok\nproject: PalabraProhibida\nok', TEST_HASHES)).toEqual([
      'x.md:2',
    ]);
    expect(findForbidden('x.md', 'email: dev@palabraprohibida.com', TEST_HASHES)).toEqual([
      'x.md:1',
    ]);
    expect(findForbidden('x.md', 'project: palabraprohibida-lms-api', TEST_HASHES)).toEqual([
      'x.md:1',
    ]);
  });

  it('detecta un nombre con guion, solo o dentro de otro mayor', () => {
    expect(findForbidden('x.md', 'repo nombre-con-guion', TEST_HASHES)).toEqual(['x.md:1']);
    expect(findForbidden('x.md', 'x-nombre-con-guion-v2', TEST_HASHES)).toEqual(['x.md:1']);
    expect(findForbidden('x.md', 'nombre con guion', TEST_HASHES)).toEqual([]);
  });

  it('no marca palabras que solo contienen la prohibida', () => {
    expect(findForbidden('x.md', 'superpalabraprohibidas', TEST_HASHES)).toEqual([]);
    expect(findForbidden('x.md', 'lms — Plataforma de cursos de Acme', TEST_HASHES)).toEqual([]);
  });

  it('la lista real son 6 sha256 y no contiene la palabra ficticia', () => {
    expect(FORBIDDEN_SHA256.size).toBe(6);
    for (const h of FORBIDDEN_SHA256) expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(FORBIDDEN_SHA256.has(sha256('palabraprohibida'))).toBe(false);
  });

  it('ningún archivo del repo los menciona', () => {
    const files = repoFiles();
    expect(files.length).toBeGreaterThan(100);
    const hits: string[] = [];
    for (const path of files) {
      let text: string;
      try {
        text = readFileSync(`${REPO_ROOT}${path}`, 'utf8');
      } catch {
        continue; // borrado en el árbol de trabajo pero aún en el índice
      }
      if (text.includes('\0')) continue; // binario
      hits.push(...findForbidden(path, text, FORBIDDEN_SHA256));
    }
    expect(hits).toEqual([]);
  });
});
