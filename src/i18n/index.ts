import { de } from './de';
import { en, type Dict, type Key } from './en';
import { es } from './es';
import { fr } from './fr';
import { pt } from './pt';
import { tr } from './tr';

export type Lang = 'en' | 'tr' | 'es' | 'de' | 'fr' | 'pt';

/** Each language is listed by its own name so people can find theirs. */
export const LANGUAGES: { code: Lang; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'tr', name: 'Türkçe' },
  { code: 'es', name: 'Español' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'pt', name: 'Português' },
];

const DICTS: Record<Lang, Dict> = { en, tr, es, de, fr, pt };

export function isLang(x: unknown): x is Lang {
  return typeof x === 'string' && x in DICTS;
}

export type Translate = (key: Key, params?: Record<string, string | number>) => string;

export function translator(lang: Lang): Translate {
  const dict = DICTS[lang] ?? en;
  return (key, params) => {
    let s: string = dict[key] ?? en[key] ?? key;
    if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

export type { Key };
