/**
 * Absolute origin of this application, used for links in emails and for
 * server-side API calls. Keep one implementation so a missing env var cannot
 * silently point different features at different hosts.
 */
export function getAppUrl(): string {
  if (process.env.NEXTAUTH_URL) return process.env.NEXTAUTH_URL;
  if (process.env.AUTH_URL) return process.env.AUTH_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}
