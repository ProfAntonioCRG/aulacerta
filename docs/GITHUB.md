# Publicar o AulaCerta no GitHub

**Créditos: Professor Antonio Carlos — Araucária-PR.**

## O que está pronto

O código está organizado para o repositório `aulacerta`, com README, créditos, arquivos da marca, configuração por variáveis de ambiente e verificação automática pelo GitHub Actions.

**Preparar o projeto não cria um repositório na sua conta.** A publicação no GitHub exige autenticação da própria conta. Nunca informe sua senha ou token em um formulário do AulaCerta, que ainda não possui login.

## Opção recomendada: GitHub Desktop

1. Baixe `aulacerta.zip` na tela **Projeto e GitHub** e extraia a pasta `aulacerta` no seu computador.
2. Instale o GitHub Desktop (https://desktop.github.com/) e entre na sua conta.
3. Vá em **File → Add local repository…** e selecione a pasta extraída.
4. Se aparecer que a pasta não é um repositório Git, clique em **create a repository here**. Mantenha o nome **aulacerta** e o caminho da pasta extraída. Não crie uma subpasta duplicada.
5. Confira a lista de alterações. `.env`, banco, backups, `node_modules` e `.next` não devem aparecer.
6. Faça o primeiro commit, se solicitado, com a mensagem `AulaCerta — versão inicial`.
7. Clique em **Publish repository**. Deixe marcada a opção **Keep this code private**.
8. Clique em **View on GitHub** para verificar a publicação.

O GitHub Desktop envia também `.gitignore`, `.github` e `.env.example`, que podem estar ocultos no explorador de arquivos. Por isso ele é preferível ao upload manual pelo navegador.

## Opção com assistente de terminal

Requisitos: Git, Node.js e GitHub CLI (`gh`).

1. Abra o terminal dentro da pasta `aulacerta`.
2. Execute `gh auth login` e conclua a autenticação na sua conta.
3. Execute `node scripts/publicar-github.mjs`.

O assistente cria o primeiro commit e o repositório **privado**, chamado `aulacerta`, e faz o push. Se a pasta já tem um remoto, ele não o altera; use `git push` para enviar novas versões ao destino que você já configurou.

## Opção manual com Git

Crie um repositório vazio em https://github.com/new, com nome `aulacerta`. Escolha **Private** e não adicione outro README, licença ou .gitignore, pois eles já fazem parte deste projeto.

No terminal da pasta extraída:

```bash
git init -b main
git add .
git commit -m "AulaCerta — versão inicial"
git remote add origin https://github.com/SEU_USUARIO/aulacerta.git
git push -u origin main
```

Substitua `SEU_USUARIO` pelo seu usuário real. O Git solicitará autenticação pelo gerenciador de credenciais, chave SSH ou GitHub CLI. Nunca coloque tokens dentro da URL do repositório ou no código.

## Rodar online depois do GitHub

GitHub armazena e versiona o código; não hospeda este backend no GitHub Pages. Para usar online, conecte o repositório a um provedor compatível com Next.js/Node.js e configure um PostgreSQL.

- Build: `npm ci && npm run build`.
- Inicialização: `npm run start`.
- Variável obrigatória: `DATABASE_URL`.
- Criação/atualização do schema: `npx drizzle-kit push`, com backup prévio se houver dados reais.
- Healthcheck: `/api/health`.
- Antes de disponibilizar dados reais, implemente autenticação ou proteção de acesso externa.
- Mantenha `AULACERTA_ENABLE_SOURCE_DOWNLOAD=false` e exclua o ZIP de transferência de `public/downloads/` se não quiser distribuir o código.

## O que não vai ao GitHub

Arquivo `.env`, credenciais reais, dumps/backups do PostgreSQL, cadastro de professores, disponibilidades salvas, grades geradas, PDFs, dependências instaladas e arquivos de build. Esses itens não são necessários para versionar a aplicação.

## Documentação oficial

https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github
