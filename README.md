<<<<<<< HEAD
<p align="center"><img src="public/brand/aulacerta-logo.svg" width="380" alt="AulaCerta" /></p>

# AulaCerta

**Organize suas aulas, com certeza!**

Aplicação web para organizar professores, turmas, disciplinas, disponibilidades e grades semanais de escolas. Inclui cálculo de HAF, atividades assíncronas, geração automática e exportação de relatórios PDF.

**Créditos: Professor Antonio Carlos — Araucária-PR.**

## Recursos

- Cadastro da escola, turnos, períodos, turmas, disciplinas, salas e sedes.
- Disponibilidade do professor por dia e período, inclusive bloqueios parciais de turno.
- Atribuição de disciplinas e carga semanal; preferências de aulas geminadas.
- Tabela de HAF configurável e aulas assíncronas nos relatórios do professor.
- Geração automática com diagnóstico de aulas não alocadas.
- Relatórios por professor/turma e envio por links de WhatsApp/e-mail.
- Identidade AulaCerta com logotipo personalizável em **Projeto e GitHub**.

## Tecnologias

Next.js (App Router), React, TypeScript, Tailwind CSS, PostgreSQL, Drizzle ORM, PDFKit e Sharp.

## Executar localmente

Requisitos: Node.js 22 LTS, npm e PostgreSQL 16 ou superior.

1. Clone o repositório ou extraia o pacote `aulacerta.zip`.
2. Na pasta do projeto, execute `npm ci`.
3. Copie `.env.example` para `.env` e configure `DATABASE_URL` com as credenciais do seu PostgreSQL. Crie primeiro um banco vazio chamado `aulacerta`, ou use um banco que você já tenha.
4. Execute `npx drizzle-kit push` para criar/atualizar o schema. Em bancos existentes, faça um backup antes de qualquer alteração.
5. Execute `npm run dev` e acesse `http://localhost:3000`.
6. Comece pelos cadastros em **Configuração**. O botão **Carregar dados de exemplo** é opcional; não é necessário para usar o aplicativo.

### Build de produção

Execute, nesta ordem: `npx next typegen`, `npm exec tsc -- --noEmit --pretty false`, `npm run build`. Depois execute `npm run start` no seu ambiente de hospedagem Node.js.

O endpoint `/api/health` verifica o acesso ao banco. Use um serviço Node.js com PostgreSQL; este sistema **não funciona em GitHub Pages**, pois precisa de backend e banco de dados.

## Publicar no GitHub

Consulte **[o guia completo](docs/GITHUB.md)**. O nome sugerido para o repositório é **aulacerta**. Recomendamos um repositório **privado** inicialmente.

O pacote inclui `.gitignore`, `.env.example`, schema Drizzle e GitHub Actions. Não inclui banco, backups, professores cadastrados, tokens do portal nem credenciais. **O download do código não é um backup do banco.**

Com Git e GitHub CLI instalados e autenticados no seu computador, o assistente `node scripts/publicar-github.mjs` cria o repositório privado e envia o código. Ele não pede nem armazena tokens dentro do aplicativo.

### Exportação do código

O arquivo `public/downloads/aulacerta.zip` é gerado como pacote de transferência. Para gerar novamente a partir de um clone, execute `node scripts/exportar-projeto.mjs`.

A rota `/api/project/download` é opcional: habilite `AULACERTA_ENABLE_SOURCE_DOWNLOAD=true` somente no seu ambiente administrativo. Em instalações públicas, mantenha `false`. A exportação usa uma lista explícita de arquivos e nunca inclui `.env`, `node_modules`, `.next`, `.git` ou cópias do banco.

## Identidade visual

Nome: **AulaCerta**. Slogan: **Organize suas aulas, com certeza!**

O SVG incluído é uma adaptação vetorial da referência visual do projeto, não o arquivo original do anexo. Para aplicar o original, envie PNG, JPG ou WebP (até 3 MB) em **Projeto e GitHub → Logotipo**. A imagem é validada, normalizada para PNG e guardada no PostgreSQL; passa a aparecer nas telas e nos PDFs. A exportação do projeto inclui esse logo salvo como imagem, sem incluir os demais registros do banco.

## Variáveis de ambiente

| Variável | Finalidade |
|---|---|
| `DATABASE_URL` | Conexão PostgreSQL; obrigatória no servidor |
| `RESEND_API_KEY` | Opcional, envio de e-mail pelo servidor |
| `RESEND_FROM` | Opcional, remetente verificado no Resend |
| `AULACERTA_ENABLE_SOURCE_DOWNLOAD` | Habilita exportação administrativa; padrão `false` |

## Segurança e privacidade

Esta versão foi solicitada **sem login**. Não exponha cadastros reais na internet sem controle de acesso externo ou autenticação. Links individuais de professores também devem ser tratados como informação privada. A proteção de origem no upload de logo não substitui autenticação. Remova o pacote de transferência de `public/downloads/` antes de uma hospedagem pública se não quiser distribuir o código.

Nunca publique `.env`, senhas, chaves de API, dumps do PostgreSQL, PDFs com dados pessoais ou tokens dos portais. No provedor de hospedagem, configure credenciais pelo painel de variáveis de ambiente.

## Créditos

**Professor Antonio Carlos — Araucária-PR.** Consulte [CREDITS.md](CREDITS.md).

Não foi atribuída automaticamente uma licença de código aberto. Defina os termos de distribuição antes de abrir o repositório ao público.
=======
# aulacerta
AulaCerta — Horários escolares. Créditos: Professor Antonio Carlos — Araucária-PR.
>>>>>>> d1ab1845f41918ffffec1461786fc77d64071c91
