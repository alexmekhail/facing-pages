import { readFileSync } from 'node:fs'
import { PDFDocument } from '@cantoo/pdf-lib'
import { expect, test, type Page } from '@playwright/test'
import type { PageText } from '../src/api'
import { countParagraphs, joinPages } from '../src/pages'

/** Reading PDFs, from the file to the translated book. Claude is e2e/stub-claude.mjs. */
const BOOK = 'e2e/fixtures/invented-book.pdf'
const STUB = 'http://127.0.0.1:3999'
const JOINED = 'وكانت الطريق إلى الجبل طويلة، فمشت وهي تعدّ خطواتها حتى بلغت الصخرة البيضاء.'
const failNext = (page: number, how: object) => fetch(`${STUB}/fail`, { method: 'POST', body: JSON.stringify({ page, ...how }) })
const seen = async () => (await fetch(`${STUB}/seen`)).json() as Promise<{ pages: { page: number; pagesInPdf: number }[]; mostOpen: number }>

const open = async (page: Page) => {
  await seen() // also resets the stub
  await page.goto('/')
  await page.getByRole('button', { name: 'Open the demo' }).click()
  await expect(page.getByRole('heading', { name: 'Your books' })).toBeVisible()
}
const panel = (page: Page) => page.getByTestId('pdf-pages')
const arabic = (page: Page) => page.getByLabel('Arabic text')
const choose = (page: Page, file: string | { name: string; mimeType: string; buffer: Buffer } = BOOK) =>
  panel(page).locator('input[type=file]').setInputFiles(file)
const range = async (page: Page, from: number, to: number) => {
  await page.getByLabel('From page').fill(String(from))
  await page.getByLabel('To page').fill(String(to))
}
const asFile = (data: Uint8Array | string, name = 'book.pdf') => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(data as string) })
const blankPdf = async (pages: number, password?: { userPassword: string; ownerPassword: string }) => {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++) doc.addPage([300, 300])
  if (password) doc.encrypt(password)
  return doc.save()
}

test('a PDF becomes Arabic text to check, then a translated book', async ({ page }) => {
  const uploads: string[] = []
  page.on('request', (r) => void (r.method() === 'POST' && uploads.push(new URL(r.url()).pathname)))
  await open(page)
  await expect(panel(page)).toContainText('Anthropic’s Claude')
  await choose(page)
  await expect(panel(page)).toContainText('invented-book.pdf, 4 pages')
  await range(page, 1, 3)
  await page.getByRole('button', { name: 'Read 3 pages' }).click()
  await expect(page.getByRole('progressbar', { name: /of 3 pages read/ })).toBeVisible()
  await expect(arabic(page)).toHaveValue(['خرجت سلمى من البيت قبل الفجر.', JOINED, 'وهناك جلست تنتظر الشمس.', 'ثم عادت ومعها حجر صغير.'].join('\n\n'))
  await expect(panel(page).getByRole('status')).toContainText('Check it against the PDF')
  await expect(page.getByTestId('paragraph-count')).toContainText('4 of')
  await expect(page.getByLabel('Title')).toHaveValue('invented-book')
  expect(uploads).not.toContain('/api/v1/books') // nothing is translated yet
  const { pages } = await seen()
  expect(pages.map((p) => p.page).sort()).toEqual([1, 2, 3])
  expect(pages.every((p) => p.pagesInPdf === 1)).toBe(true)

  await arabic(page).fill((await arabic(page).inputValue()).replace('صغير', 'أبيض'))
  await page.getByRole('button', { name: 'Translate', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'invented-book' })).toBeVisible()
  await expect(page.getByTestId('paragraph-2')).toContainText(JOINED)
  await expect(page.getByTestId('paragraph-4')).toContainText('ثم عادت ومعها حجر أبيض.')
  await expect(page.getByTestId('paragraph-4').getByRole('textbox')).toHaveValue(/^English for: /)
})

test('a failed page is named and read again on its own', async ({ page }) => {
  await open(page)
  await failNext(2, { status: 529 })
  await choose(page)
  await range(page, 1, 3)
  await page.getByRole('button', { name: 'Read 3 pages' }).click()
  await expect(panel(page).getByRole('alert')).toContainText('Page 2: Claude is busy right now')
  await expect(arabic(page)).toHaveValue('') // the rest is not passed off as the whole
  await seen()
  await page.getByRole('button', { name: 'Read page 2 again' }).click()
  await expect(arabic(page)).toHaveValue(new RegExp(JOINED))
  expect((await seen()).pages.map((p) => p.page)).toEqual([2])
})

test('a cut-off page is a failure, and going on without it leaves a note', async ({ page }) => {
  await open(page)
  await failNext(2, { stop_reason: 'max_tokens' })
  await choose(page)
  await range(page, 1, 3)
  await page.getByRole('button', { name: 'Read 3 pages' }).click()
  await expect(panel(page).getByRole('alert')).toContainText('Page 2: Claude’s copy of this page was cut off')
  await page.getByRole('button', { name: 'Use the pages that were read' }).click()
  await expect(arabic(page)).toHaveValue(/تعدّ\n\n\[لم تُقرأ الصفحة 2\]\n\nثم عادت/)
})

test('text already in the box is replaced only on request', async ({ page }) => {
  await open(page)
  await arabic(page).fill('نص كتبته بنفسي.')
  await choose(page)
  await range(page, 3, 3)
  await page.getByRole('button', { name: 'Read page', exact: true }).click()
  await expect(page.getByTestId('pdf-ready')).toContainText('already has text')
  await expect(arabic(page)).toHaveValue('نص كتبته بنفسي.')
  await page.getByRole('button', { name: 'Add below the text' }).click()
  await expect(arabic(page)).toHaveValue('نص كتبته بنفسي.\n\nثم عادت ومعها حجر صغير.')
  await page.getByRole('button', { name: 'Read page', exact: true }).click()
  await page.getByRole('button', { name: 'Replace the text' }).click()
  await expect(arabic(page)).toHaveValue('ثم عادت ومعها حجر صغير.')
})

test('files that can’t be read are explained before anything is sent', async ({ page }) => {
  await open(page)
  const says = (text: string) => expect(panel(page).getByRole('alert')).toContainText(text)
  await choose(page, asFile('just text'))
  await says('not a PDF')
  await choose(page, asFile(await blankPdf(1, { userPassword: 'x', ownerPassword: 'y' })))
  await says('password-protected')
  const whole = readFileSync(BOOK)
  await choose(page, asFile(whole.subarray(0, whole.length / 2)))
  await says('damaged or incomplete')
  await choose(page, asFile('%PDF-1.7\nnonsense\n%%EOF'))
  await says('damaged or incomplete')
  expect((await seen()).pages).toEqual([])

  // Restricted printing or copying is not a password: any viewer opens such a file
  await choose(page, asFile(await blankPdf(12, { userPassword: '', ownerPassword: 'y' })))
  await expect(panel(page)).toContainText('12 pages')
  await expect(page.getByLabel('To page')).toHaveValue('10')
  await page.getByLabel('To page').fill('12')
  await says('That is 12 pages. Choose up to 10 at a time.')
  await expect(page.getByRole('button', { name: 'Read page', exact: true })).toBeDisabled()
  await page.getByLabel('To page').fill('13')
  await says('Choose pages between 1 and 12')

  // Eight blank pages: four at a time, and no Arabic
  await range(page, 1, 8)
  await page.getByRole('button', { name: 'Read 8 pages' }).click()
  await says('No Arabic text was found on these pages.')
  const { pages, mostOpen } = await seen()
  expect(pages).toHaveLength(8)
  expect(mostOpen).toBe(4)
})

test('the daily limit is said once and stops the remaining pages', async ({ page }) => {
  await open(page)
  let asked = 0
  await page.route('**/pdf-pages', (r) => {
    asked++
    return r.fulfill({ status: 429, json: { error: { code: 'pdf_daily_limit', message: 'The demo has read as many PDF pages as it can today.' } } })
  })
  await choose(page, asFile(await blankPdf(9)))
  await page.getByRole('button', { name: 'Read 9 pages' }).click()
  await expect(panel(page).getByRole('alert')).toHaveText('Pages 1, 2, 3, 4, 5, 6, 7, 8, 9: The demo has read as many PDF pages as it can today.')
  expect(asked).toBeLessThanOrEqual(4)
})

test('a page over the size limit is not sent', async ({ page }) => {
  await page.route('**/api/v1/demo', async (r) => {
    const info = await (await r.fetch()).json()
    return r.fulfill({ json: { ...info, pdf: { ...info.pdf, max_page_bytes: 5000 } } })
  })
  await open(page)
  await choose(page)
  await range(page, 1, 1)
  await page.getByRole('button', { name: 'Read page', exact: true }).click()
  await expect(panel(page).getByRole('alert')).toContainText('Page 1: This page is larger than')
  expect((await seen()).pages).toEqual([])
})

test('too many paragraphs: the count says so and Translate waits', async ({ page }) => {
  await page.route('**/api/v1/demo', async (r) => r.fulfill({ json: { ...(await (await r.fetch()).json()), max_paragraphs: 3 } }))
  await open(page)
  await arabic(page).fill('أ\n\nب\n\nج\n\nد')
  await expect(page.getByTestId('paragraph-count')).toHaveText('4 of 3 paragraphs')
  await expect(page.getByRole('alert')).toContainText('second book')
  await expect(page.getByRole('button', { name: 'Translate', exact: true })).toBeDisabled()
  await arabic(page).fill('أ\n\nب\n\nج')
  await expect(page.getByRole('button', { name: 'Translate', exact: true })).toBeEnabled()
})

test('no API key: no PDF option', async ({ page }) => {
  await page.route('**/api/v1/demo', async (r) => r.fulfill({ json: { ...(await (await r.fetch()).json()), real_engine: false, pdf: null } }))
  await open(page)
  await expect(page.getByRole('button', { name: 'Translate this sample' })).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
})

test('phone width: the PDF controls fit', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await open(page)
  await failNext(2, { status: 529 })
  await choose(page)
  await page.getByRole('button', { name: 'Read 4 pages' }).click()
  await expect(page.getByRole('button', { name: 'Read page 2 again' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})

test.describe('joining pages', () => {
  const text = (paragraphs: string[], more: Partial<PageText> = {}): PageText => ({ paragraphs, footnotes: [], starts_mid_paragraph: false, ends_mid_paragraph: false, ...more })
  const join = (...pages: (PageText | null)[]) => joinPages(pages.map((t, i) => ({ number: i + 1, text: t }))).split('\n\n')
  const starts = { starts_mid_paragraph: true }
  const ends = { ends_mid_paragraph: true }

  test('joins only when both pages agree', () => {
    expect(join(text(['a', 'b'], ends), text(['c', 'd'], starts))).toEqual(['a', 'b c', 'd'])
    expect(join(text(['a'], ends), text(['b']))).toEqual(['a', 'b'])
    expect(join(text(['a']), text(['b'], starts))).toEqual(['a', 'b'])
  })
  test('follows a paragraph over three pages and past a picture', () => {
    expect(join(text(['a'], ends), text(['b'], { ...starts, ...ends }), text([]), text(['c'], starts))).toEqual(['a b c'])
  })
  test('puts footnotes after the joined paragraph', () => {
    expect(join(text(['a'], { ...ends, footnotes: ['1'] }), text(['b', 'c'], { ...starts, footnotes: ['2'] }))).toEqual(['a b', '1', 'c', '2'])
  })
  test('never joins across a page that was not read', () => {
    expect(join(text(['a'], ends), null, text(['b'], starts))).toEqual(['a', '[لم تُقرأ الصفحة 2]', 'b'])
  })
  test('counts paragraphs as the server does', () => {
    expect(countParagraphs(' a\nb\r\n \t\r\nc\n\n\n\n')).toBe(2)
    expect(countParagraphs(' \n\n ')).toBe(0)
  })
})
