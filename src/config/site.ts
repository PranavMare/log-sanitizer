export function getSiteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return 'http://localhost:3000';
}

export const siteConfig = {
  name: 'LogSanitizer',
  tagline: 'Client-Side Log, JSON & Secret Redaction',
  description:
    'Zero-network, deterministic log and JSON sanitizer running 100% in your browser with strict CSP, Luhn & ReDoS protection, and reversible local mapping.',
  author: 'Pranav Mare',
  portfolioUrl: 'https://pranavmare.dev',
  githubUrl: 'https://github.com/PranavMare/log-sanitizer',
} as const;
