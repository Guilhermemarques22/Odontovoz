import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Columns3, FileText } from 'lucide-react';
import { Cabecalho, Cartao, Etiqueta, Vazio, cn } from '@/components/ui';
import { useCarregar } from '@/hooks/useCarregar';
import { orcamentos, pacientes } from '@/lib/db/repositorio';
import { calcularTotais, formatarData, formatarReais } from '@/lib/orcamento/calculo';
import { COR_ETAPA, ROTULO_ETAPA, diasDesde } from '@/lib/rotulos';
import { ETAPAS } from '@/lib/funil/etapas';
import type { Etapa } from '@/lib/tipos';

export function Orcamentos() {
  const [filtro, setFiltro] = useState<Etapa | 'todos'>('todos');
  const { dados } = useCarregar(async () => ({ os: await orcamentos.todos(), ps: await pacientes.todos() }));
  const ps = new Map(dados?.ps.map((p) => [p.id, p]));
  const lista = (dados?.os ?? []).filter((o) => filtro === 'todos' || o.etapa === filtro).sort((a, b) => b.atualizadoEm - a.atualizadoEm);
  return (
    <div>
      <Cabecalho
        titulo="Orçamentos"
        subtitulo={`${dados?.os.length ?? 0} no total`}
        acao={
          <Link to="/funil" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-petroleo-200 bg-white px-3 text-sm font-semibold text-petroleo-800 hover:bg-petroleo-50">
            <Columns3 className="size-4" /> Funil
          </Link>
        }
      />
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Filtrar por etapa">
        {(['todos', ...ETAPAS] as const).map((e) => {
          const n = e === 'todos' ? dados?.os.length : dados?.os.filter((o) => o.etapa === e).length;
          return (
            <button key={e} role="tab" aria-selected={filtro === e} onClick={() => setFiltro(e)} className={cn('min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium', filtro === e ? 'border-petroleo-700 bg-petroleo-700 text-white' : 'border-linha bg-white')}>
              {e === 'todos' ? 'Todos' : ROTULO_ETAPA[e]} {n ? `(${n})` : ''}
            </button>
          );
        })}
      </div>
      {lista.length === 0 ? (
        <Vazio titulo="Nenhum orçamento aqui" icone={<FileText className="size-8 text-petroleo-300" />}>
          Os orçamentos nascem da revisão de uma consulta.
        </Vazio>
      ) : (
        <Cartao className="divide-y divide-linha">
          {lista.map((o) => (
            <Link key={o.id} to={`/orcamento/${o.id}`} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 hover:bg-petroleo-50/50">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{ps.get(o.pacienteId)?.nome ?? 'Paciente'}</span>
                <span className="text-sm text-suave">
                  {formatarReais(calcularTotais(o).total)} · {o.enviadoEm ? `enviado há ${diasDesde(o.enviadoEm)} dia(s)` : `criado em ${formatarData(o.criadoEm)}`}
                </span>
              </span>
              <Etiqueta cor={COR_ETAPA[o.etapa]}>{ROTULO_ETAPA[o.etapa]}</Etiqueta>
            </Link>
          ))}
        </Cartao>
      )}
    </div>
  );
}
