import { afterEach, describe, expect, it } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const CHECKER = path.join(import.meta.dir, 'check-design-contracts.mjs');
const roots: string[] = [];

function fixture(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'starter-design-'));
  roots.push(root);
  const write = (relative: string, content: string): void => {
    const absolute = path.join(root, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, content, 'utf8');
  };
  write(
    'design-contracts.json',
    JSON.stringify({
      version: 1,
      themes: {
        directory: 'src/styles/themes',
        requiredTokens: ['background', 'primary'],
        darkRequiredTokens: ['background'],
        requiredColorUtilities: ['background', 'primary']
      },
      motion: {
        allowedDurationsMs: [200],
        reducedMotionFile: 'src/styles/globals.css',
        reducedMotionMediaQuery: 'prefers-reduced-motion: reduce'
      },
      responsive: { allowedBreakpoints: ['sm'], arbitraryAllowedPaths: [] },
      typography: { arbitraryFontFamilyAllowedPaths: [] },
      spacing: { arbitraryAllowedPaths: ['src/components/ui/**'] },
      color: { arbitraryAllowedPaths: ['src/components/ui/**'] },
      elevation: { arbitraryAllowedPaths: ['src/components/ui/**'] }
    })
  );
  write(
    'src/styles/themes/bad.css',
    `[data-theme='bad'] {
  --background: oklch(1 0 0);
  --color-background: var(--background);
  --color-primary: var(--primary);
}
[data-theme='bad'].dark {
  --background: oklch(0 0 0);
}
`
  );
  write('src/styles/globals.css', 'body { color: black; }\n');
  write(
    'src/components/bad.tsx',
    `export function Bad() {
  return (
    <div className='min-[900px]:block p-[13px] duration-999 font-[Comic] bg-[#fff] shadow-[0_1px_2px_black]'>
      bad
    </div>
  );
}
`
  );
  return root;
}

afterEach(() => {
  while (roots.length > 0) {
    const root = roots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

describe('design contract checker', () => {
  it('rejects theme, motion, spacing, color, typography, responsive and elevation violations', () => {
    const root = fixture();
    const result = Bun.spawnSync({
      cmd: ['bun', CHECKER],
      cwd: root,
      stdout: 'pipe',
      stderr: 'pipe'
    });
    expect(result.exitCode).toBe(1);
    const output = `${result.stdout.toString()}\n${result.stderr.toString()}`;
    expect(output).toContain('missing required token --primary');
    expect(output).toContain('--color-primary maps to undeclared --primary');
    expect(output).toContain('prefers-reduced-motion');
    expect(output).toContain('motion duration 999ms');
    expect(output).toContain('arbitrary spacing');
    expect(output).toContain('arbitrary color');
    expect(output).toContain('arbitrary font family');
    expect(output).toContain('custom breakpoint');
    expect(output).toContain('arbitrary elevation');
  });

  it('accepts the repository contract', () => {
    const result = Bun.spawnSync({
      cmd: ['bun', CHECKER],
      cwd: path.resolve(import.meta.dir, '..'),
      stdout: 'pipe',
      stderr: 'pipe'
    });
    expect(result.exitCode).toBe(0);
  });
});
