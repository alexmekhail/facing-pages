import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

/** The whole app in a browser: real backend and PostgreSQL. Drafts come from prepared sample text. */
const openDemo = async (page: Page) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open the demo' }).click()
  await expect(page.getByRole('heading', { name: 'Your books' })).toBeVisible()
}
const openBook = async (page: Page, title: string) => {
  await page.getByRole('link', { name: title }).click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
}
const row = (page: Page, n: number) => page.getByTestId(`paragraph-${n}`)
const box = (page: Page, n: number) => row(page, n).getByRole('textbox')
const saved = (page: Page, n: number) => expect(page.getByTestId(`save-state-${n}`)).toHaveText('Saved')

test('a visitor translates the sample, reviews it all, downloads it and deletes it', async ({ page }) => {
  await openDemo(page)
  await page.getByRole('button', { name: 'Translate this sample' }).click()
  await expect(page.getByRole('heading', { name: 'The Old Well' })).toBeVisible()
  await expect(row(page, 1)).toContainText('في قرية صغيرة كانت هناك بئر قديمة.')

  // Corrections save by themselves and are marked against the draft
  await box(page, 1).fill('In a small village there was an old well.')
  await expect(row(page, 1).locator('ins')).toContainText('an')
  await saved(page, 1)
  await page.reload()
  await expect(box(page, 1)).toHaveValue('In a small village there was an old well.')

  // Keyboard: mark reviewed and move on, through the whole book
  await box(page, 1).focus()
  for (let n = 1; n <= 5; n++) {
    await expect(box(page, n)).toBeFocused()
    await page.keyboard.press('Control+Enter')
  }
  await expect(page.getByText('5 of 5 reviewed')).toBeVisible()
  await page.getByRole('button', { name: 'Finish book' }).click()
  await expect(page.getByText('You finished this book.')).toBeVisible()

  await page.getByText('Download', { exact: true }).click()
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'English only' }).click()])
  expect(file.suggestedFilename()).toBe('The Old Well.txt')
  expect(readFileSync(await file.path(), 'utf8')).toMatch(/^In a small village there was an old well\.\n\nAnd the people/)

  await page.getByRole('button', { name: 'Rename' }).click()
  await page.getByLabel('Book title').fill('The Well')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'The Well' })).toBeVisible()

  await page.getByRole('link', { name: 'Your books' }).click()
  await expect(page.getByTestId('book-list')).toContainText('Finished')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Delete The Well' }).click()
  await expect(page.getByRole('link', { name: 'The Well' })).toHaveCount(0)
})

test('fast typing across saves loses nothing', async ({ page }) => {
  await openDemo(page)
  await openBook(page, 'Letters from Abroad')
  await page.route('**/edits/me', async (route) => {
    await new Promise((r) => setTimeout(r, 400)) // slow network, so typing overlaps the save
    await route.continue()
  })
  const text = 'I am writing to you from a distant city, where the evenings are long.'
  await box(page, 1).fill('')
  await box(page, 1).pressSequentially(text, { delay: 45 })
  await saved(page, 1)
  await page.reload()
  await expect(box(page, 1)).toHaveValue(text)
})

test('leaving straight after typing still saves', async ({ page }) => {
  await openDemo(page)
  await openBook(page, 'Letters from Abroad')
  await box(page, 3).fill('I hope you are well.')
  await page.getByRole('link', { name: 'Your books' }).click()
  await openBook(page, 'Letters from Abroad')
  await expect(box(page, 3)).toHaveValue('I hope you are well.')
})

test('two tabs: the second is told, and either version can win', async ({ page, context }) => {
  await openDemo(page)
  await openBook(page, 'Letters from Abroad')
  const other = await context.newPage()
  await other.goto(page.url())
  await expect(box(other, 2)).toBeVisible()

  await box(page, 2).fill('First tab.')
  await saved(page, 2)
  await box(other, 2).fill('Second tab.')
  await expect(other.getByTestId('conflict')).toContainText('First tab.')
  await expect(box(other, 2)).toHaveValue('Second tab.')
  await other.getByRole('button', { name: 'Keep mine' }).click()
  await saved(other, 2)

  await box(page, 2).fill('First tab again.')
  await page.getByRole('button', { name: 'Use that version' }).click()
  await expect(box(page, 2)).toHaveValue('Second tab.')
})

test('visitors have separate books', async ({ page, browser }) => {
  await openDemo(page)
  await openBook(page, 'The Merchant and His Sons')
  const stranger = await (await browser.newContext()).newPage()
  await openDemo(stranger)
  await stranger.goto(page.url())
  await expect(stranger.getByRole('alert')).toContainText('Book not found')
})

test('a failed save keeps the text and can be repeated', async ({ page }) => {
  await openDemo(page)
  await openBook(page, 'Letters from Abroad')
  await page.route('**/edits/me', (r) => r.abort())
  await box(page, 1).fill('Typed while offline.')
  await expect(row(page, 1).getByRole('alert')).toContainText('Not saved')
  await page.unroute('**/edits/me')
  await page.getByRole('button', { name: 'Save again' }).click()
  await saved(page, 1)
})

test('an ended session returns to the start with an explanation', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('facing-pages-session', 'demo_expired'))
  // One fresh load of the library, as when coming back later. (Changing only the #hash and then reloading would
  // race: the message can appear before the reload, which then clears it.)
  await page.goto('about:blank')
  await page.goto('/#/library')
  await expect(page.getByRole('alert')).toContainText('Your demo session ended')
  await page.getByRole('button', { name: 'Open the demo' }).click()
  await expect(page.getByRole('heading', { name: 'Your books' })).toBeVisible()
})

test('phone width: nothing overflows', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await openDemo(page)
  await openBook(page, 'The Merchant and His Sons')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})
