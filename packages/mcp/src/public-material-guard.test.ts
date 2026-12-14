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
 * partes separadas por guion. Las siglas cortas (`FORBIDDEN_EXACT_SHA256`) solo
 * cuentan como token completo, sin tramos, para no marcar palabras que las
 * contengan (`x-sigla-new` o `siglas` no cuentan).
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

/** sha256 (hex) de siglas prohibidas solo como token exacto, en minúsculas. */
const FORBIDDEN_EXACT_SHA256: ReadonlySet<string> = new Set([
  '27111dbdc33a697f92882ab126f190d417eeafbd6dcd949c80f88be896d60dc8',
]);

interface ForbiddenHashes {
  /** Se comparan contra el token y sus tramos con guion. */
  partial: ReadonlySet<string>;
  /** Se comparan solo contra el token completo. */
  exact: ReadonlySet<string>;
}

const FORBIDDEN: ForbiddenHashes = { partial: FORBIDDEN_SHA256, exact: FORBIDDEN_EXACT_SHA256 };

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function tokens(line: string): string[] {
  return line
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .filter((t) => t !== '');
}

/** Cada sub-secuencia contigua de las partes con guion de un token (incluido el token). */
function spans(token: string): string[] {
  const parts = token.split('-').filter((p) => p !== '');
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j <= parts.length; j++) out.push(parts.slice(i, j).join('-'));
  }
  return out;
}

function lineIsForbidden(line: string, hashes: ForbiddenHashes): boolean {
  for (const token of tokens(line)) {
    if (hashes.exact.has(sha256(token))) return true;
    for (const span of spans(token)) if (hashes.partial.has(sha256(span))) return true;
  }
  return false;
}

function findForbidden(path: string, text: string, hashes: ForbiddenHashes): string[] {
  const hits: string[] = [];
  text.split('\n').forEach((line, i) => {
    if (lineIsForbidden(line, hashes)) hits.push(`${path}:${i + 1}`);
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
  const TEST_HASHES: ForbiddenHashes = {
    partial: new Set([sha256('palabraprohibida'), sha256('nombre-con-guion')]),
    exact: new Set([sha256('sgx')]),
  };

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

  it('una sigla exacta solo cuenta como token completo', () => {
    expect(findForbidden('x.md', "slug: 'SGX'", TEST_HASHES)).toEqual(['x.md:1']);
    expect(findForbidden('x.md', 'C:\\vaults\\sgx', TEST_HASHES)).toEqual(['x.md:1']);
    expect(findForbidden('x.md', '/api/g/sgx/push', TEST_HASHES)).toEqual(['x.md:1']);
    expect(findForbidden('x.md', 'vaults/sgx-new', TEST_HASHES)).toEqual([]);
    expect(findForbidden('x.md', 'scripts/seed-sgx.ts', TEST_HASHES)).toEqual([]);
    expect(findForbidden('x.md', 'sgxs y asgx', TEST_HASHES)).toEqual([]);
  });

  it('las listas reales son sha256 y no contienen las palabras ficticias', () => {
    expect(FORBIDDEN_SHA256.size).toBe(6);
    expect(FORBIDDEN_EXACT_SHA256.size).toBe(1);
    for (const h of [...FORBIDDEN_SHA256, ...FORBIDDEN_EXACT_SHA256]) {
      expect(h).toMatch(/^[0-9a-f]{64}$/);
    }
    for (const w of ['palabraprohibida', 'nombre-con-guion', 'sgx']) {
      expect(FORBIDDEN_SHA256.has(sha256(w))).toBe(false);
      expect(FORBIDDEN_EXACT_SHA256.has(sha256(w))).toBe(false);
    }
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
      hits.push(...findForbidden(path, text, FORBIDDEN));
    }
    expect(hits).toEqual([]);
  });
});
