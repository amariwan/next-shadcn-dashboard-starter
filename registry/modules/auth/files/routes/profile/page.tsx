import { getSession } from '@/modules/auth/lib/session';

export default async function ProfilePage() {
  const session = await getSession();
  return (
    <div className='flex flex-col gap-2'>
      <h1 className='text-2xl font-semibold'>Profile</h1>
      <p className='text-muted-foreground'>
        {session ? `Signed in as ${session.email}` : 'No active session.'}
      </p>
    </div>
  );
}
