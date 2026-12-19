export interface PlatformStyle {
  letter: string;
  tileBg: string;
  textColor: string;
  barBg: string;
  softSurface: string;
}

export function getPlatformStyle(platform: string): PlatformStyle {
  const key = (platform || '').toLowerCase();
  if (key.includes('meesho')) {
    return {
      letter: 'M',
      tileBg: 'bg-gradient-to-br from-pink-500 to-rose-600 text-white',
      textColor: 'text-pink-600 dark:text-pink-400',
      barBg: 'bg-gradient-to-r from-pink-500 to-rose-500',
      softSurface: 'bg-pink-50/70 dark:bg-pink-950/25 border-pink-200/70 dark:border-pink-900/50',
    };
  }
  if (key.includes('flipkart')) {
    return {
      letter: 'F',
      tileBg: 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white',
      textColor: 'text-blue-600 dark:text-blue-400',
      barBg: 'bg-gradient-to-r from-blue-500 to-indigo-500',
      softSurface: 'bg-blue-50/70 dark:bg-blue-950/25 border-blue-200/70 dark:border-blue-900/50',
    };
  }
  if (key.includes('amazon')) {
    return {
      letter: 'A',
      tileBg: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white',
      textColor: 'text-amber-600 dark:text-amber-400',
      barBg: 'bg-gradient-to-r from-amber-500 to-orange-500',
      softSurface: 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200/70 dark:border-amber-900/50',
    };
  }
  return {
    letter: 'O',
    tileBg: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white',
    textColor: 'text-emerald-600 dark:text-emerald-400',
    barBg: 'bg-gradient-to-r from-emerald-500 to-teal-500',
    softSurface:
      'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200/70 dark:border-emerald-900/50',
  };
}
