const ready = Promise.resolve(true);

export function run(): void {
  if (ready) return;
}
