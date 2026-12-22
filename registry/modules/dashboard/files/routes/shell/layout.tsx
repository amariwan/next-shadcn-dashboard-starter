import type { ReactNode } from 'react';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <section className='mx-auto flex w-full max-w-6xl flex-col gap-6 p-6'>{children}</section>
  );
}
