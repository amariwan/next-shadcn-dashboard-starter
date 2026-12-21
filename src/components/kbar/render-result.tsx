import { KBarResults, useMatches } from 'kbar';
import type { ActionId, ActionImpl } from 'kbar';
import ResultItem from './result-item';

function renderResultItem(
  item: ActionImpl | string,
  active: boolean,
  rootActionId: ActionId | null | undefined
) {
  if (typeof item === 'string') {
    return <div className='text-muted-foreground px-4 py-2 text-sm uppercase'>{item}</div>;
  }
  return <ResultItem action={item} active={active} currentRootActionId={rootActionId ?? ''} />;
}

export default function RenderResults() {
  const { results, rootActionId } = useMatches();
  return (
    <KBarResults
      items={results}
      onRender={({ item, active }) => renderResultItem(item, active, rootActionId)}
    />
  );
}
