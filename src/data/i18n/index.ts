import type { Locale } from '../types';
import { EN_US } from './en-US';
import { PT_BR } from './pt-BR';

export type I18nKey = keyof typeof PT_BR;
export type I18nDict = Record<I18nKey, string>;

export const FORBIDDEN_EMOJI_REGEX = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{200D}\u{FE0F}]/u;

export { PT_BR, EN_US };

export function getDictionary(locale: Locale): I18nDict {
  return locale === 'en-US' ? EN_US : PT_BR;
}

export function t(
  locale: Locale,
  key: I18nKey,
  params?: Record<string, string | number>,
): string {
  const dict = getDictionary(locale);
  let template: string = dict[key] ?? PT_BR[key] ?? key;
  if (!params) return template;
  for (const [paramKey, paramValue] of Object.entries(params)) {
    template = template.replaceAll(`{${paramKey}}`, String(paramValue));
  }
  return template;
}

export function formatMoney(amount: number, locale: Locale): string {
  const rounded = Math.round(amount);
  if (locale === 'en-US') {
    const formatted = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 0,
    }).format(Math.abs(rounded));
    return rounded < 0 ? `-$${formatted}` : `$${formatted}`;
  }
  const formatted = new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 0,
  }).format(Math.abs(rounded));
  return rounded < 0 ? `-R$ ${formatted}` : `R$ ${formatted}`;
}
