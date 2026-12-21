import { getRequestConfig } from 'next-intl/server';
import { routing, type Locale } from './routing';

// Each JSON module keeps its own inferred shape, and the exhaustive switch
// gives every locale a concrete return type instead of a dynamic-import `any`.
async function loadMessages(locale: Locale) {
  switch (locale) {
    case 'en':
      return (await import('../../messages/en.json')).default;
    case 'de':
      return (await import('../../messages/de.json')).default;
    case 'fr':
      return (await import('../../messages/fr.json')).default;
    case 'es':
      return (await import('../../messages/es.json')).default;
    case 'uk':
      return (await import('../../messages/uk.json')).default;
    default: {
      const unreachable: never = locale;
      return unreachable;
    }
  }
}

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale =
    routing.locales.find((candidate) => candidate === requested) ?? routing.defaultLocale;

  return {
    locale,
    messages: await loadMessages(locale),
    formats: {
      dateTime: {
        short: {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        },
        medium: {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: 'numeric',
          minute: 'numeric'
        },
        long: {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          hour: 'numeric',
          minute: 'numeric',
          second: 'numeric'
        },
        time: {
          hour: 'numeric',
          minute: 'numeric'
        }
      },
      number: {
        currency: {
          style: 'currency',
          currency: 'USD'
        },
        currencyEUR: {
          style: 'currency',
          currency: 'EUR'
        },
        percent: {
          style: 'percent',
          minimumFractionDigits: 1,
          maximumFractionDigits: 1
        },
        decimal: {
          style: 'decimal',
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        },
        compact: {
          notation: 'compact'
        }
      }
    }
  };
});
