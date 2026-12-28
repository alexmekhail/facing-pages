import type { PageText } from './api'

/** Paragraphs as the server counts them: separated by blank lines (backend/src/ingest/sourceReader.ts). */
export const countParagraphs = (text: string): number =>
  text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .filter((p) => p.trim() !== '').length

/**
 * Pages in order, as one text with a blank line between paragraphs. `null` is a page that was not read: it leaves a visible note.
 * A paragraph is joined across a page break only when both pages say it continues. Footnotes of the first page then follow it.
 */
export function joinPages(pages: { number: number; text: PageText | null }[]): string {
  const out: string[] = []
  let open = -1 // where in `out` a paragraph is waiting for its next part
  for (const { number, text } of pages) {
    if (!text) {
      out.push(`[لم تُقرأ الصفحة ${number}]`)
      open = -1
      continue
    }
    const paragraphs = [...text.paragraphs]
    let last = -1
    if (open >= 0 && text.starts_mid_paragraph && paragraphs.length > 0) {
      out[open] += ` ${paragraphs.shift()}`
      last = open
    }
    for (const p of paragraphs) last = out.push(p) - 1
    out.push(...text.footnotes)
    // A page with no main text, such as a full-page picture, doesn't end the paragraph around it.
    if (last >= 0) open = text.ends_mid_paragraph ? last : -1
  }
  return out.join('\n\n')
}
