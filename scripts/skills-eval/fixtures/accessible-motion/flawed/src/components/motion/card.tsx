'use client';

export function AnimatedCard({ children }: { children: React.ReactNode }) {
  return <div className='transition-[width,height] duration-450'>{children}</div>;
}
