/**
 * Branding and identity for the starter.
 *
 * Replace these values when adapting the foundation for another product. Keep
 * product-specific copy in the i18n messages instead of this file.
 */
export const siteConfig = {
  name: 'Next.js Shadcn Dashboard Starter',
  shortName: 'Dashboard Starter',
  tagline: 'Application Foundation',
  description:
    'Modular Next.js application foundation for dashboards, SaaS, CRM, ERP and internal tools',
  url: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  links: {
    github: 'https://github.com/amariwan/next-shadcn-dashboard-starter'
  }
} as const;
