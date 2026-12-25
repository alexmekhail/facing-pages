import { useState } from 'react'
import { api, session, type ApiError } from '../api'
import { Changes, ErrorNotice, GrowingText, Logo, Notice } from '../components/ui'
import { go } from '../router'

const AR = 'فسمع الابن الأكبر نصيحة أبيه وذهب إلى السوق.'
const DRAFT = 'The older son heard advice of his father and went to market.'

export function Welcome({ ended, onStarted }: { ended: boolean; onStarted: () => void }) {
  const [text, setText] = useState('The eldest son heeded his father’s advice and went to the market.')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const returning = session.get() !== null

  const open = async () => {
    setBusy(true)
    setError(null)
    try {
      if (!returning) await api.startDemo()
      onStarted()
      go('/library')
    } catch (e) {
      setError(e as ApiError)
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-6 md:px-8">
      <header className="flex items-center justify-between">
        <Logo />
        <a className="textlink" href="https://github.com/alexmekhail/translation-review-wireframe">
          Source code
        </a>
      </header>

      <main className="flex flex-1 flex-col justify-center gap-10 py-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="max-w-[17ch] text-4xl font-semibold leading-[1.08] tracking-tight md:text-6xl">
              Correct a translation beside its source
            </h1>
            <p className="mt-4 max-w-[52ch] text-lg text-muted">
              Upload an Arabic text, get an English draft, and fix it paragraph by paragraph. Every change you make to the draft stays visible.
            </p>
          </div>
          <div className="md:w-72 md:shrink-0">
            <button className="btn btn-primary w-full py-3 text-base" onClick={() => void open()} disabled={busy}>
              {busy ? 'Opening…' : returning ? 'Continue reviewing' : 'Open the demo'}
            </button>
            {!returning && <p className="mt-2 text-sm text-muted">No account needed. Your copy of the sample books is private and deleted after 24 hours.</p>}
          </div>
        </div>

        {ended && !returning && <Notice>Your demo session ended. Open the demo again to start fresh.</Notice>}
        {error && <ErrorNotice error={error} onRetry={() => void open()} />}

        <section aria-label="Try editing a paragraph" className="spread border border-rule bg-white shadow-[0_18px_40px_-28px_rgba(27,36,64,0.55)]">
          <div className="order-2 col-start-2 p-5 md:order-1 md:col-start-1 md:p-8">
            <GrowingText
              className="english -m-2 block w-[calc(100%+1rem)] rounded-sm p-2 hover:bg-desk/60"
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="English translation. Edit it to see your changes marked."
            />
            <div className="mt-4 border-t border-rule pt-3">
              <Changes from={DRAFT} to={text} />
            </div>
          </div>
          <div className="order-1 row-span-2 flex justify-center border-r border-rule bg-desk/60 py-5 font-reading text-muted md:order-2 md:row-span-1 md:border-x md:py-8">4</div>
          <p dir="rtl" lang="ar" className="arabic order-1 border-b border-rule p-5 md:order-3 md:border-b-0 md:p-8 md:text-[2rem]">
            {AR}
          </p>
        </section>
      </main>
    </div>
  )
}
