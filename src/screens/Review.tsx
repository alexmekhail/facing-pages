import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type ApiError, type Book, type Edit, type Paragraph } from '../api'
import { Changes, ErrorNotice, GrowingText, Logo, Notice, Progress } from '../components/ui'
import { download, englishText, sideBySideText } from '../download'
import { useParagraph } from '../useParagraph'

const focusParagraph = (id: string) => {
  const box = document.getElementById(`text-${id}`)
  box?.focus({ preventScroll: true })
  box?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

export function Review({ bookId }: { bookId: string }) {
  const [book, setBook] = useState<Book | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const [showChanges, setShowChanges] = useState(true)

  const refresh = useCallback(async () => {
    try {
      setBook(await api.getBook(bookId))
      setError(null)
    } catch (e) {
      setError(e as ApiError)
    }
  }, [bookId])
  useEffect(() => void refresh(), [refresh])

  const status = book?.pipeline_status
  const drafting = status === 'uploaded' || status === 'translating'
  useEffect(() => {
    if (!drafting) return
    const t = window.setInterval(() => void refresh(), 1500)
    return () => window.clearInterval(t)
  }, [drafting, refresh])

  const onSaved = useCallback(
    (paragraphId: string, edit: Edit) =>
      setBook((b) => b && { ...b, paragraphs: b.paragraphs.map((p) => (p.id === paragraphId ? { ...p, my_edit: edit } : p)) }),
    [],
  )
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
      await refresh()
    } catch (e) {
      setError(e as ApiError)
    } finally {
      setBusy(false)
    }
  }

  if (!book) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-6 md:px-8">
        <Logo />
        <div className="mt-10">
          {error ? (
            <>
              <ErrorNotice error={error} onRetry={error.status === 404 ? undefined : () => void refresh()} />
              <a href="#/library" className="textlink mt-4 inline-block">
                Back to your books
              </a>
            </>
          ) : (
            <p className="text-muted">Opening the book…</p>
          )}
        </div>
      </div>
    )
  }

  const total = book.paragraphs.length
  const done = book.paragraphs.filter((p) => p.my_edit?.is_done).length
  const translated = book.paragraphs.filter((p) => p.translation_status === 'translated').length
  const ready = status === 'ready'
  /** The next paragraph still to review after this one, wrapping around. */
  const goToNext = (after = 0) => {
    const open = book.paragraphs.filter((p) => !p.my_edit?.is_done && p.position !== after)
    const next = open.find((p) => p.position > after) ?? open[0]
    if (next) focusParagraph(next.id)
  }

  return (
    <div className="pb-24">
      <header className="sticky top-0 z-10 border-b border-rule bg-desk/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-5 py-3 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <div className="flex min-w-0 items-baseline gap-4">
              <a href="#/library" className="textlink shrink-0">
                Your books
              </a>
              <Title book={book} onRename={(t) => act(() => api.rename(book.id, t))} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {ready && done < total && (
                <button className="btn" onClick={() => goToNext()}>
                  Next to review
                </button>
              )}
              {ready && <DownloadMenu book={book} />}
              {ready && (
                <button
                  className={`btn ${done === total && !book.completed_at ? 'btn-primary' : ''}`}
                  disabled={busy}
                  onClick={() => void act(() => api.setCompleted(book.id, !book.completed_at))}
                >
                  {book.completed_at ? 'Reopen book' : 'Finish book'}
                </button>
              )}
            </div>
          </div>
          <div className="mt-2">
            <Progress value={ready ? done : translated} total={total} label={ready ? `${done} of ${total} reviewed` : `${translated} of ${total} translated`} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-6 md:px-8">
        <div className="space-y-3">
          {error && <ErrorNotice error={error} onRetry={() => void refresh()} />}
          {book.completed_at && (
            <p role="status" className="border-l-4 border-verdigris bg-white px-4 py-3 text-sm">
              You finished this book. You can still make corrections.
            </p>
          )}
          {drafting && (
            <p role="status" className="border-l-4 border-lapis bg-white px-4 py-3 text-sm">
              Translating. You can start correcting when every paragraph has a draft.
            </p>
          )}
          {status === 'failed' && (
            <Notice
              action={
                <button className="btn" disabled={busy} onClick={() => void act(() => api.retry(book.id))}>
                  {busy ? 'Translating…' : 'Translate them again'}
                </button>
              }
            >
              {total - translated} of {total} paragraphs couldn’t be translated.
            </Notice>
          )}
        </div>

        {ready && (
          <label className="mt-2 inline-flex cursor-pointer items-center gap-2 py-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-lapis" checked={showChanges} onChange={(e) => setShowChanges(e.target.checked)} />
            Show my changes to the draft
          </label>
        )}

        <ol className="mt-2 border border-rule bg-white shadow-[0_18px_40px_-28px_rgba(27,36,64,0.55)]">
          {book.paragraphs.map((p) => (
            <Row
              key={`${p.id}-${p.translation_status}`}
              bookId={book.id}
              p={p}
              editable={ready}
              showChanges={showChanges}
              onSaved={onSaved}
              onNext={() => goToNext(p.position)}
            />
          ))}
        </ol>
        {ready && (
          <p className="mt-4 hidden text-sm text-muted md:block">
            Press <kbd>Ctrl</kbd> or <kbd>⌘</kbd> with <kbd>Enter</kbd> to mark a paragraph reviewed and move to the next one.
          </p>
        )}
      </main>
    </div>
  )
}

function Row({
  bookId,
  p,
  editable,
  showChanges,
  onSaved,
  onNext,
}: {
  bookId: string
  p: Paragraph
  editable: boolean
  showChanges: boolean
  onSaved: (paragraphId: string, edit: Edit) => void
  onNext: () => void
}) {
  const { text, setText, done, markDone, save, resolve, retry, saveNow } = useParagraph(bookId, p, (e) => onSaved(p.id, e))
  const draft = p.machine_en
  const changed = draft !== null && text !== draft

  return (
    <li className="spread border-b border-rule last:border-b-0" data-testid={`paragraph-${p.position}`}>
      {/* The spine: paragraph number and review mark */}
      <div
        className={`row-span-2 flex flex-col items-center gap-2 border-r border-rule py-5 md:order-2 md:row-span-1 md:border-x ${done ? 'bg-verdigris/10' : 'bg-desk/60'}`}
      >
        <span className="font-reading text-muted">{p.position}</span>
        {editable && (
          <input
            type="checkbox"
            className="h-5 w-5 cursor-pointer accent-verdigris"
            checked={done}
            onChange={(e) => markDone(e.target.checked)}
            aria-label={`Paragraph ${p.position} reviewed`}
            title="Mark as reviewed"
          />
        )}
      </div>

      <p dir="rtl" lang="ar" className="arabic border-b border-rule px-5 py-4 md:order-3 md:border-b-0 md:px-7 md:py-5">
        {p.source_ar}
      </p>

      <div className="px-5 py-4 md:order-1 md:px-7 md:py-5">
        {draft === null ? (
          <p className="text-muted">{p.translation_status === 'failed' ? 'No draft. The translation failed.' : 'Waiting for a draft…'}</p>
        ) : (
          <GrowingText
            id={`text-${p.id}`}
            lang="en"
            rows={1}
            className="english -mx-2 -my-1 block w-[calc(100%+1rem)] rounded-sm bg-transparent px-2 py-1 hover:bg-desk/60 disabled:hover:bg-transparent"
            aria-label={`English translation, paragraph ${p.position}`}
            disabled={!editable}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={saveNow}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                markDone(true)
                onNext()
              }
            }}
          />
        )}
        {changed && showChanges && (
          <div className="mt-3 border-t border-rule pt-2">
            <Changes from={draft} to={text} />
          </div>
        )}
        {editable && draft !== null && (
          <div className="mt-2 flex min-h-5 items-center gap-4 text-sm text-muted">
            {changed && (
              <button className="textlink" onClick={() => setText(draft)}>
                Restore the draft
              </button>
            )}
            <span role="status" className="ml-auto" data-testid={`save-state-${p.position}`}>
              {save.kind === 'saving' || save.kind === 'waiting' ? 'Saving…' : save.kind === 'saved' ? 'Saved' : ''}
            </span>
          </div>
        )}
        {save.kind === 'failed' && (
          <div className="mt-2">
            <Notice
              action={
                <button className="btn" onClick={retry}>
                  Save again
                </button>
              }
            >
              Not saved. {save.message} Your text is still here.
            </Notice>
          </div>
        )}
        {save.kind === 'conflict' && (
          <div className="mt-2 border-l-4 border-rubric bg-desk/60 px-4 py-3 text-sm" role="alert" data-testid="conflict">
            <p>This paragraph was changed in another tab. That version says:</p>
            <p className="english my-2">{save.current?.text_en}</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={() => resolve('theirs')}>
                Use that version
              </button>
              <button className="btn" onClick={() => resolve('mine')}>
                Keep mine
              </button>
            </div>
          </div>
        )}
      </div>
    </li>
  )
}

function Title({ book, onRename }: { book: Book; onRename: (title: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(book.title)
  if (!editing) {
    return (
      <div className="flex min-w-0 items-baseline gap-3">
        <h1 className="truncate font-reading text-xl font-medium">{book.title}</h1>
        <button
          className="textlink shrink-0"
          onClick={() => {
            setTitle(book.title)
            setEditing(true)
          }}
        >
          Rename
        </button>
      </div>
    )
  }
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (title.trim()) void onRename(title).then(() => setEditing(false))
      }}
    >
      <input
        autoFocus
        aria-label="Book title"
        className="field py-1"
        maxLength={200}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
      />
      <button className="btn btn-primary">Save</button>
    </form>
  )
}

function DownloadMenu({ book }: { book: Book }) {
  const ref = useRef<HTMLDetailsElement>(null)
  const pick = (suffix: string, text: string) => {
    download(`${book.title}${suffix}.txt`, text)
    ref.current?.removeAttribute('open')
  }
  return (
    <details ref={ref} className="relative">
      <summary className="btn cursor-pointer list-none [&::-webkit-details-marker]:hidden">Download</summary>
      <div className="absolute right-0 z-20 mt-1 flex w-56 flex-col border border-rule bg-white py-1 text-sm shadow-lg">
        <button className="px-4 py-2 text-left hover:bg-desk" onClick={() => pick('', englishText(book))}>
          English only
        </button>
        <button className="px-4 py-2 text-left hover:bg-desk" onClick={() => pick(' (Arabic and English)', sideBySideText(book))}>
          Arabic and English
        </button>
      </div>
    </details>
  )
}
