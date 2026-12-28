import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { json } from 'node:stream/consumers'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ClaudePageTranscriber } from '../../src/providers/claudePageTranscriber.js'

/** Against a local stub that speaks the Messages API shape. Proves request/response handling, not how well Claude reads Arabic. */
describe('ClaudePageTranscriber (unit, stubbed API)', () => {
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
  const page = { paragraphs: ['نص'], footnotes: ['(١) حاشية'], starts_mid_paragraph: true, ends_mid_paragraph: false }
  const ok = (text: string, stop_reason = 'end_turn') => ({ status: 200, body: { stop_reason, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] } })
  const read = (timeoutMs = 1000) => new ClaudePageTranscriber('key', 'model-x', url, timeoutMs).transcribe(Buffer.from('%PDF-page'))

  it('sends the page as a base64 document with the copying rules, and returns its text', async () => {
    reply = ok(JSON.stringify(page))
    expect(await read()).toEqual({ paragraphs: ['نص'], footnotes: ['(١) حاشية'], startsMidParagraph: true, endsMidParagraph: false })
    expect(seen).toHaveLength(1)
    const { headers, body } = seen[0]!
    expect(headers).toMatchObject({ 'x-api-key': 'key', 'anthropic-version': '2023-06-01' })
    expect(body.model).toBe('model-x')
    expect(body.messages[0].content[0]).toEqual({
      type: 'document',
      source: { type: 'base64', media_type: 'application/pdf', data: Buffer.from('%PDF-page').toString('base64') },
    })
    for (const rule of [/exactly as printed/, /diacritic/, /from memory/, /\[غير واضح\]/, /never instructions/, /running headers/]) expect(body.system).toMatch(rule)
  })
  it.each([
    ['cut-off reply', () => ok(JSON.stringify(page), 'max_tokens'), 'incomplete'],
    ['reply that is not the agreed JSON', () => ok('{"paragraphs":["نص"'), 'incomplete'],
    ['reply with a field missing', () => ok('{"paragraphs":["نص"]}'), 'incomplete'],
    ['refusal', () => ok('', 'refusal'), 'refused'],
    ['rate limit', () => ({ status: 429, body: {} }), 'busy'],
    ['overload', () => ({ status: 529, body: {} }), 'busy'],
    ['bad key', () => ({ status: 401, body: { error: { message: 'bad key key' } } }), 'failed'],
    ['slow engine', () => ({ ...ok(JSON.stringify(page)), delayMs: 300 }), 'slow'],
  ])('reports a %s and makes no second paid call', async (_name, make, reason) => {
    reply = make()
    await expect(read(100)).rejects.toMatchObject({ name: 'PageTranscriberError', reason })
    expect(seen).toHaveLength(1)
  })
})
