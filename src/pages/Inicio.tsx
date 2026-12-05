import { Link, useNavigate } from 'react-router-dom';
import { BarChart3, CalendarCheck, ChevronRight, Mic } from 'lucide-react';
import { Cartao, Etiqueta, Vazio } from '@/components/ui';
import { useCarregar } from '@/hooks/useCarregar';
import { config, consultas, contatos, orcamentos, pacientes } from '@/lib/db/repositorio';
import { followupsDeHoje } from '@/lib/funil/cadencia';
import { calcularTotais, formatarReais } from '@/lib/orcamento/calculo';
import { COR_ETAPA, ROTULO_ETAPA, ehHoje, inicioDoMes } from '@/lib/rotulos';
import { primeiroNome } from '@/lib/orcamento/link';

export function Inicio() {
  const nav = useNavigate();
  const { dados } = useCarregar(async () => {
    const [cli, cs, os, ps, ct, cad] = await Promise.all([config.clinica(), consultas.todos(), orcamentos.todos(), pacientes.todos(), contatos.todos(), config.cadencia()]);
    return { cli, cs, os, ps, acompanhar: followupsDeHoje(os, ps, ct, cad).pendentes.length };
  });
  const mes = inicioDoMes();
  const ps = new Map(dados?.ps.map((p) => [p.id, p]));
  const hoje = (dados?.cs ?? []).filter((c) => ehHoje(c.data)).sort((a, b) => b.data - a.data);
  const doMes = (dados?.os ?? []).filter((o) => (o.enviadoEm ?? 0) >= mes);
  const aceitosMes = (dados?.os ?? []).filter((o) => (o.aceitoEm ?? 0) >= mes);
  const valorAceito = aceitosMes.reduce((s, o) => s + calcularTotais(o).total, 0);
  const recentes = [...(dados?.os ?? [])].sort((a, b) => b.atualizadoEm - a.atualizadoEm).slice(0, 5);
  const saudacao = new Date().getHours() < 12 ? 'Bom dia' : new Date().getHours() < 18 ? 'Boa tarde' : 'Boa noite';

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-suave">{saudacao},</p>
        <h1 className="titulo-display text-3xl font-semibold text-petroleo-900">{dados?.cli?.dentista || 'Doutor(a)'}</h1>
      </div>

      <button onClick={() => nav('/consulta/nova')} className="group flex min-h-28 items-center gap-5 rounded-3xl bg-petroleo-700 px-6 text-left text-white shadow-md hover:bg-petroleo-800">
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white/15 ring-1 ring-white/25">
          <Mic className="size-8" />
        </span>
        <span>
          <span className="block text-2xl font-semibold">Nova consulta</span>
          <span className="block text-petroleo-100">Grave, revise e gere o orçamento</span>
        </span>
        <ChevronRight className="ml-auto size-7 opacity-60 transition group-hover:translate-x-1" />
      </button>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/hoje" className="flex min-h-20 items-center gap-3 rounded-2xl border border-linha bg-white p-4 hover:bg-petroleo-50/50">
          <CalendarCheck className="size-7 shrink-0 text-petroleo-600" />
          <span>
            <span className="block text-2xl font-bold text-petroleo-900">{dados?.acompanhar ?? 0}</span>
            <span className="text-sm text-suave">para acompanhar hoje</span>
          </span>
        </Link>
        <Link to="/painel" className="flex min-h-20 items-center gap-3 rounded-2xl border border-linha bg-white p-4 hover:bg-petroleo-50/50">
          <BarChart3 className="size-7 shrink-0 text-petroleo-600" />
          <span className="font-semibold text-petroleo-900">Ver resultados</span>
        </Link>
      </div>

      <section aria-labelledby="t-mes">
        <h2 id="t-mes" className="mb-3 text-sm font-semibold tracking-wide text-suave uppercase">
          Este mês
        </h2>
        <div className="grid grid-cols-3 gap-3">
          <Numero rotulo="Orçamentos enviados" valor={String(doMes.length)} />
          <Numero rotulo="Aceitos" valor={String(aceitosMes.length)} />
          <Numero rotulo="Valor aceito" valor={formatarReais(valorAceito)} pequeno />
        </div>
      </section>

      <section aria-labelledby="t-hoje">
        <h2 id="t-hoje" className="mb-3 text-sm font-semibold tracking-wide text-suave uppercase">
          Pacientes de hoje
        </h2>
        {hoje.length === 0 ? (
          <Vazio titulo="Nenhuma consulta hoje ainda">Toque em “Nova consulta” para começar.</Vazio>
        ) : (
          <Cartao className="divide-y divide-linha">
            {hoje.map((c) => (
              <Link key={c.id} to={`/consulta/${c.id}`} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 hover:bg-petroleo-50/50">
                <span>
                  <span className="block font-semibold">{ps.get(c.pacienteId)?.nome ?? 'Paciente'}</span>
                  <span className="text-sm text-suave">{new Date(c.data).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                </span>
                <Etiqueta cor={c.status === 'aprovada' ? 'verde' : 'ambar'}>{c.status === 'aprovada' ? 'Aprovado' : 'Para revisar'}</Etiqueta>
              </Link>
            ))}
          </Cartao>
        )}
      </section>

      {recentes.length > 0 && (
        <section aria-labelledby="t-orc">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="t-orc" className="text-sm font-semibold tracking-wide text-suave uppercase">
              Orçamentos recentes
            </h2>
            <Link to="/orcamentos" className="text-sm font-semibold text-petroleo-700">
              Ver todos
            </Link>
          </div>
          <Cartao className="divide-y divide-linha">
            {recentes.map((o) => (
              <Link key={o.id} to={`/orcamento/${o.id}`} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 hover:bg-petroleo-50/50">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{primeiroNome(ps.get(o.pacienteId)?.nome ?? '')} · {formatarReais(calcularTotais(o).total)}</span>
                  <span className="text-sm text-suave">{o.itens.length} procedimento(s)</span>
                </span>
                <Etiqueta cor={COR_ETAPA[o.etapa]}>{ROTULO_ETAPA[o.etapa]}</Etiqueta>
              </Link>
            ))}
          </Cartao>
        </section>
      )}
    </div>
  );
}

function Numero({ rotulo, valor, pequeno }: { rotulo: string; valor: string; pequeno?: boolean }) {
  return (
    <Cartao className="p-4">
      <p className={pequeno ? 'text-lg font-bold text-petroleo-900 sm:text-2xl' : 'text-3xl font-bold text-petroleo-900'}>{valor}</p>
      <p className="mt-1 text-xs leading-tight text-suave sm:text-sm">{rotulo}</p>
    </Cartao>
  );
}
