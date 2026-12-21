import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const CANDIDATE_DIR = 'visual-candidates/chromium';
const APPROVED_DIR = 'e2e/__screenshots__/chromium';

function pngSize(buffer) {
  // PNG IHDR: width and height are big-endian uint32 at offsets 16 and 20.
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function describe(file, status) {
  const buffer = readFileSync(file);
  return {
    name: path.basename(file),
    status,
    sha256: createHash('sha256').update(buffer).digest('hex'),
    bytes: buffer.length,
    ...pngSize(buffer)
  };
}

if (!existsSync(CANDIDATE_DIR)) {
  console.error(`No candidates in ${CANDIDATE_DIR}. Run "bun run visual:candidates" first.`);
  process.exit(1);
}

const candidates = readdirSync(CANDIDATE_DIR)
  .filter((file) => file.endsWith('.png'))
  .sort()
  .map((file) => describe(path.join(CANDIDATE_DIR, file), 'candidate'));

const approved = existsSync(APPROVED_DIR)
  ? readdirSync(APPROVED_DIR)
      .filter((file) => file.endsWith('.png'))
      .sort()
      .map((file) => describe(path.join(APPROVED_DIR, file), 'approved'))
  : [];

const manifest = {
  generatedAt: new Date().toISOString(),
  note: 'Candidates are never approved automatically. A maintainer must review each image, then move it into e2e/__screenshots__/chromium/.',
  candidates,
  approved
};

writeFileSync(path.join('visual-candidates', 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

const rows = [...approved, ...candidates]
  .map(
    (entry) => `<tr><td>${entry.status}</td><td><a href="${path.relative('visual-candidates', path.join(entry.status === 'approved' ? APPROVED_DIR : CANDIDATE_DIR, entry.name))}">${entry.name}</a></td><td>${entry.width}x${entry.height}</td><td><code>${entry.sha256.slice(0, 16)}</code></td></tr>`
  )
  .join('\n');

writeFileSync(
  path.join('visual-candidates', 'index.html'),
  `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Visual approval package</title>
<style>body{font-family:system-ui;margin:2rem}table{border-collapse:collapse}td,th{border:1px solid #ddd;padding:.35rem .6rem;text-align:left}</style>
</head>
<body>
<h1>Visual approval package</h1>
<p>Generated ${manifest.generatedAt}. Candidates are not approved baselines.</p>
<table><thead><tr><th>Status</th><th>Image</th><th>Size</th><th>SHA-256</th></tr></thead><tbody>
${rows}
</tbody></table>
</body>
</html>
`
);

console.log(`Wrote visual-candidates/manifest.json and index.html (${candidates.length} candidates, ${approved.length} approved).`);
