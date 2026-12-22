import type { ReactNode } from 'react';
import { AxvoraProviders } from '@/generated/providers';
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
        <AxvoraProviders>{children}</AxvoraProviders>
      </body>
    </html>
  );
}
