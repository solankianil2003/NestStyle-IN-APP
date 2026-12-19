export interface ThemeColors {
  isDark: boolean;
  bg: string;
  bgSoft: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
}

export const LIGHT_COLORS: ThemeColors = {
  isDark: false,
  bg: '#EEF2FF',
  bgSoft: '#F8FAFC',
  card: '#FFFFFF',
  cardAlt: '#F1F5F9',
  border: '#E2E8F0',
  text: '#0F172A',
  muted: '#64748B',
  primary: '#4F46E5',
  primarySoft: '#E0E7FF',
  primaryText: '#FFFFFF',
  success: '#059669',
  successSoft: '#D1FAE5',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  danger: '#E11D48',
  dangerSoft: '#FFE4E6',
  info: '#0284C7',
  infoSoft: '#E0F2FE',
};

export const DARK_COLORS: ThemeColors = {
  isDark: true,
  bg: '#090D16',
  bgSoft: '#0F172A',
  card: '#111827',
  cardAlt: '#1E293B',
  border: '#1F2937',
  text: '#F8FAFC',
  muted: '#94A3B8',
  primary: '#6366F1',
  primarySoft: '#1E1B4B',
  primaryText: '#FFFFFF',
  success: '#10B981',
  successSoft: '#064E3B',
  warning: '#F59E0B',
  warningSoft: '#451A03',
  danger: '#F43F5E',
  dangerSoft: '#4C0519',
  info: '#38BDF8',
  infoSoft: '#0C4A6E',
};

export function getPlatformAccent(platform: string): { bg: string; fg: string } {
  const p = platform.toLowerCase();
  if (p.includes('meesho')) return { bg: '#FCE7F3', fg: '#BE185D' };
  if (p.includes('flipkart')) return { bg: '#DBEAFE', fg: '#1D4ED8' };
  if (p.includes('amazon')) return { bg: '#FEF3C7', fg: '#B45309' };
  return { bg: '#D1FAE5', fg: '#047857' };
}
