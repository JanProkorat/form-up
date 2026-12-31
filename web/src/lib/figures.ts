import i18n from '@/i18n';

/** A figure with the app language's decimal separator and no grouping, so it reads back as the same number. */
export function numberText(value: number): string {
  return new Intl.NumberFormat(i18n.language, { useGrouping: false, maximumFractionDigits: 20 }).format(value);
}

/** A typed figure with the app language's decimal separator, whichever of the two was typed. */
export function decimalText(typed: string): string {
  return typed.replace(/[.,]/, numberText(1.5).charAt(1));
}
