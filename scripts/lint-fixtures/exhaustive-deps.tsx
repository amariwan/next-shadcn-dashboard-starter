import * as React from 'react';

export function MissingDependency({ value }: { value: number }) {
  React.useEffect(() => {
    document.title = String(value);
  }, []);
  return null;
}
