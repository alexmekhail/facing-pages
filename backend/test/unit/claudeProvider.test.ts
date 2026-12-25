import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { json } from 'node:stream/consumers'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ClaudeTranslationProvider } from '../../src/providers/claudeProvider.js'

/** Against a local stub that speaks the Messages API shape. Proves request/response handling, not translation quality. */
describe('ClaudeTranslationProvider (unit, stubbed API)', () => {
  let server: Server
  let url: string
  let reply: { status: number; body: unknown; delayMs?: number }
  let seen: { headers: Record<string, unknown>; body: any }[] = []
  beforeAll(async () => {
    server = createServer(async (req, res) => {
      seen.push({ headers: req.headers, body: await json(req) })
      await new Promise((r) => setTimeout(r, reply.delayMs ?? 0))
      res.writeHead(reply.status, { 'content-type': 'application/json' }).end(JSON.stringify(reply.body))
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => server.close())
  beforeEach(() => {
    seen = []
  })
  const make = (timeoutMs = 1000) => new ClaudeTranslationProvider('key', 'model-x', { معروف: 'prepared' }, url, timeoutMs)
  const ok = (text: string, stop_reason = 'end_turn') => ({ status: 200, body: { stop_reason, content: [{ type: 'text', text }] } })

  it('sends the paragraph as user content and returns the draft', async () => {
    reply = ok(' A distant city. ')
    expect(await make().translate('مدينة بعيدة')).toBe('A distant city.')
    expect(seen[0]!.headers).toMatchObject({ 'x-api-key': 'key', 'anthropic-version': '2023-06-01' })
    expect(seen[0]!.body).toMatchObject({ model: 'model-x', messages: [{ role: 'user', content: 'مدينة بعيدة' }] })
  })
  it('uses the prepared draft for sample text without calling the API', async () => {
    expect(await make().translate('معروف')).toBe('prepared')
    expect(seen).toHaveLength(0)
  })
  it('rejects a cut-off draft instead of storing half a paragraph', async () => {
    reply = ok('A dist', 'max_tokens')
    await expect(make().translate('نص')).rejects.toThrow(/incomplete/)
  })
  it.each([[429, /busy/], [529, /busy/], [401, /returned 401/]])('turns HTTP %s into a short message without the key', async (status, message) => {
    reply = { status, body: { error: { message: 'bad key key' } } }
    await expect(make().translate('نص')).rejects.toThrow(message)
  })
  it('gives up on a slow engine', async () => {
    reply = { ...ok('late'), delayMs: 300 }
    await expect(make(50).translate('نص')).rejects.toThrow(/too long/)
  })
})
