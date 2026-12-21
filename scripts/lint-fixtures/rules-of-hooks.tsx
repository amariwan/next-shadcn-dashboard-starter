import * as React from 'react';

export function ConditionalHook({ enabled }: { enabled: boolean }) {
  if (enabled) {
    React.useState(0);
  }
  return null;
}
