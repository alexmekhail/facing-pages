import { ApiError } from './api'

/** A PDF opened in the browser. Only the pages that are read ever leave it. */
export interface OpenPdf {
  pageCount: number
  /** One page as its own small PDF. */
  cut(page: number): Promise<Blob>
}

/** Above this a browser tab may run out of memory. */
const MAX_FILE_BYTES = 200_000_000
const fail = (code: string, message: string) => new ApiError(0, code, message)
const damaged = () => fail('pdf_damaged', 'This PDF is damaged or incomplete. Download or scan it again, then try once more.')

export async function openPdf(file: File): Promise<OpenPdf> {
  if (file.size > MAX_FILE_BYTES) {
    throw fail('file_too_large', `This PDF is larger than ${MAX_FILE_BYTES / 1e6} MB. Split it into smaller files first.`)
  }
  const data = new Uint8Array(await file.arrayBuffer())
  const has = (part: Uint8Array, mark: string) => new TextDecoder('latin1').decode(part).includes(mark)
  if (!has(data.subarray(0, 1024), '%PDF-')) throw fail('not_a_pdf', 'This file is not a PDF, whatever its name says. Choose another one.')
  // The library would open a half-downloaded file with pages silently missing.
  if (!has(data.subarray(-4096), '%%EOF')) throw damaged()

  let lib: typeof import('@cantoo/pdf-lib')
  try {
    lib = await import('@cantoo/pdf-lib')
  } catch {
    throw fail('unreachable', 'The PDF reader could not be loaded. Check your connection and try again.')
  }
  const { PDFDocument, PDFName, PDFDict } = lib
  let pageCount: number
  let source: Awaited<ReturnType<typeof PDFDocument.load>>
  try {
    // An empty password opens files that only restrict printing or copying; they open without asking in any PDF viewer.
    source = await PDFDocument.load(data, { password: '', updateMetadata: false })
    pageCount = source.getPageCount()
  } catch {
    const locked = await PDFDocument.load(data, { ignoreEncryption: true }).then(
      (d) => d.isEncrypted,
      () => false,
    )
    throw locked ? fail('pdf_password', 'This PDF is password-protected. Save a copy without the password, then choose that one.') : damaged()
  }
  if (pageCount === 0) throw damaged()

  return {
    pageCount,
    async cut(page) {
      try {
        // Links can point at other pages, which would then be copied along.
        const { node } = source.getPage(page - 1)
        const notes = node.Annots()
        for (let i = (notes?.size() ?? 0) - 1; i >= 0; i--) {
          const note = notes!.lookup(i)
          if (note instanceof PDFDict && note.get(PDFName.of('Subtype')) === PDFName.of('Link')) notes!.remove(i)
        }
        const single = await PDFDocument.create()
        single.addPage((await single.copyPages(source, [page - 1]))[0])
        return new Blob([await single.save()], { type: 'application/pdf' })
      } catch {
        throw fail('pdf_damaged', 'This page is damaged and can’t be read.')
      }
    },
  }
}
