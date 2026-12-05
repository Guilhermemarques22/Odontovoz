import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartHandshake, MessageCircle, UserX } from 'lucide-react';
import { Botao, Cabecalho, Cartao, Etiqueta, Vazio } from '@/components/ui';
import { ModalMensagem } from '@/components/ModalMensagem';
import { useCarregar } from '@/hooks/useCarregar';
import { config, consultas, contatos, orcamentos, pacientes } from '@/lib/db/repositorio';
import { candidatosReativacao, followupsDeHoje, type CandidatoReativacao } from '@/lib/funil/cadencia';
import { procedimentoPrincipal } from '@/lib/funil/acoes';
import { formatarReais } from '@/lib/orcamento/calculo';

export function Reativacao() {
  const { dados } = useCarregar(async () => {
    const [os, ps, cs, ct, cad] = await Promise.all([orcamentos.todos(), pacientes.todos(), consultas.todos(), contatos.todos(), config.cadencia()]);
    // quem já está na tela Hoje não aparece aqui também (uma mensagem por vez)
    const naHoje = new Set(followupsDeHoje(os, ps, ct, cad).pendentes.map((x) => x.paciente.id));
    return candidatosReativacao(os, ps, cs, ct).filter((c) => !naHoje.has(c.paciente.id));
  });
  const [aberto, setAberto] = useState<CandidatoReativacao | null>(null);
  const lista = dados ?? [];

  return (
    <div className="flex flex-col gap-5">
      <Cabecalho titulo="Reativação" subtitulo="Pacientes com orçamento parado há 60 dias ou mais, ou sem consulta há mais de 6 meses." />
      <p className="-mt-2 text-sm text-suave">
        Só aparece quem não recebeu nenhuma mensagem nos últimos 60 dias e não pediu para parar. Quem disse que foi para outro dentista não entra na lista.
      </p>
      {lista.length === 0 ? (
        <Vazio titulo="Ninguém para reativar agora" icone={<HeartHandshake className="size-8 text-petroleo-400" />} />
      ) : (
        <ul className="flex flex-col gap-3">
          {lista.map((c) => (
            <li key={c.paciente.id}>
              <Cartao className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link to={`/pacientes/${c.paciente.id}`} className="font-semibold text-petroleo-900 hover:underline">
                      {c.paciente.nome}
                    </Link>
                    <p className="text-sm text-suave">
                      {c.motivo === 'orcamento_parado' ? `${procedimentoPrincipal(c.orcamento)} · ${formatarReais(c.valor)}` : 'Hora de uma revisão'}
                    </p>
                  </div>
                  <Etiqueta cor={c.motivo === 'revisao' ? 'azul' : 'ambar'}>{c.motivo === 'revisao' ? 'Revisão' : 'Orçamento parado'}</Etiqueta>
                </div>
                <p className="text-xs text-suave">Sem contato há {c.diasSemContato} dias</p>
                <div className="flex flex-wrap gap-2">
                  <Botao variante="whats" onClick={() => setAberto(c)}>
                    <MessageCircle className="size-4" /> Preparar mensagem
                  </Botao>
                  <Botao
                    variante="fantasma"
                    className="text-suave"
                    onClick={() => confirm(`${c.paciente.nome} pediu para não receber mais mensagens?`) && void pacientes.salvar({ ...c.paciente, naoContatar: true })}
                  >
                    <UserX className="size-4" /> Não quer contato
                  </Botao>
                </div>
              </Cartao>
            </li>
          ))}
        </ul>
      )}
      {aberto && (
        <ModalMensagem
          paciente={aberto.paciente}
          orcamento={aberto.orcamento}
          estagio={aberto.motivo === 'revisao' ? 'revisao' : 'reativacao'}
          tipo="reativacao"
          aoFechar={() => setAberto(null)}
        />
      )}
    </div>
  );
}
