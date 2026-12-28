import { useEffect, useRef, useState } from 'react'
import { api, ApiError, type PageText, type PdfInfo } from '../api'
import { joinPages } from '../pages'
import { openPdf, type OpenPdf } from '../pdf'
import { ErrorNotice, Notice, Progress } from './ui'

interface PageState {
  number: number
  text?: PageText
  error?: ApiError
}

const AT_ONCE = 4
/** Reading the same page again would fail the same way. */
const FINAL = ['page_too_large', 'pdf_damaged']
const empty = (t?: PageText) => !!t && t.paragraphs.length + t.footnotes.length === 0
const list = (pages: PageState[]) => `${pages.length === 1 ? 'Page' : 'Pages'} ${pages.map((p) => p.number).join(', ')}`

/** Choose a PDF and a page range; the pages come back as Arabic text for the box. Nothing is translated here. */
export function PdfPages({
  limits,
  hasText,
  disabled,
  onBusy,
  onText,
}: {
  limits: PdfInfo
  /** The box already holds something, so ask before replacing it. */
  hasText: boolean
  disabled: boolean
  onBusy: (busy: boolean) => void
  onText: (text: string, how: 'replace' | 'append', fileName: string) => void
}) {
  const [pdf, setPdf] = useState<(OpenPdf & { name: string }) | null>(null)
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [from, setFrom] = useState('1')
  const [to, setTo] = useState('1')
  const [pages, setPages] = useState<PageState[]>([])
  const [reading, setReading] = useState(false)
  const [delivered, setDelivered] = useState(false)
  const gone = useRef(false)
  const boxHasText = useRef(hasText) // it can change while pages are being read
  boxHasText.current = hasText
  useEffect(() => {
    gone.current = false
    return () => void (gone.current = true)
  }, [])

  const choose = async (file: File) => {
    setOpening(true)
    setPdf(null)
    setPages([])
    setError(null)
    try {
      const opened = await openPdf(file)
      setPdf({ ...opened, name: file.name })
      setFrom('1')
      setTo(String(Math.min(opened.pageCount, limits.max_pages)))
    } catch (e) {
      setError(e as ApiError)
    }
    setOpening(false)
  }

  const first = Number(from)
  const last = Number(to)
  const count = last - first + 1
  const rangeError = !pdf
    ? null
    : !(Number.isInteger(first) && Number.isInteger(last) && first >= 1 && last <= pdf.pageCount && count >= 1)
      ? `Choose pages between 1 and ${pdf.pageCount}, first page first.`
      : count > limits.max_pages
        ? `That is ${count} pages. Choose up to ${limits.max_pages} at a time.`
        : null

  const deliver = (done: PageState[], how: 'replace' | 'append') => {
    onText(joinPages(done.filter((p) => !empty(p.text)).map((p) => ({ number: p.number, text: p.text ?? null }))), how, pdf!.name)
    setDelivered(true)
  }

  /** Reads the given pages, a few at a time, and keeps the ones already read. */
  const read = async (all: PageState[], numbers: number[]) => {
    const results = all.map((p) => (numbers.includes(p.number) ? { number: p.number } : p)) as PageState[]
    setPages([...results])
    setDelivered(false)
    setReading(true)
    onBusy(true)
    const queue = results.filter((p) => numbers.includes(p.number))
    let limitReached: ApiError | null = null // then the other pages can't be read today either
    const worker = async () => {
      for (let p = queue.shift(); p && !gone.current; p = queue.shift()) {
        const result: PageState = { number: p.number }
        try {
          if (limitReached) throw limitReached
          const page = await pdf!.cut(p.number)
          if (page.size > limits.max_page_bytes) {
            throw new ApiError(413, 'page_too_large', `This page is larger than ${limits.max_page_bytes / 1e6} MB. Save the PDF at a lower image quality, then choose it again.`)
          }
          result.text = await api.readPage(page)
        } catch (e) {
          if (e instanceof ApiError && e.code === 'pdf_daily_limit') limitReached = e
          result.error = e instanceof ApiError ? e : new ApiError(0, 'error', 'This page could not be read. Try it again.')
        }
        results[results.findIndex((r) => r.number === p.number)] = result
        if (!gone.current) setPages([...results])
      }
    }
    await Promise.all(Array.from({ length: AT_ONCE }, worker))
    if (gone.current) return
    setReading(false)
    onBusy(false)
    if (results.every((p) => p.text) && !results.every((p) => empty(p.text)) && !boxHasText.current) deliver(results, 'replace')
  }

  const finished = pages.filter((p) => p.text || p.error).length
  const failed = pages.filter((p) => p.error)
  const overLimit = failed.filter((p) => p.error!.code === 'pdf_daily_limit')
  const blank = pages.filter((p) => empty(p.text))
  const settled = pages.length > 0 && !reading
  const noArabic = settled && blank.length === pages.length
  const usable = settled && !delivered && pages.some((p) => p.text && !empty(p.text))
  const busy = disabled || opening || reading

  return (
    <div className="space-y-3 border-b border-rule pb-5 pt-4" data-testid="pdf-pages">
      <label className={`btn focus-within:outline focus-within:outline-2 focus-within:outline-lapis ${busy ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
        {opening ? 'Opening…' : pdf ? 'Choose another PDF' : 'Choose a PDF'}
        <input
          type="file"
          accept=".pdf,application/pdf"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void choose(file)
          }}
        />
      </label>
      <p className="text-sm text-muted">
        Turns up to {limits.max_pages} pages at a time into Arabic text, scans included. The pages are sent to Anthropic’s Claude, and this app doesn’t store the PDF.
      </p>
      {error && <ErrorNotice error={error} />}
      {pdf && (
        <>
          <p className="break-words text-sm">
            <bdi className="font-medium">{pdf.name}</bdi>, {pdf.pageCount} {pdf.pageCount === 1 ? 'page' : 'pages'}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            {(
              [
                ['From page', from, setFrom],
                ['To page', to, setTo],
              ] as const
            ).map(([label, value, set]) => (
              <label key={label} className="block w-20 text-sm font-medium">
                {label}
                <input
                  type="number"
                  min={1}
                  max={pdf.pageCount}
                  className="field mt-1 font-normal"
                  value={value}
                  disabled={busy}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
            ))}
            <button
              type="button"
              className="btn h-[2.625rem]"
              disabled={busy || !!rangeError}
              onClick={() => {
                const range = Array.from({ length: count }, (_, i) => first + i)
                void read(range.map((number) => ({ number })), range)
              }}
            >
              {reading ? 'Reading…' : rangeError || count === 1 ? 'Read page' : `Read ${count} pages`}
            </button>
          </div>
          {rangeError && (
            <p role="alert" className="text-sm text-rubric">
              {rangeError}
            </p>
          )}
        </>
      )}
      {reading && <Progress value={finished} total={pages.length} label={`${finished} of ${pages.length} pages read`} />}
      {settled && overLimit.length > 0 && (
        <Notice>
          <strong className="font-medium">{list(overLimit)}:</strong> {overLimit[0].error!.message}
        </Notice>
      )}
      {settled &&
        failed.filter((p) => !overLimit.includes(p)).map((p) => (
          <Notice
            key={p.number}
            action={
              !FINAL.includes(p.error!.code) && (
                <button type="button" className="btn" disabled={busy} onClick={() => void read(pages, [p.number])}>
                  Read page {p.number} again
                </button>
              )
            }
          >
            <strong className="font-medium">Page {p.number}:</strong> {p.error!.message}
          </Notice>
        ))}
      {noArabic && <Notice>No Arabic text was found on {pages.length === 1 ? 'this page' : 'these pages'}.</Notice>}
      {settled && !noArabic && blank.length > 0 && <p className="text-sm text-muted">{list(blank)}: no Arabic text found, so nothing was added.</p>}
      {usable && (
        <div className="space-y-2 text-sm" data-testid="pdf-ready">
          <p>
            {failed.length > 0
              ? `${list(failed)} ${failed.length === 1 ? 'was' : 'were'} not read. You can go on without ${failed.length === 1 ? 'it' : 'them'}; a note marks the gap.`
              : 'The pages are read. The box below already has text in it.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {hasText && (
              <button type="button" className="btn" disabled={busy} onClick={() => deliver(pages, 'append')}>
                Add below the text
              </button>
            )}
            <button type="button" className="btn" disabled={busy} onClick={() => deliver(pages, 'replace')}>
              {hasText ? 'Replace the text' : 'Use the pages that were read'}
            </button>
          </div>
        </div>
      )}
      {delivered && (
        <p role="status" className="border-l-4 border-verdigris bg-white px-4 py-3 text-sm">
          The Arabic is in the box. Check it against the PDF before you translate: words can be wrong or missing, and [غير واضح] marks what Claude could not read.
        </p>
      )}
    </div>
  )
}
