import { describe, expect, test } from 'vitest'
import { EvalsClient, toOtlp } from '../src'

describe('SDK de agentes', () => {
  test('toOtlp monta resourceSpans com o serviço e os spans', () => {
    const body = toOtlp('bot', [{ traceId: 'a'.repeat(32), spanId: 'b'.repeat(16), name: 'chat', start: new Date(0), end: new Date(5), sessionId: 's1', model: 'm', inputTokens: 3 }]) as { resourceSpans: unknown[] }
    expect(Array.isArray(body.resourceSpans)).toBe(true)
    expect(JSON.stringify(body)).toContain('bot')
    expect(JSON.stringify(body)).toContain('chat')
  })

  test('runAndWait cria a avaliação e espera até o fim pela API v1', async () => {
    const calls: string[] = []
    const responses = [{ id: 'ev1' }, { id: 'ev1', version: 2, status: 'running', results: [] }, { id: 'ev1', version: 2, status: 'passed', results: [] }]
    const fake = (async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url} ${(init.headers as Record<string, string>).authorization}`)
      return new Response(JSON.stringify({ data: responses.shift(), error: null, meta: {} }), { status: 200 })
    }) as unknown as typeof fetch
    const evals = new EvalsClient({ apiKey: 'k', baseUrl: 'https://x.test/api/v1', fetch: fake })
    const result = await evals.runAndWait('ag 1', 2, { pollMs: 1 })
    expect(result.status).toBe('passed')
    expect(calls[0]).toBe('POST https://x.test/api/v1/agents/ag%201/evaluations Bearer k')
    expect(calls[1]).toBe('GET https://x.test/api/v1/evaluations/ev1 Bearer k')
  })
})
