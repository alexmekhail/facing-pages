import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type ApiError, type Edit, type Paragraph } from './api'

const AUTOSAVE_MS = 800

export type SaveState = { kind: 'idle' | 'waiting' | 'saving' | 'saved' } | { kind: 'failed'; message: string } | { kind: 'conflict'; current: Edit | null }

/**
 * One paragraph's text and "reviewed" mark, saved automatically.
 * Saves run one at a time, because each must carry the version the previous one returned.
 * Typing during a save is kept and sent next. A conflict pauses saving until the reviewer chooses.
 */
export function useParagraph(bookId: string, p: Paragraph, onSaved: (edit: Edit) => void) {
  const initial = p.my_edit?.text_en ?? p.machine_en ?? ''
  const [text, setTextState] = useState(initial)
  const [done, setDone] = useState(p.my_edit?.is_done ?? false)
  const [save, setSave] = useState<SaveState>({ kind: 'idle' })
  const r = useRef({ text: initial, savedText: initial, done, savedDone: done, version: p.my_edit?.version ?? 0, busy: false, paused: false, timer: 0 })
  const notify = useRef(onSaved)
  notify.current = onSaved

  const adopt = useCallback((edit: Edit) => {
    Object.assign(r.current, { savedText: edit.text_en, savedDone: edit.is_done, version: edit.version })
    notify.current(edit)
  }, [])

  const flush = useCallback(async () => {
    const s = r.current
    window.clearTimeout(s.timer)
    if (s.busy || s.paused) return
    s.busy = true
    try {
      while (s.text !== s.savedText || s.done !== s.savedDone) {
        setSave({ kind: 'saving' })
        const edit = await api.saveEdit(bookId, p.id, {
          base_version: s.version,
          ...(s.text !== s.savedText && { text_en: s.text }),
          ...(s.done !== s.savedDone && { is_done: s.done }),
        })
        adopt(edit)
        setSave({ kind: 'saved' })
      }
    } catch (e) {
      const err = e as ApiError
      if (err.code === 'version_conflict') {
        s.paused = true
        setSave({ kind: 'conflict', current: (err.body.current as Edit | null) ?? null })
      } else setSave({ kind: 'failed', message: err.message }) // the text stays in the box
    } finally {
      s.busy = false
    }
  }, [adopt, bookId, p.id])

  const setText = (value: string) => {
    const s = r.current
    s.text = value
    setTextState(value)
    if (s.paused) return
    window.clearTimeout(s.timer)
    if (!s.busy) setSave({ kind: 'waiting' })
    s.timer = window.setTimeout(() => void flush(), AUTOSAVE_MS)
  }
  const markDone = (value: boolean) => {
    r.current.done = value
    setDone(value)
    void flush()
  }

  /** After a conflict: take the other version, or keep mine on top of it. */
  const resolve = (choice: 'theirs' | 'mine') => {
    if (save.kind !== 'conflict') return
    const s = r.current
    if (save.current) {
      adopt(save.current)
      if (choice === 'theirs') {
        s.text = save.current.text_en
        s.done = save.current.is_done
        setTextState(s.text)
        setDone(s.done)
      }
    }
    s.paused = false
    setSave({ kind: 'saved' })
    void flush()
  }

  // Save when leaving the book, and warn before closing the tab with unsaved text.
  useEffect(() => {
    const s = r.current
    const warn = (e: BeforeUnloadEvent) => {
      if (s.text === s.savedText && s.done === s.savedDone) return
      void flush()
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      void flush()
    }
  }, [flush])

  return { text, setText, done, markDone, save, resolve, retry: () => void flush(), saveNow: () => void flush() }
}
