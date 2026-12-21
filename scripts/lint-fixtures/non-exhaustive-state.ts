type State = 'idle' | 'loading' | 'done';

export function label(state: State): string {
  switch (state) {
    case 'idle':
      return 'Idle';
    case 'loading':
      return 'Loading';
  }
}
