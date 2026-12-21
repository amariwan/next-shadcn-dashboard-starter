import 'react';

// Allow typed CSS custom properties in `style` props instead of casting every
// object literal to `React.CSSProperties`.
declare module 'react' {
  interface CSSProperties {
    [key: `--${string}`]: string | number | undefined;
  }
}
