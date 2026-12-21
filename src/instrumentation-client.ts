// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/
import * as Sentry from '@sentry/nextjs';

if (!process.env.NEXT_PUBLIC_SENTRY_DISABLED) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    // Route events through the server tunnel to bypass ad-blockers.
    tunnel: true,

    // Note: the sendDefaultPii option was removed in Sentry v11.

    // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
    tracesSampleRate: 1,

    // Setting this option to true will print useful information to the console while you're setting up Sentry.
    debug: false
  });
}

// Required by Next.js to instrument router transitions for Sentry tracing.
type RouterTransitionInstrumentation = {
  captureRouterTransitionStart: (href: string, navigationType: string) => void;
};

// The browser-only export is hidden behind conditional exports, which not every
// resolver understands, so narrow the namespace explicitly.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
export const onRouterTransitionStart = (Sentry as RouterTransitionInstrumentation)
  .captureRouterTransitionStart;
