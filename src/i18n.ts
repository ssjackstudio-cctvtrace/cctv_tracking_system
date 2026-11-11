import { useSyncExternalStore } from 'react'
import { MS, ZH } from './translations'

// Website language: English (default), 中文 (Simplified Chinese) or Bahasa Melayu (Malaysia).
// Every text on screen goes through tr('English text'); the English text is the key of the
// Chinese and Malay lists in translations.ts, and is shown as it is when no translation exists.
export type Lang = 'en' | 'zh' | 'ms'
export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'zh', label: '中文', short: '中' },
  { code: 'ms', label: 'Melayu', short: 'BM' },
]

const LANG_KEY = 'cctv_lang'
const HTML_LANG: Record<Lang, string> = { en: 'en', zh: 'zh-Hans', ms: 'ms-MY' }
const DICT: Record<Lang, Record<string, string> | null> = { en: null, zh: ZH, ms: MS }

function readLang(): Lang {
  try {
    const v = localStorage.getItem(LANG_KEY)
    return v === 'zh' || v === 'ms' ? v : 'en'
  } catch {
    return 'en'
  }
}

let current: Lang = readLang()
const listeners = new Set<() => void>()
if (typeof document !== 'undefined') document.documentElement.lang = HTML_LANG[current]

export function getLang(): Lang {
  return current
}

export function setLang(lang: Lang) {
  if (lang === current) return
  current = lang
  try {
    localStorage.setItem(LANG_KEY, lang)
  } catch {
    // storage blocked: the choice lasts until the page is reloaded
  }
  document.documentElement.lang = HTML_LANG[lang]
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

// Re-render on language change. Used at the top of the app, so the whole page redraws.
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, getLang)
}

// Translate an English text. {0}, {1}… in the text are filled with the extra values, in order.
export function tr(text: string, ...values: unknown[]): string {
  const dict = DICT[current]
  const out = (dict && dict[text]) || text
  if (!values.length) return out
  return out.replace(/\{(\d+)\}/g, (m, i) => (Number(i) < values.length ? String(values[Number(i)] ?? '') : m))
}

// Dates and times in the chosen language: "18 October 2026" / "2026年10月18日" / "18 Oktober 2026"
const DATE_LOCALE: Record<Lang, string> = { en: 'en-GB', zh: 'zh-CN', ms: 'ms-MY' }
const TIME_LOCALE: Record<Lang, string> = { en: 'en-US', zh: 'zh-CN', ms: 'ms-MY' }
const DATE_TIME_LOCALE: Record<Lang, string> = { en: 'en-MY', zh: 'zh-CN', ms: 'ms-MY' }
export const dateLocale = () => DATE_LOCALE[current]
export const timeLocale = () => TIME_LOCALE[current]
export const dateTimeLocale = () => DATE_TIME_LOCALE[current]
