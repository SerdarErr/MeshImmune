/**
 * "Stained slide": colours taken from H&E histology staining.
 * Hematoxylin violet carries the brand, eosin pink means danger,
 * everything sits on cool slide-glass grey.
 */
export const colors = {
  glass: '#F2F1F6',
  surface: '#FFFFFF',
  sunken: '#E8E6F0',
  /** Selected row in a list: one step darker than glass. */
  picked: '#ECEAF3',
  ink: '#1B1530',
  inkSoft: '#5D5874',
  line: '#DAD7E4',
  hema: '#4330A3',
  hemaSoft: '#E4E0F7',
  eosin: '#E0437C',
  eosinSoft: '#FBE1EA',
  amber: '#D98A12',
  amberSoft: '#FBEBD2',
  cell: '#24936F',
  cellSoft: '#D9F0E7',
  white: '#FFFFFF',
};

export type Tone = { fg: string; soft: string };

export const tones = {
  high: { fg: colors.eosin, soft: colors.eosinSoft },
  medium: { fg: colors.amber, soft: colors.amberSoft },
  low: { fg: colors.hema, soft: colors.hemaSoft },
  clear: { fg: colors.cell, soft: colors.cellSoft },
} satisfies Record<string, Tone>;

export const severityColor = [colors.hema, colors.hema, colors.amber, colors.eosin];

export const fonts = {
  display: 'BricolageGrotesque_800ExtraBold',
  displayBold: 'BricolageGrotesque_700Bold',
  displayMedium: 'BricolageGrotesque_500Medium',
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemi: 'InstrumentSans_600SemiBold',
  bodyBold: 'InstrumentSans_700Bold',
};

/** Modular scale, ratio 1.25 from a 16 px base. */
export const type = {
  hero: { fontFamily: fonts.display, fontSize: 40, lineHeight: 42, letterSpacing: -1.2 },
  h1: { fontFamily: fonts.display, fontSize: 31, lineHeight: 34, letterSpacing: -0.8 },
  h2: { fontFamily: fonts.displayBold, fontSize: 25, lineHeight: 29, letterSpacing: -0.4 },
  h3: { fontFamily: fonts.displayBold, fontSize: 20, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  number: { fontFamily: fonts.display, fontSize: 32, lineHeight: 34, letterSpacing: -1 },
} as const;

export const space = (n: number) => n * 4;
export const radius = { s: 10, m: 18, l: 28, pill: 999 };
