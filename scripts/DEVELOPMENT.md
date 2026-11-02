Execute `npm run dev:local` e abra http://127.0.0.1:3010/auth.

No Windows, também é possível abrir `scripts/start-development.cmd`. A janela permanece aberta para mostrar qualquer erro. Abra o endereço somente depois de aparecer `Ready` e mantenha essa janela aberta enquanto usar o site.

O primeiro início cria `.data/development/.env` e uma conta no banco local `wyzflix_development`. O e-mail fica em `DEV_EMAIL` e a senha em `DEV_PASSWORD` nesse arquivo. Login e PIN usam as mesmas validações do site.

Preencha `KINGPLUS_USERNAME` e `KINGPLUS_PASSWORD` com suas credenciais reais. Ajuste `KINGPLUS_XTREAM_URL` se o provedor usar outro endereço. Execute `npm run dev:check` para confirmar a conexão e a quantidade de filmes retornados.

O ambiente usa somente o catálogo real: sem essas credenciais, não há filmes para listar. Para as capas alternativas, configure uma chave própria em `TMDB_API_KEY` ou `TMDB_READ_TOKEN`.

Se o servidor estiver em um ambiente sem acesso externo, execute `npm run dev:sync` no seu terminal. Isso salva os filmes, as séries e as categorias reais em `.data/development/catalog.json`. Animes são identificados pelas categorias e metadados do provedor. O ambiente local reconhece a atualização automaticamente e usa essa listagem durante sete dias. Execute o comando novamente para atualizar o catálogo. Produção não lê esse arquivo. A reprodução dos vídeos continua exigindo conexão com o provedor.

MongoDB deve estar rodando localmente na porta 27017. É possível ajustar a porta em `MONGODB_URI`, mantendo o nome do banco `wyzflix_development`. Os arquivos gerados ficam em `.data/development` e `.next-development`; os dois diretórios estão ignorados pelo Git.
