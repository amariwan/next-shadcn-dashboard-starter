import { listWorkspaces } from '@/modules/workspaces/server/service';

export default async function WorkspacesPage() {
  const workspaces = await listWorkspaces();
  return (
    <div className='flex flex-col gap-2'>
      <h1 className='text-2xl font-semibold'>Workspaces</h1>
      <ul className='divide-y rounded-lg border'>
        {workspaces.map((workspace) => (
          <li key={workspace.id} className='flex items-center justify-between p-4'>
            <span>{workspace.name}</span>
            <span className='text-sm text-muted-foreground'>{workspace.role}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
