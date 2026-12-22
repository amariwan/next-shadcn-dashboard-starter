import type * as React from 'react';

import { cn } from '@/lib/utils';

type StatusIndicatorVariant = 'active' | 'pending' | 'inactive' | 'error';

const variantStyles: Record<StatusIndicatorVariant, { dot: string; text: string }> = {
  active: { dot: 'bg-foreground', text: 'text-foreground font-medium' },
  pending: { dot: 'border border-muted-foreground bg-transparent', text: 'text-muted-foreground' },
  inactive: { dot: 'bg-muted-foreground/40', text: 'text-muted-foreground' },
  error: { dot: 'bg-destructive', text: 'text-foreground font-medium' }
};

interface StatusIndicatorProps extends React.ComponentProps<'span'> {
  variant?: StatusIndicatorVariant;
}

export function StatusIndicator({
  variant = 'inactive',
  className,
  children,
  ...props
}: StatusIndicatorProps) {
  const styles = variantStyles[variant];

  return (
    <span className={cn('inline-flex items-center gap-1.5', styles.text, className)} {...props}>
      <span aria-hidden='true' className={cn('size-1.5 shrink-0 rounded-full', styles.dot)} />
      {children}
    </span>
  );
}
