import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GeoProvider, useGeoLocation } from '../useGeoLocation';
import { DEV_COUNTRY_STORAGE_KEY } from '../../utils/geo';
import { validateDisplayNameInput } from '../../utils/displayName';

function GeoHarness() {
  const { geo } = useGeoLocation();
  return (
    <div>
      <span data-testid="geo-code">{geo.countryCode}</span>
      <span data-testid="geo-price">{geo.pricing.displayPrice}</span>
      <span data-testid="geo-currency">{geo.pricing.currency}</span>
    </div>
  );
}

describe('useGeoLocation + validateDisplayNameInput', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    window.sessionStorage?.removeItem?.(DEV_COUNTRY_STORAGE_KEY);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('loads server geo data and respects ?country=US dev override', async () => {
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      const isUS = String(url).includes('country=US');
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: {
            countryCode: isUS ? 'US' : 'IN',
            countryName: isUS ? 'United States' : 'India',
            flag: isUS ? '🇺🇸' : '🇮🇳',
            currency: isUS ? 'USD' : 'INR',
            isIndia: !isUS,
            source: isUS ? 'query-dev' : 'timezone-dev',
            pricing: {
              durationTier: '1M',
              durationLabel: '1 Month',
              durationMs: 2592000000,
              currency: isUS ? 'USD' : 'INR',
              amountSmallestUnit: isUS ? 999 : 20000,
              displayPrice: isUS ? '$9.99' : '₹200',
              localCurrencyCode: isUS ? 'USD' : 'INR',
              billingIntervalDays: 30,
              primaryProvider: isUS ? 'STRIPE' : 'RAZORPAY',
              tierLabel: isUS ? 'GLOBAL PRICING • UNITED STATES' : 'INDIA PRICING',
            },
            plansByDuration: {
              '1H': {
                durationTier: '1H',
                durationLabel: '1 Hour',
                durationMs: 3600000,
                currency: isUS ? 'USD' : 'INR',
                amountSmallestUnit: isUS ? 199 : 2900,
                displayPrice: isUS ? '$1.99' : '₹29',
                localCurrencyCode: isUS ? 'USD' : 'INR',
                billingIntervalDays: 1,
                primaryProvider: isUS ? 'STRIPE' : 'RAZORPAY',
                tierLabel: isUS ? 'GLOBAL PRICING • UNITED STATES' : 'INDIA PRICING',
              },
              '24H': {
                durationTier: '24H',
                durationLabel: '24 Hours',
                durationMs: 86400000,
                currency: isUS ? 'USD' : 'INR',
                amountSmallestUnit: isUS ? 399 : 7900,
                displayPrice: isUS ? '$3.99' : '₹79',
                localCurrencyCode: isUS ? 'USD' : 'INR',
                billingIntervalDays: 1,
                primaryProvider: isUS ? 'STRIPE' : 'RAZORPAY',
                tierLabel: isUS ? 'GLOBAL PRICING • UNITED STATES' : 'INDIA PRICING',
              },
              '1W': {
                durationTier: '1W',
                durationLabel: '1 Week',
                durationMs: 604800000,
                currency: isUS ? 'USD' : 'INR',
                amountSmallestUnit: isUS ? 599 : 12900,
                displayPrice: isUS ? '$5.99' : '₹129',
                localCurrencyCode: isUS ? 'USD' : 'INR',
                billingIntervalDays: 7,
                primaryProvider: isUS ? 'STRIPE' : 'RAZORPAY',
                tierLabel: isUS ? 'GLOBAL PRICING • UNITED STATES' : 'INDIA PRICING',
              },
              '1M': {
                durationTier: '1M',
                durationLabel: '1 Month',
                durationMs: 2592000000,
                currency: isUS ? 'USD' : 'INR',
                amountSmallestUnit: isUS ? 999 : 20000,
                displayPrice: isUS ? '$9.99' : '₹200',
                localCurrencyCode: isUS ? 'USD' : 'INR',
                billingIntervalDays: 30,
                primaryProvider: isUS ? 'STRIPE' : 'RAZORPAY',
                tierLabel: isUS ? 'GLOBAL PRICING • UNITED STATES' : 'INDIA PRICING',
              },
              '1Y': {
                durationTier: '1Y',
                durationLabel: '1 Year',
                durationMs: 31536000000,
                currency: isUS ? 'USD' : 'INR',
                amountSmallestUnit: isUS ? 5999 : 149900,
                displayPrice: isUS ? '$59.99' : '₹1,499',
                localCurrencyCode: isUS ? 'USD' : 'INR',
                billingIntervalDays: 365,
                primaryProvider: isUS ? 'STRIPE' : 'RAZORPAY',
                tierLabel: isUS ? 'GLOBAL PRICING • UNITED STATES' : 'INDIA PRICING',
              },
            },
          },
        }),
      };
    }) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/membership?country=US']}>
        <GeoProvider>
          <GeoHarness />
        </GeoProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('geo-code').textContent).toBe('US');
      expect(screen.getByTestId('geo-price').textContent).toBe('$9.99');
      expect(screen.getByTestId('geo-currency').textContent).toBe('USD');
    });
  });

  it('falls back gracefully when /api/geo fails', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Offline')) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/membership']}>
        <GeoProvider>
          <GeoHarness />
        </GeoProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const code = screen.getByTestId('geo-code').textContent;
      expect(code).toMatch(/^[A-Z]{2}$/);
    });
  });

  it('validates editable display names (2–24 alphanumeric/spaces/underscores)', () => {
    expect(validateDisplayNameInput('  Aarav_99  ')).toBe('Aarav_99');
    expect(validateDisplayNameInput('Danush Dev')).toBe('Danush Dev');
    expect(validateDisplayNameInput('A')).toBeNull();
    expect(validateDisplayNameInput('   ')).toBeNull();
    expect(validateDisplayNameInput('Bad@Name!')).toBeNull();
    expect(validateDisplayNameInput('a'.repeat(25))).toBeNull();
  });
});
