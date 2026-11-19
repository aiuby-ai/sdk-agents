/**
 * SDK de AI Engineering da AIUBY (sem dependências): avaliações de agentes por código e envio de spans
 * OpenTelemetry (OTLP/HTTP JSON) de agentes que rodam fora da AIUBY. Use só no servidor ou no CI: a chave
 * (`agents:eval` ou `agents:trace`) nunca vai para navegador.
 */

export const DEFAULT_BASE_URL = 'https://aiuby.com/api/v1'
const DEFAULT_TIMEOUT_MS = 15_000

export type EvalCase = { id: string; name: string; input: string; expect_contains: string[]; expect_tools: string[]; forbid_tools: string[]; rubric: string | null }
export type NewEvalCase = { name: string; input: string; expectContains?: string[]; expectTools?: string[]; forbidTools?: string[]; rubric?: string }
export type Evaluation = {
  id: string; version: number; status: 'running' | 'passed' | 'failed'
  results: { caseId: string; name: string; runId: string; passed: boolean | null; reasons: string[]; judgeStatus: string | null; judgeReason: string | null }[]
}
export type ClientOptions = { apiKey: string; baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number }

export class AiubyApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message)
  }
}

type Envelope<T> = { data: T | null; error: { code: string; message: string } | null }

class Http {
  private readonly base: string
  private readonly doFetch: typeof fetch
  constructor(private readonly options: ClientOptions) {
    if (!options.apiKey) throw new Error('apiKey é obrigatória.')
    this.base = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')
    this.doFetch = options.fetch ?? fetch
  }

  async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const res = await this.doFetch(`${this.base}${path}`, {
      method,
      headers: { authorization: `Bearer ${this.options.apiKey}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    })
    const parsed = (await res.json().catch(() => null)) as Envelope<T> | null
    if (!res.ok || !parsed || parsed.error) throw new AiubyApiError(res.status, parsed?.error?.code ?? 'internal_error', parsed?.error?.message ?? `HTTP ${res.status}`)
    return parsed.data as T
  }
}

const seg = (v: string) => encodeURIComponent(v)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Avaliações de agentes: casos, suíte e espera do resultado (portão de CI). */
export class EvalsClient {
  private readonly http: Http
  constructor(options: ClientOptions) {
    this.http = new Http(options)
  }

  listCases(agentId: string): Promise<EvalCase[]> {
    return this.http.call('GET', `/agents/${seg(agentId)}/eval-cases`)
  }

  async createCase(agentId: string, c: NewEvalCase): Promise<string> {
    return (await this.http.call<{ id: string }>('POST', `/agents/${seg(agentId)}/eval-cases`, c)).id
  }

  async run(agentId: string, version: number): Promise<string> {
    return (await this.http.call<{ id: string }>('POST', `/agents/${seg(agentId)}/evaluations`, { version })).id
  }

  get(evaluationId: string): Promise<Evaluation> {
    return this.http.call('GET', `/evaluations/${seg(evaluationId)}`)
  }

  /** Roda a suíte e espera o fim (consulta a cada `pollMs`, até `timeoutMs`). Use o `status` como portão do CI. */
  async runAndWait(agentId: string, version: number, opts: { pollMs?: number; timeoutMs?: number } = {}): Promise<Evaluation> {
    const id = await this.run(agentId, version)
    const deadline = Date.now() + (opts.timeoutMs ?? 15 * 60_000)
    for (;;) {
      const evaluation = await this.get(id)
      if (evaluation.status !== 'running') return evaluation
      if (Date.now() > deadline) throw new AiubyApiError(408, 'timeout', 'A avaliação não terminou no prazo.')
      await sleep(Math.max(1000, opts.pollMs ?? 5000))
    }
  }
}

export type AgentSpan = {
  traceId: string; spanId: string; parentSpanId?: string; name: string; start: Date; end: Date
  status?: 'ok' | 'error'; sessionId?: string; model?: string; inputTokens?: number; outputTokens?: number
  attributes?: Record<string, string | number | boolean>
}

const attr = (key: string, value: string | number | boolean) => ({
  key, value: typeof value === 'string' ? { stringValue: value } : typeof value === 'boolean' ? { boolValue: value } : Number.isInteger(value) ? { intValue: String(value) } : { doubleValue: value },
})
const nanos = (d: Date) => `${BigInt(d.getTime()) * 1_000_000n}`

/** Monta o corpo OTLP/JSON (convenções gen_ai.* e session.id). Puro: útil para testar e para outro exportador. */
export function toOtlp(serviceName: string, spans: readonly AgentSpan[]): Record<string, unknown> {
  return {
    resourceSpans: [{
      resource: { attributes: [attr('service.name', serviceName)] },
      scopeSpans: [{
        spans: spans.map((s) => ({
          traceId: s.traceId, spanId: s.spanId, ...(s.parentSpanId ? { parentSpanId: s.parentSpanId } : {}), name: s.name,
          startTimeUnixNano: nanos(s.start), endTimeUnixNano: nanos(s.end),
          status: { code: s.status === 'ok' ? 1 : s.status === 'error' ? 2 : 0 },
          attributes: [
            ...(s.sessionId ? [attr('session.id', s.sessionId)] : []),
            ...(s.model ? [attr('gen_ai.request.model', s.model)] : []),
            ...(s.inputTokens !== undefined ? [attr('gen_ai.usage.input_tokens', s.inputTokens)] : []),
            ...(s.outputTokens !== undefined ? [attr('gen_ai.usage.output_tokens', s.outputTokens)] : []),
            ...Object.entries(s.attributes ?? {}).map(([k, v]) => attr(k, v)),
          ],
        })),
      }],
    }],
  }
}

/** Envia spans de um agente externo para a AIUBY (chave `agents:trace`). Até 1000 por chamada. */
export class TracesClient {
  private readonly http: Http
  constructor(options: ClientOptions, private readonly serviceName: string) {
    this.http = new Http(options)
  }

  send(spans: readonly AgentSpan[]): Promise<{ accepted: number; rejected: number }> {
    return this.http.call('POST', '/otel/v1/traces', toOtlp(this.serviceName, spans))
  }
}
