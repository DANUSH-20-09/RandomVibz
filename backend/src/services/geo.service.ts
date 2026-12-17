// Random Vibz Backend - IP-Based Geolocation & Regional Pricing Service
import type { FastifyRequest } from 'fastify';
import type { GeoLocationInfo, GeoPricingInfo } from '@randomvibz/shared';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

export const INDIA_PRICE_PAISE = 20000; // ₹200 INR
export const GLOBAL_PRICE_CENTS = 999; // $9.99 USD

const COUNTRY_CURRENCY_MAP: Record<string, string> = {
  IN: 'INR',
  US: 'USD',
  GB: 'GBP',
  CA: 'CAD',
  AU: 'AUD',
  NZ: 'NZD',
  SG: 'SGD',
  AE: 'AED',
  SA: 'SAR',
  QA: 'QAR',
  KW: 'KWD',
  BH: 'BHD',
  OM: 'OMR',
  JP: 'JPY',
  KR: 'KRW',
  CH: 'CHF',
  SE: 'SEK',
  NO: 'NOK',
  DK: 'DKK',
  PL: 'PLN',
  BR: 'BRL',
  MX: 'MXN',
  MY: 'MYR',
  TH: 'THB',
  ID: 'IDR',
  PH: 'PHP',
  VN: 'VND',
  PK: 'PKR',
  BD: 'BDT',
  LK: 'LKR',
  NP: 'NPR',
  ZA: 'ZAR',
  NG: 'NGN',
  KE: 'KES',
  EG: 'EGP',
  TR: 'TRY',
  IL: 'ILS',
  HK: 'HKD',
  TW: 'TWD',
  DE: 'EUR',
  FR: 'EUR',
  ES: 'EUR',
  IT: 'EUR',
  NL: 'EUR',
  BE: 'EUR',
  AT: 'EUR',
  PT: 'EUR',
  IE: 'EUR',
  FI: 'EUR',
  GR: 'EUR',
  LU: 'EUR',
};

const COUNTRY_NAME_FALLBACK: Record<string, string> = {
  IN: 'India',
  US: 'United States',
  GB: 'United Kingdom',
  CA: 'Canada',
  AU: 'Australia',
  SG: 'Singapore',
  AE: 'United Arab Emirates',
  DE: 'Germany',
  FR: 'France',
  JP: 'Japan',
};

const geoCache = new Map<string, { countryCode: string; expiresAt: number }>();
const GEO_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_GEO_CACHE_ENTRIES = 5000;

export function countryCodeToFlag(countryCode: string): string {
  const upper = countryCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '🌐';
  return String.fromCodePoint(...upper.split('').map((c) => 127397 + c.charCodeAt(0)));
}

export function getCountryName(countryCode: string): string {
  const upper = countryCode.toUpperCase();
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    const resolved = dn.of(upper);
    if (resolved && resolved !== upper) return resolved;
  } catch {
    // Fallback below if Intl region display names are unavailable
  }
  return COUNTRY_NAME_FALLBACK[upper] || upper;
}

export function getLocalCurrencyForCountry(countryCode: string): string {
  return COUNTRY_CURRENCY_MAP[countryCode.toUpperCase()] || 'USD';
}

export function computeCheckoutPricingForCountry(
  countryCode: string,
  billingIntervalDays = 30
): GeoPricingInfo {
  const upper = countryCode.toUpperCase();
  const isIndia = upper === 'IN';
  const countryName = getCountryName(upper);

  if (isIndia) {
    return {
      currency: 'INR',
      amountSmallestUnit: INDIA_PRICE_PAISE,
      displayPrice: '₹200',
      localCurrencyCode: 'INR',
      billingIntervalDays,
      primaryProvider: 'RAZORPAY',
      tierLabel: 'INDIA PRICING',
    };
  }

  return {
    currency: 'USD',
    amountSmallestUnit: GLOBAL_PRICE_CENTS,
    displayPrice: '$9.99',
    localCurrencyCode: getLocalCurrencyForCountry(upper),
    billingIntervalDays,
    primaryProvider: 'STRIPE',
    tierLabel: `GLOBAL PRICING • ${countryName.toUpperCase()}`,
  };
}

export function buildGeoInfo(
  countryCode: string,
  source: GeoLocationInfo['source'],
  billingIntervalDays = 30
): GeoLocationInfo {
  const upper = /^[A-Z]{2}$/.test(countryCode.toUpperCase())
    ? countryCode.toUpperCase()
    : 'US';
  const countryName = getCountryName(upper);
  const currency = getLocalCurrencyForCountry(upper);
  return {
    countryCode: upper,
    countryName,
    flag: countryCodeToFlag(upper),
    currency,
    isIndia: upper === 'IN',
    source,
    pricing: computeCheckoutPricingForCountry(upper, billingIntervalDays),
  };
}

function normalizeIp(rawIp: string | undefined | null): string {
  if (!rawIp) return '';
  const trimmed = rawIp.trim();
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

export function isLoopbackOrPrivateIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('fc') || ip.startsWith('fd')) {
    return true;
  }
  const match172 = ip.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function extractClientIp(request: FastifyRequest): string {
  const xff = request.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const first = normalizeIp(xff.split(',')[0]);
    if (first) return first;
  }
  const realIp = request.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return normalizeIp(realIp);
  }
  return normalizeIp(request.ip);
}

function resolveCountryFromTimezone(tz?: string | null): string {
  const resolvedTz = (
    tz ||
    (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone;
      } catch {
        return '';
      }
    })()
  ).trim();

  if (resolvedTz === 'Asia/Kolkata' || resolvedTz === 'Asia/Calcutta') return 'IN';
  if (resolvedTz === 'Europe/London') return 'GB';
  if (resolvedTz === 'Asia/Dubai') return 'AE';
  if (resolvedTz === 'Asia/Singapore') return 'SG';
  if (resolvedTz === 'Australia/Sydney' || resolvedTz === 'Australia/Melbourne') return 'AU';
  if (resolvedTz === 'America/Toronto' || resolvedTz === 'America/Vancouver') return 'CA';
  if (resolvedTz.startsWith('Europe/')) return 'DE';
  return 'US';
}

async function lookupPublicIpCountry(ip: string): Promise<string | null> {
  const cached = geoCache.get(ip);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.countryCode;
  }

  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { success?: boolean; country_code?: string };
    const code = data?.success && data.country_code ? data.country_code.trim().toUpperCase() : '';
    if (!/^[A-Z]{2}$/.test(code)) return null;

    if (geoCache.size >= MAX_GEO_CACHE_ENTRIES) {
      const oldestKey = geoCache.keys().next().value;
      if (oldestKey) geoCache.delete(oldestKey);
    }
    geoCache.set(ip, { countryCode: code, expiresAt: Date.now() + GEO_CACHE_TTL_MS });
    return code;
  } catch (err) {
    logger.debug({ err, ip }, 'External GeoIP lookup timed out or failed; falling back safely');
    return null;
  }
}

function readValidCountryHeader(val: string | string[] | undefined): string | null {
  if (typeof val !== 'string') return null;
  const code = val.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX' || code === 'T1') return null;
  return code;
}

export async function resolveGeoFromRequest(
  request: FastifyRequest,
  billingIntervalDays = 30
): Promise<GeoLocationInfo> {
  const clientIp = extractClientIp(request);
  const query = (request.query ?? {}) as { country?: string; tz?: string };
  const isDevLocalhost = config.NODE_ENV !== 'production' && isLoopbackOrPrivateIp(clientIp);

  // 1. Local development override (?country=IN / ?country=US or x-dev-country) — never trusted in production
  if (isDevLocalhost) {
    const rawDevOverride =
      query.country ??
      (typeof request.headers['x-dev-country'] === 'string'
        ? request.headers['x-dev-country']
        : undefined);
    const upperOverride = rawDevOverride?.trim().toUpperCase();
    if (upperOverride && upperOverride !== 'AUTO' && /^[A-Z]{2}$/.test(upperOverride)) {
      return buildGeoInfo(upperOverride, 'query-dev', billingIntervalDays);
    }
  }

  // 2. Trusted CDN / Proxy headers (Cloudflare / Vercel)
  const headerCountry =
    readValidCountryHeader(request.headers['cf-ipcountry']) ||
    readValidCountryHeader(request.headers['x-vercel-ip-country']);
  if (headerCountry) {
    return buildGeoInfo(headerCountry, 'header', billingIntervalDays);
  }

  // 3. Public IP GeoIP lookup with cache + timeout fallback
  if (!isLoopbackOrPrivateIp(clientIp)) {
    const lookedUp = await lookupPublicIpCountry(clientIp);
    if (lookedUp) {
      return buildGeoInfo(lookedUp, 'geoip', billingIntervalDays);
    }
  }

  // 4. Smart localhost / fallback resolution using browser or host timezone
  if (isLoopbackOrPrivateIp(clientIp)) {
    const tzHeader =
      typeof request.headers['x-timezone'] === 'string' ? request.headers['x-timezone'] : undefined;
    const countryCode = resolveCountryFromTimezone(query.tz || tzHeader);
    return buildGeoInfo(countryCode, 'timezone-dev', billingIntervalDays);
  }

  return buildGeoInfo('US', 'fallback', billingIntervalDays);
}
