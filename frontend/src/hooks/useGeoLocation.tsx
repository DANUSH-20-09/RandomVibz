import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { GeoLocationInfo } from '@randomvibz/shared';
import { apiUrl } from '../utils/api';
import {
  DEV_COUNTRY_STORAGE_KEY,
  checkIsDevEnvironment,
  getBrowserTimezone,
  buildClientFallbackGeo,
} from '../utils/geo';

interface GeoContextValue {
  geo: GeoLocationInfo;
  isLoading: boolean;
  isDevMode: boolean;
  devCountryOverride: string | null;
  setDevCountryOverride: (countryCode: string | null) => void;
}

const DEFAULT_GEO = buildClientFallbackGeo();

const GeoContext = createContext<GeoContextValue>({
  geo: DEFAULT_GEO,
  isLoading: false,
  isDevMode: false,
  devCountryOverride: null,
  setDevCountryOverride: () => undefined,
});

function readStoredDevCountry(isDev: boolean): string | null {
  if (!isDev || typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage?.getItem(DEV_COUNTRY_STORAGE_KEY)?.trim().toUpperCase();
    return val && /^[A-Z]{2}$/.test(val) ? val : null;
  } catch {
    return null;
  }
}

export function GeoProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const isDevMode = checkIsDevEnvironment();

  const [storedDevCountry, setStoredDevCountry] = useState<string | null>(() =>
    readStoredDevCountry(isDevMode)
  );

  // Derive active dev override synchronously from URL (?country=IN / ?country=US / ?country=auto) + session cache
  const urlCountryRaw = isDevMode
    ? new URLSearchParams(location.search).get('country')?.trim().toUpperCase()
    : undefined;
  const urlCleared = urlCountryRaw === 'AUTO' || urlCountryRaw === 'CLEAR';
  const urlOverride =
    urlCountryRaw && !urlCleared && /^[A-Z]{2}$/.test(urlCountryRaw) ? urlCountryRaw : null;
  const devCountryOverride = urlCleared ? null : urlOverride ?? storedDevCountry;

  const activeQueryKey = isDevMode ? devCountryOverride || 'auto' : 'prod';

  const [resolvedState, setResolvedState] = useState<{
    key: string | null;
    geo: GeoLocationInfo;
  }>(() => ({
    key: null,
    geo: buildClientFallbackGeo(devCountryOverride),
  }));

  // Persist URL ?country= changes to sessionStorage without touching React state in effect
  useEffect(() => {
    if (!isDevMode || !urlCountryRaw) return;
    try {
      if (urlCleared) {
        window.sessionStorage?.removeItem(DEV_COUNTRY_STORAGE_KEY);
      } else if (urlOverride) {
        window.sessionStorage?.setItem(DEV_COUNTRY_STORAGE_KEY, urlOverride);
      }
    } catch {
      // Ignore storage write restriction
    }
  }, [isDevMode, urlCountryRaw, urlCleared, urlOverride]);

  const setDevCountryOverride = useCallback(
    (countryCode: string | null) => {
      if (!isDevMode) return;
      const upper = countryCode?.trim().toUpperCase() || null;
      const valid = upper && /^[A-Z]{2}$/.test(upper) ? upper : null;
      try {
        if (valid) {
          window.sessionStorage?.setItem(DEV_COUNTRY_STORAGE_KEY, valid);
        } else {
          window.sessionStorage?.removeItem(DEV_COUNTRY_STORAGE_KEY);
        }
      } catch {
        // Ignore storage write restriction
      }
      setStoredDevCountry(valid);
      const nextParams = new URLSearchParams(location.search);
      if (nextParams.has('country')) {
        if (valid) {
          nextParams.set('country', valid);
        } else {
          nextParams.delete('country');
        }
        const nextSearch = nextParams.toString();
        navigate(
          { pathname: location.pathname, search: nextSearch ? `?${nextSearch}` : '' },
          { replace: true }
        );
      }
    },
    [isDevMode, location.pathname, location.search, navigate]
  );

  useEffect(() => {
    let cancelled = false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;

    const tz = getBrowserTimezone();
    const params = new URLSearchParams();
    if (tz) params.set('tz', tz);
    if (isDevMode && devCountryOverride) {
      params.set('country', devCountryOverride);
    }

    fetch(apiUrl(`/api/geo?${params.toString()}`), {
      signal: controller?.signal,
      headers: tz ? { 'x-timezone': tz } : undefined,
    })
      .then((res) => {
        if (!res.ok) throw new Error('Geo fetch failed');
        return res.json() as Promise<{ success?: boolean; data?: GeoLocationInfo }>;
      })
      .then((json) => {
        if (cancelled) return;
        setResolvedState({
          key: activeQueryKey,
          geo:
            json?.success && json.data
              ? json.data
              : buildClientFallbackGeo(devCountryOverride),
        });
      })
      .catch(() => {
        if (cancelled) return;
        setResolvedState({
          key: activeQueryKey,
          geo: buildClientFallbackGeo(devCountryOverride),
        });
      });

    return () => {
      cancelled = true;
      controller?.abort();
    };
  }, [activeQueryKey, devCountryOverride, isDevMode]);

  const effectiveGeo =
    resolvedState.key === activeQueryKey
      ? resolvedState.geo
      : buildClientFallbackGeo(devCountryOverride);
  const isLoading = resolvedState.key !== activeQueryKey;

  return (
    <GeoContext.Provider
      value={{
        geo: effectiveGeo,
        isLoading,
        isDevMode,
        devCountryOverride,
        setDevCountryOverride,
      }}
    >
      {children}
    </GeoContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useGeoLocation(): GeoContextValue {
  return useContext(GeoContext);
}
