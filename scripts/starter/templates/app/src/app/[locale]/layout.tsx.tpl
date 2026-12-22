import type { ReactNode } from 'react';
import { StarterProviders } from '@/generated/providers';
import '../globals.css';

export default async function LocaleLayout({
  children,
  params
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return (
    <html lang={locale}>
      <body>
        <StarterProviders>{children}</StarterProviders>
      </body>
    </html>
  );
}
