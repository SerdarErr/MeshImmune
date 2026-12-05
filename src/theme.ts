export const colors = {
  bg: '#F4F6F3',
  surface: '#FFFFFF',
  ink: '#16211C',
  muted: '#5B6A62',
  line: '#DDE3DE',
  accent: '#1E7A5A',
  accentSoft: '#DCEFE6',
  high: '#B3261E',
  highSoft: '#FBE4E2',
  medium: '#A15C00',
  mediumSoft: '#FDEFD9',
  low: '#3C6E8F',
  lowSoft: '#E1EDF5',
};

export const levelColor = {
  high: { fg: colors.high, bg: colors.highSoft },
  medium: { fg: colors.medium, bg: colors.mediumSoft },
  low: { fg: colors.low, bg: colors.lowSoft },
} as const;

export const space = (n: number) => n * 4;
