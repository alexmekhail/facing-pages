/**
 * Reads up to 5 pages of a real PDF with the REAL, PAID Claude API and puts the Arabic beside each page, to judge accuracy by eye.
 * Uses the same transcriber as the app. Everything it writes goes to private-samples/, which is git-ignored.
 *
 *   npm run compare-pdf -- ../private-samples/book.pdf 1-3 [model,model]     (needs ANTHROPIC_API_KEY)
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PDFDocument } from '@cantoo/pdf-lib'
import { ClaudePageTranscriber } from '../src/providers/claudePageTranscriber.js'

const MAX_PAGES = 5
/** Dollars per million tokens, input and output (checked 2026-12-28). */
const PRICES: Record<string, [number, number]> = { 'claude-haiku-5-5': [0.1, 0.5], 'claude-sonnet-5-6': [2, 10] }

function stop(message: string): never {
  console.error(message)
  process.exit(1)
}

const [file, range = '1', modelList = 'claude-haiku-5-5,claude-sonnet-5-6'] = process.argv.slice(2)
const apiKey = process.env.ANTHROPIC_API_KEY
if (!file) stop('Usage: npm run compare-pdf -- <file.pdf> <from-to> [model,model]')
if (!apiKey) stop('Set ANTHROPIC_API_KEY first.')
const [from = 1, to = from] = range.split('-').map(Number)
const models = modelList.split(',')
const source = await PDFDocument.load(await readFile(file), { password: '', updateMetadata: false })
if (!(from >= 1 && to >= from && to <= source.getPageCount())) stop(`Choose pages between 1 and ${source.getPageCount()}, such as 1-3.`)
if (to - from + 1 > MAX_PAGES) stop(`Choose up to ${MAX_PAGES} pages: every page is paid for.`)

// Look at each reply for its real token use, which the app itself doesn't need.
let usage = { input_tokens: 0, output_tokens: 0 }
const realFetch = globalThis.fetch
globalThis.fetch = async (...args) => {
  const res = await realFetch(...args)
  const body = (await res
    .clone()
    .json()
    .catch(() => ({}))) as { usage?: typeof usage; error?: { message?: string } }
  if (body.usage) usage = body.usage
  if (body.error?.message) console.error(`  API: ${body.error.message}`)
  return res
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const out = path.join(root, 'private-samples', 'comparison')
await mkdir(out, { recursive: true })
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const lines = (kind: string, entries: string[]) => entries.map((p) => `<p class="${kind}" dir="rtl" lang="ar">${html(p)}</p>`).join('')
let total = 0
let rows = ''
for (let n = from; n <= to; n++) {
  const single = await PDFDocument.create()
  single.addPage((await single.copyPages(source, [n - 1]))[0]!)
  const pdf = Buffer.from(await single.save())
  await writeFile(path.join(out, `page-${n}.pdf`), pdf)
  let cells = `<td><iframe src="page-${n}.pdf#toolbar=0&view=FitH" title="Page ${n}"></iframe></td>`
  for (const model of models) {
    usage = { input_tokens: 0, output_tokens: 0 }
    const started = Date.now()
    let text: string
    try {
      const page = await new ClaudePageTranscriber(apiKey, model, process.env.ANTHROPIC_BASE_URL || undefined).transcribe(pdf)
      const joins = [page.startsMidParagraph && 'starts mid-paragraph', page.endsMidParagraph && 'ends mid-paragraph'].filter(Boolean).join(', ')
      text = `<small>${joins || 'no paragraph runs over the page'}</small>${lines('text', page.paragraphs)}${lines('note', page.footnotes)}`
    } catch (err) {
      text = `<strong>Failed: ${html((err as Error).message)}</strong>`
      console.error(`  Failed: ${(err as Error).message}`)
    }
    const [input, output] = PRICES[model] ?? [NaN, NaN]
    const cost = (usage.input_tokens * input + usage.output_tokens * output) / 1e6
    total += cost
    const facts = `${usage.input_tokens} tokens in, ${usage.output_tokens} out, $${cost.toFixed(4)}, ${((Date.now() - started) / 1000).toFixed(1)} s`
    console.log(`Page ${n}, ${model}: ${facts}`)
    cells += `<td>${text}<small>${facts}</small></td>`
  }
  rows += `<tr>${cells}</tr>`
}
await writeFile(
  path.join(out, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>PDF reading check</title><style>
body{font:15px system-ui;margin:16px}table{border-collapse:collapse;width:100%;table-layout:fixed}td,th{border:1px solid #ccc;padding:12px;vertical-align:top;text-align:left}
iframe{width:100%;height:85vh;border:0}p{font:24px/1.9 Amiri,"Geeza Pro","Traditional Arabic",serif;margin:0 0 .7em}p.note{font-size:18px;color:#555}small{color:#555;display:block}</style>
<table><tr><th>Original</th>${models.map((m) => `<th>${html(m)}</th>`).join('')}</tr>${rows}</table>`,
)
console.log(`Total: $${total.toFixed(4)}`)
console.log(`Open ${path.join(out, 'index.html')}`)
