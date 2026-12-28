import { PDFDocument } from '@cantoo/pdf-lib'
import { AppError } from '../domain/errors.js'

/**
 * Checks that an upload is a readable PDF of exactly one page, before anything is paid for.
 * The browser has already cut the page out (src/pdf.ts); this does not take its word for it.
 */
export async function assertOnePagePdf(data: Buffer): Promise<void> {
  if (!data.subarray(0, 1024).includes('%PDF-')) throw new AppError(415, 'not_a_pdf', 'This file is not a PDF.')
  const damaged = () => new AppError(422, 'pdf_damaged', 'This PDF is damaged and can’t be read.')
  let doc: PDFDocument
  let pages: number
  try {
    doc = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false })
    pages = doc.isEncrypted ? 1 : doc.getPageCount()
  } catch {
    throw damaged()
  }
  if (doc.isEncrypted) throw new AppError(422, 'pdf_password', 'This PDF is password-protected. Save a copy without the password and try again.')
  if (pages === 0) throw damaged()
  if (pages > 1) throw new AppError(422, 'too_many_pages', `Send one page at a time; this PDF has ${pages}.`, { page_count: pages })
}
