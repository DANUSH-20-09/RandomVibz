export const RV_COLORS = {
  background: '#E5E5E3',
  cream: '#F8F7F3',
  surface: '#FFFFFF',
  surfaceSecondary: '#F8F7F3',
  textPrimary: '#292929',
  textSecondary: '#6B6B68',
  accent: '#8B79D9',
  accentDark: '#7663C9',
  border: 'rgba(255, 255, 255, 0.72)',
} as const;

export const RV_EASE = [0.22, 1, 0.36, 1] as const;

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
