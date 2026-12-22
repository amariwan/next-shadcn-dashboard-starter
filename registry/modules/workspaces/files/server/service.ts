// @server-only
export interface Workspace {
  id: string;
  name: string;
  role: 'owner' | 'admin' | 'member';
}

export async function listWorkspaces(): Promise<Workspace[]> {
  if (!process.env.DATABASE_URL) return [];
  return [{ id: 'demo', name: 'Demo workspace', role: 'owner' }];
}
