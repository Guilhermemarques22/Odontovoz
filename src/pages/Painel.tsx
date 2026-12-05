import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download } from 'lucide-react';
import { Botao, Cabecalho, Cartao, Vazio, cn } from '@/components/ui';
import { useCarregar } from '@/hooks/useCarregar';
import { contatos, orcamentos, pacientes } from '@/lib/db/repositorio';
import { calcularMetricas, gerarCsv } from '@/lib/funil/metricas';
import { formatarReais } from '@/lib/orcamento/calculo';
import { baixarArquivo } from '@/lib/backup';

const PERIODOS = [
  { dias: 30, rotulo: '30 dias' },
  { dias: 90, rotulo: '3 meses' },
  { dias: 365, rotulo: '12 meses' },
  { dias: 0, rotulo: 'Tudo' },
];

// cores com contraste suficiente sobre branco
const COR_ENVIADOS = '#2f8f96';
const COR_ACEITOS = '#0f5c63';
const COR_MOTIVO = '#b45309';

export default function Painel() {
  const [dias, setDias] = useState(30);
  const { dados } = useCarregar(async () => ({ os: await orcamentos.todos(), cs: await contatos.todos(), ps: await pacientes.todos() }));
  if (!dados) return null;
  const desde = dias ? Date.now() - dias * 86_400_000 : 0;
  const m = calcularMetricas(dados.os, dados.cs, desde);
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  return (
    <div className="flex flex-col gap-5">
      <Cabecalho
        titulo="Resultados"
        subtitulo="Calculado no seu aparelho, a partir dos orçamentos que você registrou."
        acao={
          <Botao
            variante="secundario"
            tamanho="sm"
            disabled={!dados.os.length}
            onClick={() => baixarArquivo(new Blob([gerarCsv(dados.os, dados.ps)], { type: 'text/csv;charset=utf-8' }), `odontovoz-orcamentos-${new Date().toISOString().slice(0, 10)}.csv`)}
          >
            <Download className="size-4" /> Exportar CSV
          </Botao>
        }
      />
      <p className="-mt-3 text-xs text-suave">O CSV tem o nome dos pacientes. Guarde com o mesmo cuidado do prontuário.</p>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Período">
        {PERIODOS.map((p) => (
          <button
            key={p.dias}
            onClick={() => setDias(p.dias)}
            aria-pressed={dias === p.dias}
            className={cn('min-h-11 rounded-full border px-4 text-sm font-medium', dias === p.dias ? 'border-petroleo-700 bg-petroleo-700 text-white' : 'border-linha bg-white')}
          >
            {p.rotulo}
          </button>
        ))}
      </div>

      {dados.os.length === 0 ? (
        <Vazio titulo="Ainda não há orçamentos">Os números aparecem aqui assim que você enviar o primeiro orçamento.</Vazio>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Numero rotulo="Taxa de aceite" valor={pct(m.taxaAceite)} dica={`${m.aceitos} de ${m.enviados} enviados`} />
            <Numero rotulo="Valor aceito" valor={formatarReais(m.valorAceito)} dica={`de ${formatarReais(m.valorEnviado)} enviados`} />
            <Numero rotulo="Em aberto agora" valor={formatarReais(m.valorEmAberto)} dica="enviados e em conversa" />
            <Numero rotulo="Ticket médio" valor={formatarReais(m.ticketMedio)} dica="dos aceitos" />
            <Numero rotulo="Dias até aceitar" valor={m.diasAteAceitar === null ? '—' : String(m.diasAteAceitar).replace('.', ',')} dica="em média" />
            <Numero rotulo="Recusados" valor={String(m.recusados)} />
            <Numero rotulo="Mensagens de acompanhamento" valor={String(m.contatosFeitos)} />
            <Numero rotulo="Aceitos após acompanhamento" valor={String(m.aceitosComFollowup)} dica="teve mensagem antes de aceitar" />
          </div>

          <Cartao className="p-4">
            <h2 className="mb-3 font-semibold">Últimos 6 meses</h2>
            <div className="h-64" role="img" aria-label={`Orçamentos por mês: ${m.porMes.map((x) => `${x.mes}: ${x.enviados} enviados e ${x.aceitos} aceitos`).join('; ')}`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={m.porMes} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2eaeb" />
                  <XAxis dataKey="mes" tickLine={false} />
                  <YAxis allowDecimals={false} tickLine={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="enviados" name="Enviados" fill={COR_ENVIADOS} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="aceitos" name="Aceitos" fill={COR_ACEITOS} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Cartao>

          <div className="grid gap-4 md:grid-cols-2">
            <Cartao className="p-4">
              <h2 className="mb-3 font-semibold">Onde estão os orçamentos agora</h2>
              <ul className="flex flex-col gap-2">
                {m.porEtapa.map((e) => {
                  const max = Math.max(1, ...m.porEtapa.map((x) => x.quantidade));
                  return (
                    <li key={e.etapa} className="text-sm">
                      <div className="flex justify-between">
                        <span>{e.rotulo}</span>
                        <span className="text-suave">
                          {e.quantidade} · {formatarReais(e.valor)}
                        </span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-petroleo-50">
                        <div className="h-2 rounded-full bg-petroleo-600" style={{ width: `${(e.quantidade / max) * 100}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Cartao>
            <Cartao className="p-4">
              <h2 className="mb-3 font-semibold">Por que recusaram</h2>
              {m.motivos.length === 0 ? (
                <p className="text-sm text-suave">Nenhuma recusa no período.</p>
              ) : (
                <div className="h-56" role="img" aria-label={`Motivos de recusa: ${m.motivos.map((x) => `${x.rotulo}: ${x.quantidade}`).join('; ')}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={m.motivos} layout="vertical" margin={{ left: 10, right: 16 }}>
                      <XAxis type="number" allowDecimals={false} hide />
                      <YAxis type="category" dataKey="rotulo" width={120} tickLine={false} />
                      <Tooltip />
                      <Bar dataKey="quantidade" name="Recusas" fill={COR_MOTIVO} radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Cartao>
          </div>
          <p className="text-xs leading-relaxed text-suave">
            Os números dependem de você atualizar a etapa de cada orçamento (Respondeu, Aceitou, Recusou). Sem servidor, o app não sabe sozinho o que o paciente fez.
          </p>
        </>
      )}
    </div>
  );
}

function Numero({ rotulo, valor, dica }: { rotulo: string; valor: string; dica?: string }) {
  return (
    <Cartao className="p-3.5">
      <p className="text-xs font-semibold text-suave">{rotulo}</p>
      <p className="mt-1 text-xl font-semibold text-petroleo-900">{valor}</p>
      {dica && <p className="text-xs text-suave">{dica}</p>}
    </Cartao>
  );
}
