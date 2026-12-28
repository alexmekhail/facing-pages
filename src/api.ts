/// <reference types="vite/client" />
/** Client for the backend (backend/README.md). Same origin by default; see vite.config.ts and vercel.json. */
const API_BASE: string = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'
const TOKEN_KEY = 'facing-pages-session'

export type PipelineStatus = 'uploaded' | 'translating' | 'ready' | 'failed'
export interface Edit {
  text_en: string
  is_done: boolean
  version: number
  updated_at: string
}
export interface Paragraph {
  id: string
  position: number
  source_ar: string
  machine_en: string | null
  translation_status: 'pending' | 'translated' | 'failed'
  my_edit: Edit | null
}
export interface BookSummary {
  id: string
  title: string
  created_at: string
  pipeline_status: PipelineStatus
  completed_at: string | null
  paragraph_count: number
  translated_count: number
  done_count: number
}
export interface Book {
  id: string
  title: string
  pipeline_status: PipelineStatus
  completed_at: string | null
  created_at: string
  paragraphs: Paragraph[]
}
export interface DemoInfo {
  real_engine: boolean
  max_paragraphs: number
  max_upload_bytes: number
  /** null: this server can't read PDFs. */
  pdf: PdfInfo | null
}
export interface PdfInfo {
  max_pages: number
  max_page_bytes: number
}
/** One PDF page as text. Empty lists: the page has no Arabic. */
export interface PageText {
  paragraphs: string[]
  footnotes: string[]
  starts_mid_paragraph: boolean
  ends_mid_paragraph: boolean
}

export class ApiError extends Error {
  constructor(
    readonly status: number, // 0 = no usable answer from the server
    readonly code: string,
    message: string,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message)
  }
}

// Browser storage can be blocked; the session then lasts until the page is closed.
let memoryToken: string | null = null
export const session = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY) ?? memoryToken
    } catch {
      return memoryToken
    }
  },
  set(token: string | null) {
    memoryToken = token
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token)
      else localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* keep the in-memory copy */
    }
  },
}

async function request<T>(method: string, path: string, body?: unknown, options: { keepalive?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  const token = session.get()
  if (token) headers.authorization = `Bearer ${token}`
  let payload: BodyInit | undefined
  if (body instanceof FormData || body instanceof Blob) payload = body // the browser sets the content type
  else if (body !== undefined) {
    headers['content-type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const offline = new ApiError(0, 'unreachable', 'The server can’t be reached. Check your connection and try again.')
  let res: Response
  let json: Record<string, unknown>
  try {
    res = await fetch(API_BASE + path, { method, headers, body: payload, keepalive: options.keepalive })
    const text = await res.text()
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {}
  } catch {
    throw offline // no connection, or a proxy error page instead of JSON
  }
  if (res.ok) return json as T
  const error = json.error as { code?: string; message?: string } | undefined
  if (!error) throw offline
  if (res.status === 401) {
    session.set(null)
    window.dispatchEvent(new Event('session-ended'))
  }
  throw new ApiError(res.status, error.code ?? 'error', error.message ?? 'Something went wrong.', error)
}

export const api = {
  demoInfo: () => request<DemoInfo>('GET', '/demo'),
  async startDemo() {
    const { token } = await request<{ token: string }>('POST', '/demo/sessions')
    session.set(token)
  },
  listBooks: () => request<{ books: BookSummary[] }>('GET', '/books'),
  getBook: (id: string) => request<Book>('GET', `/books/${id}`),
  createBook(file: File, title?: string) {
    const form = new FormData()
    if (title) form.append('title', title)
    form.append('file', file)
    return request<{ id: string }>('POST', '/books', form)
  },
  readPage: (page: Blob) => request<PageText>('POST', '/pdf-pages', page),
  saveEdit: (bookId: string, paragraphId: string, body: { base_version: number; text_en?: string; is_done?: boolean }) =>
    request<Edit>('PATCH', `/books/${bookId}/paragraphs/${paragraphId}/edits/me`, body, { keepalive: true }),
  retry: (bookId: string) => request<{ retried_count: number }>('POST', `/books/${bookId}/translations/retry`),
  setCompleted: (bookId: string, completed: boolean) =>
    request<{ completed_at: string | null }>('PATCH', `/books/${bookId}/assignments/me`, { completed }),
  rename: (bookId: string, title: string) => request<{ id: string; title: string }>('PATCH', `/books/${bookId}`, { title }),
  deleteBook: (bookId: string) => request<Record<string, never>>('DELETE', `/books/${bookId}`),
}
