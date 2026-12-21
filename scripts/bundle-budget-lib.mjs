/**
 * Pure budget comparison so the failure path can be tested without running a
 * full Next.js build.
 * @param {{ route: string, jsBytes: number, cssBytes: number, budget?: { jsBytes: number, cssBytes: number } }} input
 * @returns {{ ok: boolean, failures: string[] }}
 */
export function evaluateBudget({ route, jsBytes, cssBytes, budget }) {
  if (!budget) return { ok: false, failures: [`${route}: no budget configured`] };

  const failures = [];
  if (jsBytes > budget.jsBytes) {
    failures.push(`${route}: JS ${jsBytes} B exceeds budget ${budget.jsBytes} B`);
  }
  if (cssBytes > budget.cssBytes) {
    failures.push(`${route}: CSS ${cssBytes} B exceeds budget ${budget.cssBytes} B`);
  }
  return { ok: failures.length === 0, failures };
}
