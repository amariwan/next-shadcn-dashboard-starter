import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);

export type AppHref = React.ComponentProps<typeof Link>['href'];
export type AppRoute = Parameters<ReturnType<typeof useRouter>['push']>[0];

/**
 * Navigation data stores hrefs as plain strings (some are assembled at
 * runtime). This is the single boundary where a string becomes the typed route
 * union; every call site otherwise stays type-checked.
 */
export function toHref(url: string): AppHref {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- typed-routes boundary
  return url as AppHref;
}

/** Same boundary as {@link toHref}, for imperative `router.push`/`replace` calls. */
export function toRoute(url: string): AppRoute {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- typed-routes boundary
  return url as AppRoute;
}
