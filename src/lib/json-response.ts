import { z } from 'zod';

export const errorEnvelopeSchema = z.object({ error: z.string().optional() });

/**
 * Reads a JSON response as `unknown` so callers must validate it with a
 * domain schema before use.
 */
export async function readJson(response: Response): Promise<unknown> {
  const body: unknown = await response.json();
  return body;
}

export async function readJsonOrEmpty(response: Response): Promise<unknown> {
  try {
    return await readJson(response);
  } catch {
    return {};
  }
}

export async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  const parsed = errorEnvelopeSchema.safeParse(await readJsonOrEmpty(response));
  return (parsed.success ? parsed.data.error : undefined) ?? fallback;
}
