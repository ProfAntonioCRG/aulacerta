import type { ReactNode } from "react";

import { Card } from "@/components/ui";

export const metadata = { title: "Arquitetura" };

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-ink-100 px-1.5 py-0.5 font-mono text-[11px] text-ink-700">
      {children}
    </code>
  );
}

function Item({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="border-l-2 border-brand-200 pl-3">
      <p className="text-sm font-semibold text-ink-900">{title}</p>
      <div className="mt-1 text-xs leading-relaxed text-ink-600">{children}</div>
    </li>
  );
}

export default function ArchitecturePage() {
  return (
    <div className="space-y-5 pb-10">
        <header>
          <p className="text-xs font-medium uppercase tracking-wider text-brand-600">Documentação técnica</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">
            Arquitetura, modelo de dados e motor de otimização
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-ink-500">
            Como o AulaCerta foi construído, por que essas decisões foram tomadas e qual é o caminho de
            evolução do produto.
          </p>
        </header>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="1. Stack e arquitetura" subtitle="Aplicação web fullstack, online, sem login nesta versão.">
            <ul className="space-y-3">
              <Item title="Frontend">
                Next.js 16 (App Router) + React 19 + TypeScript. Telas interativas são Client Components; o
                layout e a documentação são Server Components. Tailwind CSS 4 para o design system.
              </Item>
              <Item title="Backend">
                Route Handlers do Next (<Code>/api/*</Code>) expõem REST em JSON. Não há servidor separado: o
                mesmo processo serve páginas e API, o que simplifica o deploy online.
              </Item>
              <Item title="Banco de dados">
                PostgreSQL + Drizzle ORM (<Code>src/db/schema.ts</Code>). Relações com FK, índices únicos e
                enums para status e tipos de sala.
              </Item>
              <Item title="Motor de otimização">
                <Code>src/lib/scheduler.ts</Code> — módulo puro em TypeScript, sem I/O e sem dependência de
                framework. Recebe um <Code>SchedulerInput</Code> e devolve a solução; pode ser testado
                isoladamente ou movido para um worker.
              </Item>
              <Item title="Exportação e envio">
                PDFKit gera o PDF oficial no servidor (uma página por turma e por professor). E-mail usa a API
                Resend quando <Code>RESEND_API_KEY</Code> existe; sem chave, abre o cliente de e-mail via{" "}
                <Code>mailto:</Code>. WhatsApp usa links <Code>wa.me</Code> com a mensagem e o PDF.
              </Item>
              <Item title="Portal do professor">
                Rota pública <Code>/portal/[token]</Code> com token UUID por professor. Permite marcar
                disponibilidade sem login — exatamente o que foi pedido para a fase atual.
              </Item>
            </ul>
          </Card>

          <Card title="2. Modelo de dados" subtitle="Tabelas e relacionamentos principais.">
            <ul className="space-y-3 text-xs text-ink-600">
              <li>
                <Code>school_settings</Code> — registro único: nome da escola, ano letivo, dias letivos, pesos
                das restrições flexíveis e parâmetros do motor.
              </li>
              <li>
                <Code>shifts</Code> (turno) 1—N <Code>periods</Code> (aulas com horário, ordem e recreio).
              </li>
              <li>
                <Code>sites</Code> (sede/unidade) N—N via <Code>site_distances</Code> (minutos de deslocamento).
              </li>
              <li>
                <Code>teachers</Code> — profissional, contato, sede, carga máxima diária/semanal e{" "}
                <Code>portal_token</Code>. 1—N <Code>teacher_availability</Code> (dia × período × disponível).
              </li>
              <li>
                <Code>classes</Code> (turma: ano/série, turno, sede, sala padrão, tamanho).
              </li>
              <li>
                <Code>subjects</Code> (disciplina: cor, peso “pesada”, máx. por dia, aulas geminadas, tipo de
                espaço exigido).
              </li>
              <li>
                <Code>rooms</Code> (espaço físico: tipo, capacidade, sede).
              </li>
              <li>
                <Code>lesson_plans</Code> — o cruzamento central: turma + disciplina + professor + carga
                semanal + preferência de geminação + sala fixa.
              </li>
              <li>
                <Code>timetables</Code> (grade: status rascunho/aprovada, score, estatísticas, pesos usados)
                1—N <Code>timetable_slots</Code> (cada aula alocada: turma, professor, disciplina, sala, dia,
                período, grupo de aula geminada).
              </li>
              <li>
                <Code>send_logs</Code> — histórico de envios por e-mail/WhatsApp com status e link gerado.
              </li>
            </ul>
          </Card>

          <Card
            title="3. Lógica do algoritmo"
            subtitle="Programação por restrições + metaheurística: por que não trava."
            className="lg:col-span-2"
          >
            <div className="grid gap-5 md:grid-cols-2">
              <ul className="space-y-3">
                <Item title="Modelagem">
                  O problema é um CSP (timetabling) clássico: cada aula semanal é uma variável que recebe um par
                  (dia, período) e uma sala. Restrições rígidas viram filtros de viabilidade; restrições
                  flexíveis viram uma função de custo ponderada pelos pesos configurados na tela.
                </Item>
                <Item title="Fase 1 — Construção gulosa">
                  As aulas são ordenadas pela heurística do mais restrito primeiro (professor com mais
                  indisponibilidades, maior carga, disciplina que exige laboratório/quadra, aulas geminadas).
                  Cada período escolhe o melhor (dia, período, sala) viável. Quando não há candidato, o
                  algoritmo ejeta uma aula da mesma turma e tenta reencaixar — backtracking limitado, sem
                  explosão combinatória.
                </Item>
                <Item title="Fase 2 — Busca local (simulated annealing)">
                  Depois da construção, milhares de movimentos (deslocar uma aula, respeitando todas as
                  restrições rígidas) são avaliados e aceitos se reduzem o custo ou com probabilidade
                  decrescente, permitindo escapar de ótimos locais. A melhor solução visitada é preservada.
                </Item>
              </ul>
              <ul className="space-y-3">
                <Item title="Por que é rápido">
                  Todas as penalidades são locais ao dia (janelas do professor, janelas da turma, repetição de
                  disciplina, geminação, troca de sede). Avaliar um movimento custa O(P), onde P é o número de
                  períodos do dia — não O(n²). Com 130 aulas semanais a geração completa leva ~170 ms.
                </Item>
                <Item title="Determinismo e reinícios">
                  O gerador usa RNG com semente e executa N reinícios, mantendo a melhor solução. Há também
                  orçamento de tempo máximo, então o sistema nunca fica preso em uma execução longa.
                </Item>
                <Item title="Restrições rígidas garantidas">
                  Professor, turma e sala nunca se sobrepõem; professor respeita disponibilidade e carga
                  máxima; disciplina respeita o máximo por dia; troca de sede exige folga suficiente para o
                  tempo de deslocamento. Ao final, uma validação independente confere conflitos antes de
                  gravar a grade.
                </Item>
                <Item title="Evolução possível">
                  Para escolas muito grandes (centenas de turmas), o mesmo contrato de entrada/saída permite
                  trocar o motor por CP-SAT (OR-Tools) ou um solver ILP sem alterar a interface — basta manter
                  a assinatura <Code>generateTimetable(input, options)</Code>.
                </Item>
              </ul>
            </div>
          </Card>

          <Card title="4. MVP — o que já está pronto" subtitle="Versão funcional entregue." className="lg:col-span-2">
            <ul className="grid gap-3 md:grid-cols-2">
              <Item title="Cadastros completos">
                Escola, ano letivo e dias letivos; turnos com horários e recreio; sedes com tempo de
                deslocamento; professores com carga máxima; turmas; disciplinas com regras; salas por tipo e
                capacidade.
              </Item>
              <Item title="Plano de aulas por turma">
                Matriz turma × disciplina × professor × carga semanal, com validação de capacidade semanal e
                alerta de sobrecarga do professor antes de gerar.
              </Item>
              <Item title="Geração automática">
                Motor com restrições rígidas e flexíveis, pesos configuráveis, múltiplos reinícios, score de
                qualidade e relatório de aulas não alocadas.
              </Item>
              <Item title="Portal de disponibilidade">
                Link individual por professor (sem login) para marcar horários disponíveis; os dados entram
                como restrição rígida na geração.
              </Item>
              <Item title="Aprovação, PDF e envio">
                Visualização por turma e por professor, detecção de conflitos, ajuste manual com validação,
                aprovação formal, exportação em PDF e distribuição por e-mail/WhatsApp com histórico.
              </Item>
              <Item title="Próximos passos sugeridos">
                Autenticação e perfis (secretaria, coordenação, professor); multi-escola; confirmação de
                disponibilidade pelo professor; importação de planilhas; reserva de substituições;
                notificação automática quando a grade mudar; auditoria de alterações.
              </Item>
            </ul>
          </Card>
        </div>
      </div>
  );
}
