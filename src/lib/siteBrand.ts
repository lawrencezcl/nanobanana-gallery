export interface SiteBrand {
  brandName: string;
  brandStem: string;
  brandTld: string;
  domain: string;
  origin: string;
}

export const DEFAULT_SITE_ORIGIN = 'https://bananagallery.art';

const KNOWN_BRANDS: Record<string, Omit<SiteBrand, 'origin'>> = {
  'bananagallery.art': {
    brandName: 'BananaGallery.art',
    brandStem: 'BananaGallery',
    brandTld: '.art',
    domain: 'bananagallery.art',
  },
  'bananagallery.site': {
    brandName: 'BananaGallery.site',
    brandStem: 'BananaGallery',
    brandTld: '.site',
    domain: 'bananagallery.site',
  },
  'bananagallery.cn': {
    brandName: 'BananaGallery.cn',
    brandStem: 'BananaGallery',
    brandTld: '.cn',
    domain: 'bananagallery.cn',
  },
  'nanobananagallery.com': {
    brandName: 'NanoBananaGallery.com',
    brandStem: 'NanoBananaGallery',
    brandTld: '.com',
    domain: 'nanobananagallery.com',
  },
};

function extractHostAndOrigin(input?: string): { host: string; origin: string } {
  if (!input || !input.trim()) {
    return { host: 'bananagallery.art', origin: DEFAULT_SITE_ORIGIN };
  }
  const raw = input.trim();
  try {
    const parsed = raw.includes('://') ? new URL(raw) : new URL(`https://${raw}`);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const origin = `${parsed.protocol}//${parsed.host}`.replace(/\/+$/, '');
    return { host, origin };
  } catch {
    const cleanHost = raw.toLowerCase().replace(/^www\./, '').split('/')[0] || 'bananagallery.art';
    return { host: cleanHost, origin: `https://${cleanHost}` };
  }
}

/**
 * Resolves the active site brand (wordmark stem, TLD suffix, display name, domain, and origin)
 * dynamically from the current request/browser host so multi-domain deployments never hardcode a single domain.
 */
export function resolveSiteBrand(hostOrOrigin?: string): SiteBrand {
  const { host, origin } = extractHostAndOrigin(hostOrOrigin);

  const known = KNOWN_BRANDS[host];
  if (known) {
    return {
      ...known,
      origin: `https://${known.domain}`,
    };
  }

  // Local development, preview *.pages.dev, or AI Studio container hostnames -> clean neutral brand
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.run.app') ||
    !host.includes('.')
  ) {
    return {
      brandName: 'BananaGallery',
      brandStem: 'BananaGallery',
      brandTld: '',
      domain: host,
      origin,
    };
  }

  // Any future custom domain automatically formats cleanly from its hostname
  const lastDot = host.lastIndexOf('.');
  const stem = lastDot > 0 ? host.slice(0, lastDot) : host;
  const tld = lastDot > 0 ? host.slice(lastDot) : '';
  return {
    brandName: host,
    brandStem: stem,
    brandTld: tld,
    domain: host,
    origin: `https://${host}`,
  };
}

export function getCurrentSiteBrand(): SiteBrand {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return resolveSiteBrand(window.location.origin);
  }
  return resolveSiteBrand(DEFAULT_SITE_ORIGIN);
}
