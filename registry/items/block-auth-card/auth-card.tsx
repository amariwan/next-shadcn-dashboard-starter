import { EmptyState } from '@/components/ui/empty-state';

export function AuthCard({ children }: { children?: React.ReactNode }) {
  return (
    <section className='mx-auto w-full max-w-sm rounded-xl border p-6'>
      <h1 className='mb-4 text-lg font-semibold'>Sign in</h1>
      {children ?? <EmptyState title='No sign-in method configured' />}
    </section>
  );
}
