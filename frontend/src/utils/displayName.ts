export const DISPLAY_NAME_STORAGE_KEY = 'randomvibz-display-name';

export function validateDisplayNameInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 24) return null;
  if (!/^[a-zA-Z0-9 _]+$/.test(trimmed)) return null;
  return trimmed;
}

export function getSavedDisplayName(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const saved = window.localStorage?.getItem(DISPLAY_NAME_STORAGE_KEY);
    return saved ? validateDisplayNameInput(saved) ?? undefined : undefined;
  } catch {
    return undefined;
  }
}
