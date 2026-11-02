# Relatório de Melhores Práticas e Resolução de Dependências de Segurança

Data: 27/10/2026  
Aplicação: WyzFlix (`wyzflix-local`)

---

## 1. Resumo da Resolução do Bloqueio de Inicialização (`npm start`)

O comando `npm start` executa automaticamente a etapa `prestart` configurada no [package.json](file:///c:/Users/Administrator/Desktop/Wyz%20E-commerce/Wyz%20Bots%20%28Flix2%29/package.json), chamando [scripts/check-production-dependencies.mjs](file:///c:/Users/Administrator/Desktop/Wyz%20E-commerce/Wyz%20Bots%20%28Flix2%29/scripts/check-production-dependencies.mjs). Esse script atua como uma barreira rígida para impedir que a aplicação seja iniciada em produção com pacotes que apresentem vulnerabilidades conhecidas (CVEs/GHSAs).

Todas as dependências vulneráveis do snapshot de segurança foram atualizadas ou substituídas via overrides do npm:

| Pacote | Versão Anterior | Versão Atualizada | Advisories Resolvidos |
|---|---|---|---|
| **next** | `15.5.22` | `15.5.28` | RCE no Windows ([GHSA-p293-qw3h-jr36](https://github.com/advisories/GHSA-p293-qw3h-jr36)), RCE em AVIF ([GHSA-2xp9-vwfh-vxw4](https://github.com/advisories/GHSA-2xp9-vwfh-vxw4)), Cache Poisoning ([GHSA-mcj8-r9mp-w47p](https://github.com/advisories/GHSA-mcj8-r9mp-w47p), [GHSA-4jqv-mc3x-m676](https://github.com/advisories/GHSA-4jqv-mc3x-m676)) |
| **nodemailer** | `9.0.5` | `10.2.1` | ReDoS e bypasses de validação ([GHSA-2x7j-588g-ccc2](https://github.com/advisories/GHSA-2x7j-588g-ccc2), [GHSA-v53p-9fqp-m79j](https://github.com/advisories/GHSA-v53p-9fqp-m79j), [GHSA-8m3c-c648-2xjj](https://github.com/advisories/GHSA-8m3c-c648-2xjj), [GHSA-wmmp-3585-3rmp](https://github.com/advisories/GHSA-wmmp-3585-3rmp), [GHSA-8vvx-rff5-p5rq](https://github.com/advisories/GHSA-8vvx-rff5-p5rq), [GHSA-cc9r-2j5m-2m83](https://github.com/advisories/GHSA-cc9r-2j5m-2m83), [GHSA-6vj9-mwq6-2f5v](https://github.com/advisories/GHSA-6vj9-mwq6-2f5v)) |
| **sharp** | `0.34.5` | `0.35.5` | Vulnerabilidades herdadas de `libvips`, `libheif` e `librsvg` ([GHSA-f88m-g3jw-g9cj](https://github.com/advisories/GHSA-f88m-g3jw-g9cj), [GHSA-rgj7-g3m4-5g8c](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c), [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w)) |
| **undici** | `6.28.0` / `7.29.0` | `6.29.1` / `7.30.1` | Response splitting, DoS em WebSocket/descompressão e bypasses TLS ([GHSA-r53p-7pc4-xj5r](https://github.com/advisories/GHSA-r53p-7pc4-xj5r), [GHSA-3wwx-pv8p-q78v](https://github.com/advisories/GHSA-3wwx-pv8p-q78v), [GHSA-2jfj-6hjv-fm6j](https://github.com/advisories/GHSA-2jfj-6hjv-fm6j), [GHSA-rfgv-xxqx-mfg5](https://github.com/advisories/GHSA-rfgv-xxqx-mfg5), etc.) |
| **nanoid** | `3.3.17` | `3.3.20` | Loop infinito em geradores customizados com tamanho zero ([GHSA-2v37-7h3g-55p8](https://github.com/advisories/GHSA-2v37-7h3g-55p8)) |
| **source-map-js** | `1.2.1` | `1.2.2` | DoS no event loop por offsets de seção em source maps ([GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q)) |
| **ip** | `2.0.1` | Removido | Substituição de `werift@0.23.0` por `werift@0.25.2`, eliminando o pacote descontinuado `ip` ([GHSA-2p57-rm9w-gvfp](https://github.com/advisories/GHSA-2p57-rm9w-gvfp)) |
| **postcss** | `8.4.31` | `8.5.25` | Path traversal e XSS em sourceMappingURL ([GHSA-r28c-9q8g-f849](https://github.com/advisories/GHSA-r28c-9q8g-f849), [GHSA-6g55-p6wh-862q](https://github.com/advisories/GHSA-6g55-p6wh-862q), etc.) |

---

## 2. Validações Executadas

1. **`node scripts/check-production-dependencies.mjs`**:  
   Status: **0 problemas detectados**. O script autoriza o início da aplicação.
2. **`npm run typecheck` (`tsc --noEmit`)**:  
   Status: **Aprovado** sem erros de tipagem.
3. **`npm run test:security`**:  
   Status: **59 testes de segurança aprovados**, abrangendo CSRF, injeção de operadores MongoDB, integridade de tokens JWT, controle de PIN, endpoints do Discord e isolamento de catálogo.
4. **`npm run build` (`next build`)**:  
   Status: **Build otimizado compilado com sucesso** (Next.js 15.5.28, 76 rotas estáticas/dinâmicas geradas).
5. **`npm start` (`next start --hostname 127.0.0.1`)**:  
   Status: **Inicialização confirmada com sucesso**, pronto na porta 3000 e WebSocket do Watch Party ouvindo na porta 6063.

---

## 3. Instruções de Operação

### Modo de Desenvolvimento Local
Para desenvolvimento com recarregamento a quente, utilize o ambiente dedicado:
```bash
npm run dev:local
```
- Acesse: `http://127.0.0.1:3010/auth`
- O primeiro início gera credenciais de teste em `.data/development/.env`.

### Modo de Produção
Para rodar a versão de produção otimizada:
```bash
# 1. Compilação (já executada com sucesso):
npm run build

# 2. Inicialização do servidor de produção:
npm start
```
- Acesse: `http://127.0.0.1:3000`
