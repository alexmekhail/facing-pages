import { useCallback, useEffect, useState } from 'react'
import { api, type ApiError, type BookSummary, type DemoInfo } from '../api'
import { PdfPages } from '../components/PdfPages'
import { ErrorNotice, Logo, Progress } from '../components/ui'
import { countParagraphs } from '../pages'
import { go } from '../router'

const statusOf = (b: BookSummary) =>
  b.pipeline_status === 'failed'
    ? 'Some paragraphs need another try'
    : b.pipeline_status !== 'ready'
      ? 'Translating'
      : b.completed_at
        ? 'Finished'
        : b.done_count > 0
          ? 'In review'
          : 'Not started'

export function Library() {
  const [books, setBooks] = useState<BookSummary[] | null>(null)
  const [info, setInfo] = useState<DemoInfo | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [list, demo] = await Promise.all([api.listBooks(), api.demoInfo()])
      setBooks(list.books)
      setInfo(demo)
      setError(null)
    } catch (e) {
      setError(e as ApiError)
    }
  }, [])
  useEffect(() => void refresh(), [refresh])

  const remove = async (b: BookSummary) => {
    if (!window.confirm(`Delete “${b.title}” and your corrections to it? This can’t be undone.`)) return
    try {
      await api.deleteBook(b.id)
      await refresh()
    } catch (e) {
      setError(e as ApiError)
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-6 md:px-8">
      <header>
        <Logo />
      </header>
      <main className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem]">
        <section>
          <h1 className="text-3xl font-semibold tracking-tight">Your books</h1>
          {error && (
            <div className="mt-4">
              <ErrorNotice error={error} onRetry={() => void refresh()} />
            </div>
          )}
          {!books && !error && <p className="mt-6 text-muted">Loading your books…</p>}
          {books?.length === 0 && <p className="mt-6 max-w-[45ch] text-muted">No books yet. Add one to get a draft you can start correcting.</p>}
          <ul className="mt-6 divide-y divide-rule border-y border-rule" data-testid="book-list">
            {books?.map((b) => {
              const drafting = b.pipeline_status !== 'ready'
              return (
                <li key={b.id} className="py-5">
                  <div className="flex items-baseline justify-between gap-4">
                    <a href={`#/book/${b.id}`} className="font-reading text-xl hover:text-lapis hover:underline">
                      {b.title}
                    </a>
                    <button className="textlink shrink-0" onClick={() => void remove(b)} aria-label={`Delete ${b.title}`}>
                      Delete
                    </button>
                  </div>
                  <p className="mb-3 mt-1 text-sm text-muted">{statusOf(b)}</p>
                  <Progress
                    value={drafting ? b.translated_count : b.done_count}
                    total={b.paragraph_count}
                    label={`${drafting ? b.translated_count : b.done_count} of ${b.paragraph_count} ${drafting ? 'translated' : 'reviewed'}`}
                  />
                </li>
              )
            })}
          </ul>
        </section>
        {info && <AddBook info={info} />}
      </main>
    </div>
  )
}

function AddBook({ info }: { info: DemoInfo }) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  const create = async (makeFile: () => File | Promise<File>, bookTitle?: string) => {
    setBusy(true)
    setError(null)
    try {
      const { id } = await api.createBook(await makeFile(), bookTitle)
      go(`/book/${id}`)
    } catch (e) {
      setError(e as ApiError)
      setBusy(false)
    }
  }
  const paragraphs = countParagraphs(text)
  const tooMany = paragraphs > info.max_paragraphs
  const tooLong = new TextEncoder().encode(text).length > info.max_upload_bytes
  const sample = async () => new File([await (await fetch('/samples/the-old-well.txt')).blob()], 'the-old-well.txt', { type: 'text/plain' })

  return (
    <section className="self-start border border-rule bg-white p-6">
      <h2 className="text-xl font-semibold">Add a book</h2>
      {info.real_engine ? (
        <>
          {/* Outside the form: Enter in a page number must not start a translation. */}
          {info.pdf && (
            <PdfPages
              limits={info.pdf}
              hasText={text.trim() !== ''}
              disabled={busy}
              onBusy={setReading}
              onText={(added, how, fileName) => {
                setText((old) => (how === 'append' ? `${old.trimEnd()}\n\n${added}` : added))
                setTitle((old) => old || fileName.replace(/\.pdf$/i, '').slice(0, 200))
              }}
            />
          )}
          <form
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              void create(() => new File([text], 'pasted.txt', { type: 'text/plain' }), title.trim() || 'Untitled')
            }}
          >
            <label className="block text-sm font-medium">
              Title
              <input className="field mt-1 font-normal" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="block text-sm font-medium">
              Arabic text
              <textarea dir="auto" rows={5} required className="field arabic mt-1 text-xl font-normal" value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <p className={`text-sm tabular-nums ${tooMany || tooLong ? 'text-rubric' : 'text-muted'}`} data-testid="paragraph-count">
              {paragraphs} of {info.max_paragraphs} paragraphs
            </p>
            {(tooMany || tooLong) && (
              <p role="alert" className="border-l-4 border-rubric bg-white px-4 py-3 text-sm">
                {tooMany ? `One book holds up to ${info.max_paragraphs} paragraphs.` : 'This text is too long for one book.'} Cut the end of the text and keep it somewhere, translate the
                first part, then add the rest as a second book.
              </p>
            )}
            <p className="text-sm text-muted">
              Leave a blank line between paragraphs, up to {info.max_paragraphs}. Text is sent to Anthropic’s Claude for translation, so don’t paste anything private.
            </p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" disabled={busy || reading || !text.trim() || tooMany || tooLong}>
                {busy ? 'Translating…' : 'Translate'}
              </button>
              <label className="btn cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-lapis">
                Choose a .txt file
                <input
                  type="file"
                  accept=".txt"
                  className="sr-only"
                  disabled={busy || reading}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) void create(() => file, title.trim() || undefined)
                  }}
                />
              </label>
            </div>
          </form>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">This demo has no translation engine connected, so it can only translate its own sample text.</p>
      )}
      <div className={info.real_engine ? 'mt-6 border-t border-rule pt-5' : 'mt-5'}>
        <p className="font-reading">The Old Well</p>
        <p dir="rtl" lang="ar" className="arabic mb-3 text-xl">
          في قرية صغيرة كانت هناك بئر قديمة.
        </p>
        <button className={`btn ${info.real_engine ? '' : 'btn-primary'}`} disabled={busy || reading} onClick={() => void create(sample, 'The Old Well')}>
          {busy ? 'Translating…' : 'Translate this sample'}
        </button>
      </div>
      {error && (
        <div className="mt-4">
          <ErrorNotice error={error} />
        </div>
      )}
    </section>
  )
}
