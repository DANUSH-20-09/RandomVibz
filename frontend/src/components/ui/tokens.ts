export const RV_COLORS = {
  background: '#E5E5E3',
  cream: '#F4F1EB',
  surface: '#FFFFFF',
  surfaceSecondary: '#F8F8F6',
  textPrimary: '#252525',
  textSecondary: '#777777',
  accent: '#8B75D7',
  accentDark: '#745BC4',
  border: '#E4E4E2',
} as const;

export const RV_EASE = [0.22, 1, 0.36, 1] as const;

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
