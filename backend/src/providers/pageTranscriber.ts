/** The Arabic on one page. Main text and footnotes are apart so a paragraph can be joined across a page break. */
export interface PageText {
  paragraphs: string[]
  footnotes: string[]
  /** The first paragraph began on the page before. */
  startsMidParagraph: boolean
  /** The last paragraph goes on to the next page. */
  endsMidParagraph: boolean
}

/** Reads the text of a one-page PDF (docs/decisions.md D15). There is no simulated version: without a key, PDFs are off. */
export interface PageTranscriber {
  readonly name: string
  /** Resolves only with the whole page; anything less is a PageTranscriberError. */
  transcribe(pdf: Buffer): Promise<PageText>
}

export type TranscriptionFailure = 'busy' | 'slow' | 'incomplete' | 'refused' | 'failed'

export class PageTranscriberError extends Error {
  constructor(
    readonly reason: TranscriptionFailure,
    message: string,
  ) {
    super(message)
    this.name = 'PageTranscriberError'
  }
}
