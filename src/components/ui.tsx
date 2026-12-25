import { useLayoutEffect, useRef, type ReactNode, type TextareaHTMLAttributes } from 'react'
import type { ApiError } from '../api'
import { wordDiff } from '../diff'

export function Logo() {
  return (
    <a href="#/" className="flex items-center gap-2 font-semibold">
      <img src="/favicon.svg" alt="" className="h-6 w-6" />
      Facing Pages
    </a>
  )
}

export function Progress({ value, total, label }: { value: number; total: number; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-1.5 flex-1 bg-rule" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={total}>
        <div className="progress-fill h-full bg-verdigris" style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
      </div>
      <span className="whitespace-nowrap text-sm tabular-nums text-muted">{label}</span>
    </div>
  )
}

export function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-l-4 border-rubric bg-white px-4 py-3 text-sm">
      <span className="min-w-0 flex-1">{children}</span>
      {action}
    </div>
  )
}

export function ErrorNotice({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  return (
    <Notice
      action={
        onRetry && (
          <button className="btn" onClick={onRetry}>
            Try again
          </button>
        )
      }
    >
      {error.message}
    </Notice>
  )
}

/** The draft with the reviewer's corrections marked: struck in red, added in green. */
export function Changes({ from, to }: { from: string; to: string }) {
  return (
    <p className="english text-[0.95rem]" data-testid="changes">
      {wordDiff(from, to).map((o, i) => (
        <span key={i}>
          {o.type === 'del' ? (
            <del className="text-rubric decoration-rubric">{o.text}</del>
          ) : o.type === 'ins' ? (
            <ins className="font-medium text-verdigris decoration-verdigris/50 underline-offset-4">{o.text}</ins>
          ) : (
            o.text
          )}{' '}
        </span>
      ))}
    </p>
  )
}

/** A text box as tall as its text, also in browsers without `field-sizing: content`. */
export function GrowingText(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || CSS.supports('field-sizing', 'content')) return
    const fit = () => {
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight}px`
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [props.value])
  return <textarea ref={ref} {...props} />
}
