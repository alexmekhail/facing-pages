/**
 * Makes invented-book.pdf: four pages of invented Arabic. Run from the repository root: node e2e/fixtures/make-pdf.mjs
 * Each page has its own height, which is how e2e/stub-claude.mjs tells them apart.
 */
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const font = readFileSync('node_modules/@fontsource/amiri/files/amiri-arabic-400-normal.woff2').toString('base64')
const pages = [
  ['خرجت سلمى من البيت قبل الفجر.', 'وكانت الطريق إلى الجبل طويلة، فمشت وهي تعدّ'],
  ['خطواتها حتى بلغت الصخرة البيضاء.', 'وهناك جلست تنتظر الشمس.'],
  ['ثم عادت ومعها حجر صغير.'],
  [],
]
const html = `<style>
@font-face { font-family: A; src: url(data:font/woff2;base64,${font}) }
body { margin: 0; font: 20px/2 A; direction: rtl } section { padding: 30px; break-after: page }
${pages.map((_, i) => `@page p${i + 1} { size: 400px ${500 + 20 * i}px; margin: 0 } .p${i + 1} { page: p${i + 1} }`).join('\n')}
section:last-child { break-after: auto }
</style>${pages.map((p, i) => `<section class="p${i + 1}">${p.map((t) => `<p>${t}</p>`).join('')}&nbsp;</section>`).join('')}`
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {})
const page = await browser.newPage()
await page.setContent(html)
await page.evaluate(() => document.fonts.ready)
await page.pdf({ path: 'e2e/fixtures/invented-book.pdf', preferCSSPageSize: true })
await browser.close()
