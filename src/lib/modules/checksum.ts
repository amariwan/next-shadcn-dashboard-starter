import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

/** sha256 of file or inline content, used for ownership and reproducibility checks. */
export function hashContent(content: string | Uint8Array): string {
  return createHash('sha256').update(content).digest('hex');
}

export function hashFile(file: string): string | null {
  if (!existsSync(file)) return null;
  return hashContent(readFileSync(file));
}

export function shortHash(hash: string, length = 12): string {
  return hash.slice(0, length);
}
