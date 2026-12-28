import { AppError } from '../domain/errors.js'
import type { Caller } from '../domain/types.js'
import { hasArabic } from '../ingest/arabic.js'
import { assertOnePagePdf } from '../ingest/pdfPage.js'
import { PageTranscriberError, type PageTranscriber, type TranscriptionFailure } from '../providers/pageTranscriber.js'

export interface PageView {
  /** Empty when the page has no Arabic: a blank page or a picture is not an error. */
  paragraphs: string[]
  footnotes: string[]
  starts_mid_paragraph: boolean
  ends_mid_paragraph: boolean
}

const UNREADABLE = /\[غير واضح\]/g

const FAILURES: Record<TranscriptionFailure, [status: number, code: string, message: string]> = {
  busy: [503, 'engine_busy', 'Claude is busy right now. Wait a minute, then try this page again.'],
  slow: [504, 'engine_slow', 'Claude took too long to read this page. Try it again.'],
  incomplete: [502, 'page_incomplete', 'Claude’s copy of this page was cut off, so it was not used. Try it again.'],
  refused: [502, 'page_refused', 'Claude declined to read this page. You can type its text in yourself.'],
  failed: [502, 'engine_failed', 'Claude could not read this page. Try it again.'],
}

/** Turns one PDF page into Arabic text for the reviewer to check (docs/decisions.md D15). Stores nothing. */
export class PageService {
  constructor(
    private readonly transcriber: PageTranscriber | null,
    /** Counts the page against the daily limit, or throws. Runs before any paid call. */
    private readonly beforeRead: (caller: Caller) => Promise<void>,
    private readonly onFailure: (err: unknown) => void = (err) => console.error('page transcription failed', err),
  ) {}

  async read(caller: Caller, pdf: Buffer): Promise<PageView> {
    if (!this.transcriber) throw new AppError(503, 'pdf_unavailable', 'Reading PDFs is not available here.')
    await assertOnePagePdf(pdf)
    await this.beforeRead(caller)
    try {
      const page = await this.transcriber.transcribe(pdf)
      const paragraphs = clean(page.paragraphs)
      const footnotes = clean(page.footnotes)
      const readable = [...paragraphs, ...footnotes].some((p) => hasArabic(p.replace(UNREADABLE, '')))
      return {
        paragraphs: readable ? paragraphs : [],
        footnotes: readable ? footnotes : [],
        starts_mid_paragraph: readable && page.startsMidParagraph,
        ends_mid_paragraph: readable && page.endsMidParagraph,
      }
    } catch (err) {
      if (!(err instanceof PageTranscriberError)) throw err
      this.onFailure(err)
      const [status, code, message] = FAILURES[err.reason]
      throw new AppError(status, code, message)
    }
  }
}

/** One entry per paragraph: a blank line inside an entry would later be read as a paragraph break. */
const clean = (entries: string[]): string[] =>
  entries.flatMap((e) => e.split(/\n\s*\n/)).map((e) => e.replace(/\s+/g, ' ').trim()).filter((e) => e !== '')
