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
              currency: isUS ? 'USD' : 'INR',
              amountSmallestUnit: isUS ? 999 : 20000,
              displayPrice: isUS ? '$9.99' : '₹200',
              localCurrencyCode: isUS ? 'USD' : 'INR',
              billingIntervalDays: 30,
              primaryProvider: isUS ? 'STRIPE' : 'RAZORPAY',
              tierLabel: isUS ? 'GLOBAL PRICING • UNITED STATES' : 'INDIA PRICING',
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
