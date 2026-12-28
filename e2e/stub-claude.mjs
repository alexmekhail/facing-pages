/**
 * Stands in for the Claude API in the browser tests, so they never cost money. It "reads" fixtures/invented-book.pdf
 * by page height; it proves the app's handling of pages, not how well Claude reads them.
 * POST /fail {page, status|stop_reason} makes the next read of that page fail. GET /seen lists the pages asked for.
 */
import { createServer } from 'node:http'
import { json } from 'node:stream/consumers'
import { PDFDocument } from '@cantoo/pdf-lib'

const page = (paragraphs, footnotes = [], starts = false, ends = false) => ({ paragraphs, footnotes, starts_mid_paragraph: starts, ends_mid_paragraph: ends })
const PAGES = {
  1: page(['خرجت سلمى من البيت قبل الفجر.', 'وكانت الطريق إلى الجبل طويلة، فمشت وهي تعدّ'], [], false, true),
  2: page(['خطواتها حتى بلغت الصخرة البيضاء.', 'وهناك جلست تنتظر الشمس.'], [], true),
  3: page(['ثم عادت ومعها حجر صغير.']),
  4: page([]),
}
let failures = {}
let seen = []
let open = 0
let mostOpen = 0

const reply = (res, status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
const message = (text, stop_reason = 'end_turn') => ({ stop_reason, content: [{ type: 'text', text }] })

createServer(async (req, res) => {
  if (req.url === '/fail') {
    const { page: n, ...how } = await json(req)
    failures[n] = how
    return reply(res, 200, {})
  }
  if (req.url === '/seen') {
    reply(res, 200, { pages: seen, mostOpen })
    ;[failures, seen, mostOpen] = [{}, [], 0]
    return
  }
  if (req.url !== '/v1/messages') return reply(res, 200, {})
  const { content } = (await json(req)).messages[0]
  if (typeof content === 'string') return reply(res, 200, message(`English for: ${content}`))
  mostOpen = Math.max(mostOpen, ++open)
  const pdf = await PDFDocument.load(Buffer.from(content[0].source.data, 'base64'))
  const n = Math.round((pdf.getPage(0).getHeight() / 0.75 - 500) / 20) + 1
  seen.push({ page: n, pagesInPdf: pdf.getPageCount() })
  await new Promise((r) => setTimeout(r, 250))
  open--
  const { status, stop_reason } = failures[n] ?? {}
  delete failures[n]
  if (status) return reply(res, status, {})
  const text = JSON.stringify(PAGES[n] ?? page([]))
  reply(res, 200, stop_reason ? message(text.slice(0, 40), stop_reason) : message(text))
}).listen(3999, '127.0.0.1')
