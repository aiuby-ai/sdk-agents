# CLAUDE.md — @aiuby-ia/agents (aiuby-ai/sdk-agents, público)

SDK JS/TS do AI Engineering da AIUBY, sem dependências. Tudo em `src/index.ts`; testes em `test/client.test.ts`.

## O que importa antes de mexer
- `EvalsClient` (escopo `agents:eval`) fala com a API de evals da plataforma; `TracesClient` (escopo `agents:trace`) envia spans OTLP/HTTP JSON para `https://aiuby.com/api/v1/otel`. As rotas estão em aiuby-ai/platform (`docs/mapa/api-inventario.md`); mudou contrato lá → ajustar aqui e vice-versa.
- `runAndWait` é usado como portão de CI pelos clientes: não mudar o formato do retorno (`status: 'passed' | ...`) sem versão major.
- Repositório público, Apache 2.0: nada de nome de cliente, URL interna ou segredo.

## Comandos
- `npm test` (vitest), `npm run typecheck`, `npm run build`.
- Publicar: `npm publish` (roda typecheck + testes + build). **Só com OK explícito do dono a cada versão**; token em `/root/.secrets/npm-aiuby.env`.

## Git
- Commits direto na `main`, `tipo: descrição` em português, autor Wendeel Marinho, sem `Co-Authored-By`.
- API pública mudou = semver + README + docs da plataforma (`content/docs`).
