import { readdirSync, readFileSync } from 'node:fs';

const WORKFLOW_DIR = '.github/workflows';
const PINNED_ACTION = /^[\w.-]+\/[\w.-]+(\/[\w.-]+)*@[0-9a-f]{40}$/;
const LOCAL_ACTION = /^\.\//;

const failures = [];
const files = readdirSync(WORKFLOW_DIR).filter((file) => /\.ya?ml$/.test(file));

function walkUses(node, file, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) walkUses(child, file, found);
    return found;
  }
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'uses' && typeof value === 'string') found.push(value);
      else walkUses(value, file, found);
    }
  }
  return found;
}

function walkRuns(node, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) walkRuns(child, found);
    return found;
  }
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'run' && typeof value === 'string') found.push(value);
      else walkRuns(value, found);
    }
  }
  return found;
}

function hasContinueOnError(node) {
  if (Array.isArray(node)) return node.some(hasContinueOnError);
  if (node && typeof node === 'object') {
    return Object.entries(node).some(([key, value]) =>
      key === 'continue-on-error' ? value === true || String(value) === 'true' : hasContinueOnError(value)
    );
  }
  return false;
}

for (const file of files) {
  const path = `${WORKFLOW_DIR}/${file}`;
  let workflow;
  try {
    workflow = Bun.YAML.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    failures.push(`${path}: invalid YAML (${error.message})`);
    continue;
  }

  if (!workflow || typeof workflow !== 'object' || !workflow.jobs) {
    failures.push(`${path}: no jobs defined`);
    continue;
  }
  if (!workflow.permissions) {
    failures.push(`${path}: missing top-level "permissions" (least privilege must be explicit)`);
  }
  if (hasContinueOnError(workflow)) {
    failures.push(`${path}: "continue-on-error: true" weakens a mandatory job`);
  }
  if (/pull_request_target/.test(readFileSync(path, 'utf8'))) {
    failures.push(`${path}: "pull_request_target" is not allowed without a security review`);
  }

  for (const action of walkUses(workflow, file)) {
    if (LOCAL_ACTION.test(action)) continue;
    if (!PINNED_ACTION.test(action)) {
      failures.push(`${path}: action "${action}" is not pinned to an immutable commit SHA`);
    }
  }

  for (const command of walkRuns(workflow)) {
    if (/\bbun install\b/.test(command) && !command.includes('--frozen-lockfile')) {
      failures.push(`${path}: "bun install" must use --frozen-lockfile`);
    }
  }
}

if (failures.length > 0) {
  console.error(`Workflow validation failed (${failures.length} issue(s)):`);
  for (const failure of failures) console.error(`x ${failure}`);
  process.exit(1);
}

console.log(`Workflows valid: ${files.length} file(s), actions SHA-pinned, permissions explicit.`);
