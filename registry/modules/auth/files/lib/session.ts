// @server-only
export interface Session {
  userId: string;
  email: string;
}

/**
 * Foundation-neutral session lookup. Swap the implementation through the
 * `provider` extension point instead of editing this file.
 */
export async function getSession(): Promise<Session | null> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  return { userId: 'demo-user', email: 'demo@example.com' };
}
