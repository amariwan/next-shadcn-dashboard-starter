import { afterEach, describe, expect, it } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { scanArchitecture } from './project';

const roots: string[] = [];

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), 'starter-arch-'));
  roots.push(root);
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, content, 'utf8');
  }
  return root;
}

afterEach(() => {
  while (roots.length > 0) {
    const root = roots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

describe('architecture enforcement', () => {
  it('accepts a clean project', () => {
    const root = fixture({
      'src/lib/server-secret.ts': "// @server-only\nexport const secret = 'x';\n",
      'src/lib/page-data.ts': "export const data = ['a'];\n",
      'src/components/server-card.tsx':
        "import { secret } from '@/lib/server-secret';\nexport function Card() {\n  return <div>{secret}</div>;\n}\n",
      'src/components/client-card.tsx':
        "'use client';\nimport { data } from '@/lib/page-data';\nexport function ClientCard() {\n  return <div>{data.length}</div>;\n}\n",
      'src/modules/foo/index.ts': "export const foo = 'foo';\n",
      'src/components/foo.tsx': "import { foo } from '@/modules/foo';\nexport const Foo = () => <span>{foo}</span>;\n"
    });
    const report = scanArchitecture(root);
    expect(report.ok).toBe(true);
    expect(report.issues).toEqual([]);
  });

  it('detects transitive client imports of server-only code', () => {
    const root = fixture({
      'src/lib/server-secret.ts': "// @server-only\nexport const secret = 'x';\n",
      'src/lib/helper.ts': "import { secret } from './server-secret';\nexport const helper = () => secret;\n",
      'src/components/client-card.tsx':
        "'use client';\nimport { helper } from '@/lib/helper';\nexport const value = helper();\n"
    });
    const report = scanArchitecture(root);
    expect(report.ok).toBe(false);
    const issue = report.issues.find((entry) => entry.rule === 'client-server-boundary');
    expect(issue).toBeTruthy();
    expect(issue?.chain?.join(' -> ')).toContain('server-secret.ts');
    expect(issue?.chain?.join(' -> ')).toContain('helper.ts');
    expect(issue?.chain?.[0]).toContain('client-card.tsx');
  });

  it('rejects deep imports that bypass a module public index', () => {
    const root = fixture({
      'src/modules/foo/index.ts': "export const foo = 'foo';\n",
      'src/modules/foo/secret.ts': "export const internal = 'hidden';\n",
      'src/components/deep.ts': "import { internal } from '@/modules/foo/secret';\nexport const value = internal;\n"
    });
    const report = scanArchitecture(root);
    expect(report.ok).toBe(false);
    expect(report.issues.some((entry) => entry.rule === 'package-exports')).toBe(true);
  });

  it('allows the generated App Router wrapper deep import', () => {
    const root = fixture({
      'src/modules/foo/index.ts': "export const foo = 'foo';\n",
      'src/modules/foo/routes/x/page.tsx': 'export default function Page() {\n  return <div />;\n}\n',
      'src/app/[locale]/dashboard/x/page.tsx':
        "export { default } from '@/modules/foo/routes/x/page';\n"
    });
    const report = scanArchitecture(root);
    expect(report.ok).toBe(true);
  });

  it('ignores import-like text inside string literals', () => {
    const root = fixture({
      'src/modules/foo/index.ts': "export const foo = 'foo';\n",
      'src/lib/assertion.test.ts':
        "expect(content).toContain(\"export { default } from '@/modules/foo/secret';\");\n"
    });
    const report = scanArchitecture(root);
    expect(report.ok).toBe(true);
  });
});
