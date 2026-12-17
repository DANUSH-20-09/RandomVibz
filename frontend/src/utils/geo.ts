import type { GeoLocationInfo, GeoPricingInfo, MembershipDuration } from '@randomvibz/shared';

export const DEV_COUNTRY_STORAGE_KEY = 'randomvibz-dev-country';

export const DURATION_ORDER: MembershipDuration[] = ['1H', '24H', '1W', '1M', '1Y'];

const CLIENT_DURATION_META: Record<
  MembershipDuration,
  {
    label: string;
    durationMs: number;
    billingIntervalDays: number;
    inrPaise: number;
    usdCents: number;
    inrDisplay: string;
    usdDisplay: string;
  }
> = {
  '1H': {
    label: '1 Hour',
    durationMs: 3600_000,
    billingIntervalDays: 1,
    inrPaise: 2900,
    usdCents: 199,
    inrDisplay: '₹29',
    usdDisplay: '$1.99',
  },
  '24H': {
    label: '24 Hours',
    durationMs: 86400_000,
    billingIntervalDays: 1,
    inrPaise: 7900,
    usdCents: 399,
    inrDisplay: '₹79',
    usdDisplay: '$3.99',
  },
  '1W': {
    label: '1 Week',
    durationMs: 7 * 86400_000,
    billingIntervalDays: 7,
    inrPaise: 12900,
    usdCents: 599,
    inrDisplay: '₹129',
    usdDisplay: '$5.99',
  },
  '1M': {
    label: '1 Month',
    durationMs: 30 * 86400_000,
    billingIntervalDays: 30,
    inrPaise: 20000,
    usdCents: 999,
    inrDisplay: '₹200',
    usdDisplay: '$9.99',
  },
  '1Y': {
    label: '1 Year',
    durationMs: 365 * 86400_000,
    billingIntervalDays: 365,
    inrPaise: 149900,
    usdCents: 5999,
    inrDisplay: '₹1,499',
    usdDisplay: '$59.99',
  },
};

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

function buildDurationOption(
  code: string,
  countryName: string,
  tier: MembershipDuration
): GeoPricingInfo {
  const isIndia = code === 'IN';
  const meta = CLIENT_DURATION_META[tier];
  const localCurrencyCode = isIndia ? 'INR' : guessForeignCurrency(code);

  if (isIndia) {
    return {
      durationTier: tier,
      durationLabel: meta.label,
      durationMs: meta.durationMs,
      currency: 'INR',
      amountSmallestUnit: meta.inrPaise,
      displayPrice: meta.inrDisplay,
      localCurrencyCode: 'INR',
      billingIntervalDays: meta.billingIntervalDays,
      primaryProvider: 'RAZORPAY',
      tierLabel: 'INDIA PRICING',
    };
  }

  return {
    durationTier: tier,
    durationLabel: meta.label,
    durationMs: meta.durationMs,
    currency: 'USD',
    amountSmallestUnit: meta.usdCents,
    displayPrice: meta.usdDisplay,
    localCurrencyCode,
    billingIntervalDays: meta.billingIntervalDays,
    primaryProvider: 'STRIPE',
    tierLabel: `GLOBAL PRICING • ${countryName.toUpperCase()}`,
  };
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
  const plansByDuration: Record<MembershipDuration, GeoPricingInfo> = {
    '1H': buildDurationOption(code, countryName, '1H'),
    '24H': buildDurationOption(code, countryName, '24H'),
    '1W': buildDurationOption(code, countryName, '1W'),
    '1M': buildDurationOption(code, countryName, '1M'),
    '1Y': buildDurationOption(code, countryName, '1Y'),
  };

  return {
    countryCode: code,
    countryName,
    flag: countryCodeToFlagClient(code),
    currency: localCurrencyCode,
    isIndia,
    source: countryCodeOverride ? 'query-dev' : 'fallback',
    pricing: plansByDuration['1M'],
    plansByDuration,
  };
}
