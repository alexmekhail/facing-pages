const ARABIC_LETTER = /[؀-ۿݐ-ݿࢠ-ࣿ]/

export const hasArabic = (text: string): boolean => ARABIC_LETTER.test(text)
