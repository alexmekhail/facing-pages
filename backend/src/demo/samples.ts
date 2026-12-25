import { MERCHANT_PARAGRAPHS } from '../fixtureDictionary.js'

/** One paragraph of a sample book: Arabic, the rough draft, and optionally a finished review. */
export interface SampleParagraph {
  ar: string
  draft: string
  reviewed?: { text?: string; done: boolean }
}
export interface SampleBook {
  title: string
  paragraphs: SampleParagraph[]
}

/** Invented texts with deliberately rough drafts, so there is something to correct. */
const merchantReviews: SampleParagraph['reviewed'][] = [
  { text: 'Long ago, there was a merchant who traveled between cities.', done: true },
  { text: 'He had three sons who did not like to work.', done: true },
  undefined,
  { text: 'The eldest son heeded his father’s advice and went to the market.', done: false },
]

export const SAMPLE_BOOKS: SampleBook[] = [
  {
    title: 'The Merchant and His Sons',
    paragraphs: [
      ...MERCHANT_PARAGRAPHS,
      ['وفي الصباح عاد إلى أبيه وقال: لقد تعلمت أن الصبر مفتاح الفرج.', 'In the morning he returned to his father and said: I have learned that the patience key of the relief.'],
      ['فابتسم الأب وقال: هذا خير من كل الذهب.', 'The father smiled and said: This is good from all the gold.'],
    ].map(([ar, draft], i) => ({ ar: ar!, draft: draft!, reviewed: merchantReviews[i] })),
  },
  {
    title: 'Letters from Abroad',
    paragraphs: [
      { ar: 'أكتب إليك من مدينة بعيدة.', draft: 'I write to you from a far city.' },
      { ar: 'الطقس هنا بارد والناس طيبون.', draft: 'The weather here is cold and the people kind.' },
      { ar: 'أرجو أن تكون بخير.', draft: 'I hope you are good.' },
      { ar: 'سأعود قبل نهاية الشتاء.', draft: 'I will return before end of the winter.' },
      { ar: 'مع خالص المحبة.', draft: 'With sincere love.' },
    ],
  },
]

/** Offered in the app as a sample upload, so the whole upload path works without a translation engine. */
export const SAMPLE_UPLOAD: [string, string][] = [
  ['في قرية صغيرة كانت هناك بئر قديمة.', 'In a small village there was old well.'],
  ['وكان الناس يأتون إليها كل صباح.', 'And the people were coming to it every morning.'],
  ['وذات يوم جف الماء فحزن الجميع.', 'And one day the water dried and everyone became sad.'],
  ['فقالت فتاة صغيرة: لنحفر أعمق قليلًا.', 'A small girl said: Let us dig deeper a little.'],
  ['فحفروا معًا حتى عاد الماء.', 'They dug together until the water returned.'],
]
