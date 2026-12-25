import type { Book, Paragraph } from './api'

const english = (p: Paragraph) => p.my_edit?.text_en ?? p.machine_en ?? ''

export const englishText = (b: Book) => b.paragraphs.map(english).join('\n\n') + '\n'
export const sideBySideText = (b: Book) => b.paragraphs.map((p) => `${p.source_ar}\n${english(p)}`).join('\n\n') + '\n'

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/:*?"<>|]/g, '')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
