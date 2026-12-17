import type { GeoLocationInfo } from '@randomvibz/shared';

export const DEV_COUNTRY_STORAGE_KEY = 'randomvibz-dev-country';

const APPROX_USD_FX: Record<string, number> = {
  USD: 1,
  GBP: 0.79,
  EUR: 0.92,
  CAD: 1.38,
  AUD: 1.54,
  NZD: 1.68,
  SGD: 1.34,
  AED: 3.67,
  SAR: 3.75,
  JPY: 152,
  KRW: 1380,
  CHF: 0.88,
  BRL: 5.8,
  MXN: 20.1,
  MYR: 4.45,
};

export function checkIsDevEnvironment(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

export function getCurrencySymbol(currencyCode: string): string {
  try {
    const parts = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value || currencyCode;
  } catch {
    return currencyCode;
  }
}

export function formatForeignLocalEstimate(currencyCode: string, usdAmount = 9.99): string {
  const upper = currencyCode.toUpperCase();
  if (upper === 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(usdAmount);
  }
  const fx = APPROX_USD_FX[upper];
  if (fx) {
    try {
      const formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: upper,
        maximumFractionDigits: upper === 'JPY' || upper === 'KRW' ? 0 : 2,
      }).format(usdAmount * fx);
      return `~${formatted} ${upper}`;
    } catch {
      return `${upper} (${getCurrencySymbol(upper)})`;
    }
  }
  return `${upper} (${getCurrencySymbol(upper)})`;
}

function countryCodeToFlagClient(countryCode: string): string {
  const upper = countryCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '🌐';
  return String.fromCodePoint(...upper.split('').map((c) => 127397 + c.charCodeAt(0)));
}

function guessForeignCurrency(code: string): string {
  const map: Record<string, string> = {
    GB: 'GBP',
    AE: 'AED',
    CA: 'CAD',
    AU: 'AUD',
    SG: 'SGD',
    DE: 'EUR',
    FR: 'EUR',
    ES: 'EUR',
    IT: 'EUR',
    NL: 'EUR',
    JP: 'JPY',
  };
  return map[code] || 'USD';
}

export function buildClientFallbackGeo(countryCodeOverride?: string | null): GeoLocationInfo {
  const tz = getBrowserTimezone();
  const tzIndia = tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta';
  const code =
    countryCodeOverride && /^[A-Z]{2}$/.test(countryCodeOverride)
      ? countryCodeOverride
      : tzIndia
      ? 'IN'
      : 'US';
  const isIndia = code === 'IN';

  let countryName = isIndia ? 'India' : code === 'US' ? 'United States' : code;
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    const resolved = dn.of(code);
    if (resolved) countryName = resolved;
  } catch {
    // Fallback cleanly in older JS runtimes
  }

  const localCurrencyCode = isIndia ? 'INR' : guessForeignCurrency(code);

  return {
    countryCode: code,
    countryName,
    flag: countryCodeToFlagClient(code),
    currency: localCurrencyCode,
    isIndia,
    source: countryCodeOverride ? 'query-dev' : 'fallback',
    pricing: isIndia
      ? {
          currency: 'INR',
          amountSmallestUnit: 20000,
          displayPrice: '₹200',
          localCurrencyCode: 'INR',
          billingIntervalDays: 30,
          primaryProvider: 'RAZORPAY',
          tierLabel: 'INDIA PRICING',
        }
      : {
          currency: 'USD',
          amountSmallestUnit: 999,
          displayPrice: '$9.99',
          localCurrencyCode,
          billingIntervalDays: 30,
          primaryProvider: 'STRIPE',
          tierLabel: `GLOBAL PRICING • ${countryName.toUpperCase()}`,
        },
  };
}
