import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellOff, CalendarCheck, MessageCircle, SkipForward, UserX } from 'lucide-react';
import { Aviso, Botao, Cabecalho, Cartao, Etiqueta, Vazio } from '@/components/ui';
import { ModalMensagem } from '@/components/ModalMensagem';
import { useCarregar } from '@/hooks/useCarregar';
import { config, contatos, orcamentos, pacientes } from '@/lib/db/repositorio';
import { followupsDeHoje, type Pendencia } from '@/lib/funil/cadencia';
import { ROTULO_ESTAGIO } from '@/lib/funil/mensagens';
import { procedimentoPrincipal, registrarContato } from '@/lib/funil/acoes';
import { mudarEtapa } from '@/lib/funil/etapas';
import { formatarReais } from '@/lib/orcamento/calculo';
import { COR_ETAPA, ROTULO_ETAPA } from '@/lib/rotulos';
import { estadoNotificacao, pedirNotificacoes } from '@/lib/notificacoes';

export function Hoje() {
  const { dados, carregando } = useCarregar(async () => {
    const [os, ps, cs, cad] = await Promise.all([orcamentos.todos(), pacientes.todos(), contatos.todos(), config.cadencia()]);
    return { ...followupsDeHoje(os, ps, cs, cad), cad };
  });
  const [aberta, setAberta] = useState<Pendencia | null>(null);
  const [notif, setNotif] = useState(estadoNotificacao());

  if (carregando && !dados) return null;
  const pend = dados?.pendentes ?? [];

  return (
    <div className="flex flex-col gap-5">
      <Cabecalho titulo="Hoje" subtitulo="Pacientes para acompanhar hoje, no ritmo combinado: 1, 3, 7, 14 e 60 dias depois do envio." />

      {!dados?.cad.ativa && (
        <Aviso tipo="incerto">
          O acompanhamento automático está desligado. Ligue em <Link className="underline" to="/ajustes/funil">Ajustes → Acompanhamento</Link>.
        </Aviso>
      )}

      {notif === 'padrao' && (
        <Cartao className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm">
            <Bell className="mr-1 inline size-4" /> Quer um aviso quando abrir o app e tiver pacientes para acompanhar?
          </p>
          <Botao tamanho="sm" variante="secundario" onClick={async () => setNotif(await pedirNotificacoes())}>
            Ativar avisos
          </Botao>
        </Cartao>
      )}
      {notif === 'negado' && (
        <p className="flex items-center gap-1.5 text-xs text-suave">
          <BellOff className="size-4" /> Os avisos estão bloqueados no navegador. Dá para liberar nas configurações do site.
        </p>
      )}

      {pend.length === 0 ? (
        <Vazio titulo="Ninguém para acompanhar hoje" icone={<CalendarCheck className="size-8 text-petroleo-400" />}>
          {dados?.contatadosHoje ? `Você já falou com ${dados.contatadosHoje} paciente(s) hoje. ` : ''}Quando um orçamento enviado chegar no dia de acompanhar, ele aparece aqui.
        </Vazio>
      ) : (
        <>
          <p className="text-sm text-suave">
            {pend.length} paciente(s) para hoje{dados?.contatadosHoje ? ` · ${dados.contatadosHoje} já contatado(s) hoje` : ''}. Cada paciente recebe no máximo uma mensagem por dia.
          </p>
          <ul className="flex flex-col gap-3">
            {pend.map((x) => (
              <li key={x.orcamento.id}>
                <Cartao className="flex flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link to={`/orcamento/${x.orcamento.id}`} className="font-semibold text-petroleo-900 hover:underline">
                        {x.paciente.nome}
                      </Link>
                      <p className="text-sm text-suave">
                        {procedimentoPrincipal(x.orcamento)} · {formatarReais(x.valor)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Etiqueta cor={COR_ETAPA[x.orcamento.etapa]}>{ROTULO_ETAPA[x.orcamento.etapa]}</Etiqueta>
                      <Etiqueta cor="cinza">{ROTULO_ESTAGIO[x.estagio]}</Etiqueta>
                    </div>
                  </div>
                  <p className="text-xs text-suave">
                    Enviado há {x.diasDesdeEnvio} dia(s){x.atraso > 0 ? ` · previsto há ${x.atraso} dia(s)` : ''}
                    {x.vencido ? ' · validade terminou' : ''}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Botao variante="whats" onClick={() => setAberta(x)}>
                      <MessageCircle className="size-4" /> Preparar mensagem
                    </Botao>
                    <Botao
                      variante="secundario"
                      onClick={() => void registrarContato({ pacienteId: x.paciente.id, orcamentoId: x.orcamento.id, tipo: 'followup', dia: x.dia })}
                    >
                      <SkipForward className="size-4" /> Pular
                    </Botao>
                    {x.orcamento.etapa === 'enviado' && (
                      <Botao variante="fantasma" onClick={() => void orcamentos.salvar(mudarEtapa(x.orcamento, 'conversa'))}>
                        Já respondeu
                      </Botao>
                    )}
                    <Botao
                      variante="fantasma"
                      className="text-suave"
                      onClick={() => confirm(`${x.paciente.nome} pediu para não receber mais mensagens? O app deixa de sugerir contato.`) && void pacientes.salvar({ ...x.paciente, naoContatar: true })}
                    >
                      <UserX className="size-4" /> Não quer contato
                    </Botao>
                  </div>
                </Cartao>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="text-xs leading-relaxed text-suave">
        Sem servidor, o app não sabe se o paciente leu ou respondeu no WhatsApp. Quando ele responder, toque em “Já respondeu” ou atualize o orçamento.{' '}
        <Link to="/reativacao" className="underline">
          Ver pacientes para reativar
        </Link>
      </p>

      {aberta && (
        <ModalMensagem
          paciente={aberta.paciente}
          orcamento={aberta.orcamento}
          estagio={aberta.estagio}
          dia={aberta.dia}
          tipo="followup"
          aoFechar={() => setAberta(null)}
        />
      )}
    </div>
  );
}
