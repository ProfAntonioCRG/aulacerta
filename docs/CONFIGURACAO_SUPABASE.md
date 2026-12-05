# Configuração do Supabase — AulaCerta

Projeto Supabase: `aulacerta`
Região: São Paulo (`sa-east-1`)
Project ref: `vzjkfpyozffooiziseed`
Painel: https://supabase.com/dashboard/project/vzjkfpyozffooiziseed

## Banco de dados
A migração inicial foi aplicada no Supabase e criou 15 tabelas: `application_assets`, `school_settings`, `shifts`, `periods`, `sites`, `site_distances`, `teachers`, `teacher_availability`, `classes`, `subjects`, `rooms`, `lesson_plans`, `timetables`, `timetable_slots` e `send_logs`.

O RLS está habilitado em todas as tabelas. Os papéis públicos `anon` e `authenticated` não receberam permissões de acesso.

## Conexão da aplicação
O backend usa `DATABASE_URL` para conexão PostgreSQL. Configure-a apenas no ambiente servidor/hosting, obtendo a connection string em Project Settings → Database → Connection string.

Nunca versionar senha, `DATABASE_URL` ou chaves privilegiadas, nem expô-las em variáveis `NEXT_PUBLIC_*`.

## Segurança antes da publicação
A versão atual ainda não implementa autenticação. Não disponibilize a aplicação publicamente com uma conexão privilegiada ao banco até implementar autenticação/autorização no servidor ou outra camada de controle de acesso. RLS não protege rotas de servidor que usam uma conexão PostgreSQL privilegiada.

Este arquivo documenta o banco configurado; não significa que a aplicação já esteja conectada ou validada em produção.
