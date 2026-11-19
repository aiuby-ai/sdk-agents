# @aiuby-ia/agents

SDK de AI Engineering da AIUBY, sem dependências.

```sh
npm install @aiuby-ia/agents
```

- `EvalsClient` (chave `agents:eval`): lista e cria casos, roda a suíte de um agente numa versão e espera o resultado (`runAndWait`), para usar como portão no CI.
- `TracesClient` (chave `agents:trace`): envia spans de um agente que roda fora da AIUBY no formato OTLP/HTTP JSON. Qualquer SDK OpenTelemetry também serve: aponte o exportador OTLP HTTP (JSON) para `https://aiuby.com/api/v1/otel`.

```ts
import { EvalsClient } from '@aiuby-ia/agents'
const evals = new EvalsClient({ apiKey: process.env.AIUBY_TOKEN! })
const result = await evals.runAndWait('id-do-agente', 3)
if (result.status !== 'passed') process.exit(1)
```

## Licença

Apache 2.0. Veja [LICENSE](LICENSE).
