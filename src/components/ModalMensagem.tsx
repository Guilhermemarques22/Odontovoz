import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Send, Sparkles, Undo2 } from 'lucide-react';
import { AreaTexto, Aviso, Botao, CLASSE_PRIMARIA, ICONE_WHATS, Modal, cn } from './ui';
import { useCarregar } from '@/hooks/useCarregar';
import { config, contatos } from '@/lib/db/repositorio';
import { contatadoHoje, type Estagio } from '@/lib/funil/cadencia';
import { ROTULO_ESTAGIO, ROTULO_OBJECAO, SISTEMA_REESCREVER, gerarMensagem, validarReescrita, type Objecao } from '@/lib/funil/mensagens';
import { registrarContato, variaveisDo } from '@/lib/funil/acoes';
import { montarDadosPublicos, primeiroNome, urlPublica } from '@/lib/orcamento/link';
import { linkWhatsApp } from '@/lib/whatsapp/whatsapp';
import { gerarTexto, webgpuDisponivel } from '@/lib/ia-local/llm';
import type { Contato, Orcamento, Paciente, Tom } from '@/lib/tipos';

const ROTULO_TOM: Record<Tom, string> = { acolhedor: 'Acolhedor', formal: 'Formal', descontraido: 'Descontraído' };

/**
 * Janela de mensagem do Modelo 2: gera o texto pela etapa, deixa trocar o tom,
 * responder uma objeção, reescrever com a IA local e abrir o WhatsApp.
 * Registra o contato para respeitar o limite de 1 mensagem por dia.
 */
export function ModalMensagem({
  paciente,
  orcamento,
  estagio,
  dia,
  tipo,
  objecaoInicial,
  aoFechar,
  aoEnviado,
}: {
  paciente: Paciente;
  orcamento?: Orcamento;
  estagio: Estagio;
  dia?: number;
  tipo: Contato['tipo'];
  objecaoInicial?: Objecao;
  aoFechar: () => void;
  aoEnviado?: () => void;
}) {
  const { dados } = useCarregar(async () => ({
    cli: await config.clinica(),
    precos: await config.precos(),
    modelos: await config.modelos(),
    pagina: await config.paginaPaciente(),
    cs: await contatos.onde('pacienteId', paciente.id),
  }));
  const [tom, setTom] = useState<Tom | null>(null);
  const [objecao, setObjecao] = useState<Objecao | null>(objecaoInicial ?? null);
  const [texto, setTexto] = useState('');
  const [anterior, setAnterior] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [ia, setIa] = useState(false);
  const [iaMsg, setIaMsg] = useState('');
  const [iaRodando, setIaRodando] = useState(false);
  const [respondeuHoje, setRespondeuHoje] = useState(false);

  useEffect(() => {
    void webgpuDisponivel().then((r) => setIa(r.ok));
  }, []);

  const cli = dados?.cli;
  const tomAtual: Tom = tom ?? cli?.tom ?? 'acolhedor';
  const link = useMemo(
    () => (orcamento && cli && dados ? urlPublica(montarDadosPublicos(orcamento, paciente, cli, dados.precos, dados.pagina, { fotoEnviada: orcamento.incluirFoto })) : undefined),
    [orcamento, cli, dados, paciente],
  );

  // gera o texto na primeira carga e quando a pessoa troca o tom ou a objeção.
  // Outras gravações no banco (que recarregam `dados`) não apagam o que foi editado.
  const carregou = !!dados;
  useEffect(() => {
    if (!cli || !dados) return;
    const v = variaveisDo(paciente, cli, orcamento, link);
    setTexto(gerarMensagem(objecao ? { objecao } : { estagio }, tomAtual, v, dados.modelos));
    setAnterior(null);
    setIaMsg('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carregou, estagio, objecao, tomAtual]);

  if (!cli || !dados) return null;
  const contatadoHojeJa = contatadoHoje(paciente.id, dados.cs);
  // responder a uma mensagem do paciente não conta no limite diário, mas só se o dentista confirmar que ele escreveu
  const ehResposta = tipo === 'resposta' || (!!objecao && (respondeuHoje || !contatadoHojeJa));
  const jaHoje = !ehResposta && contatadoHojeJa;
  const semWhats = paciente.whatsapp.replace(/\D/g, '').length < 10;
  const bloqueado = !!paciente.naoContatar || jaHoje || semWhats;

  async function reescrever() {
    setIaRodando(true);
    setIaMsg('Preparando a IA local…');
    try {
      const nova = await gerarTexto(SISTEMA_REESCREVER(tomAtual), texto, (t, f) => setIaMsg(`${t} (${Math.round(f * 100)}%)`));
      const ok = validarReescrita(texto, nova, [primeiroNome(paciente.nome), cli!.nome, cli!.dentista]);
      if (!ok.ok) setIaMsg(`Não usei a sugestão da IA porque ${ok.motivo}. O texto original foi mantido.`);
      else {
        setAnterior(texto);
        setTexto(nova);
        setIaMsg('Texto reescrito pela IA local. Leia antes de enviar.');
      }
    } catch (e) {
      setIaMsg(`Não foi possível usar a IA local: ${e instanceof Error ? e.message : e}`);
    } finally {
      setIaRodando(false);
    }
  }

  async function enviado() {
    await registrarContato({ pacienteId: paciente.id, orcamentoId: orcamento?.id, tipo: objecao ? 'resposta' : tipo, dia, feito: Date.now(), mensagem: texto });
    aoEnviado?.();
    aoFechar();
  }

  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo={`Mensagem para ${primeiroNome(paciente.nome)}`}
      rodape={
        <>
          <Botao
            variante="secundario"
            onClick={async () => {
              await navigator.clipboard.writeText(texto);
              setCopiado(true);
            }}
          >
            {copiado ? <Check className="size-4" /> : <Copy className="size-4" />} {copiado ? 'Copiado' : 'Copiar'}
          </Botao>
          <a
            href={bloqueado ? undefined : linkWhatsApp(paciente.whatsapp, texto)}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={bloqueado}
            onClick={() => !bloqueado && void enviado()}
            className={cn('inline-flex min-h-12 items-center gap-2 px-5 font-semibold', CLASSE_PRIMARIA, ICONE_WHATS, bloqueado && 'pointer-events-none opacity-50')}
          >
            <Send className="size-4" /> Abrir WhatsApp
          </a>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {paciente.naoContatar && <Aviso tipo="alerta">{primeiroNome(paciente.nome)} pediu para não receber mais mensagens. O envio está bloqueado.</Aviso>}
        {jaHoje && !paciente.naoContatar && (
          <Aviso tipo="incerto">Você já mandou uma mensagem para {primeiroNome(paciente.nome)} hoje. Para não incomodar, o app libera de novo amanhã. (Se o paciente te escreveu, escolha a dúvida dele abaixo e confirme que ele mandou mensagem.)</Aviso>
        )}
        {objecao && contatadoHojeJa && !paciente.naoContatar && (
          <label className="flex min-h-11 items-start gap-3 rounded-xl border border-linha p-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 accent-petroleo-700" checked={respondeuHoje} onChange={(e) => setRespondeuHoje(e.target.checked)} />
            <span>
              <strong>{primeiroNome(paciente.nome)} me mandou mensagem</strong> e eu estou respondendo. (Sem isso, o limite de 1 mensagem por dia continua valendo.)
            </span>
          </label>
        )}
        {semWhats && <Aviso tipo="incerto">O paciente não tem WhatsApp cadastrado. Você pode copiar o texto.</Aviso>}

        <p className="text-sm text-suave">
          Sugestão: <strong className="text-tinta">{objecao ? `Resposta: ${ROTULO_OBJECAO[objecao]}` : ROTULO_ESTAGIO[estagio]}</strong>. Você pode editar tudo antes de enviar.
        </p>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Tom</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ROTULO_TOM) as Tom[]).map((t) => (
              <Chip key={t} ativo={t === tomAtual} onClick={() => setTom(t)}>
                {ROTULO_TOM[t]}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">O paciente respondeu com alguma dúvida?</legend>
          <div className="flex flex-wrap gap-2">
            <Chip ativo={!objecao} onClick={() => setObjecao(null)}>
              Não
            </Chip>
            {(Object.keys(ROTULO_OBJECAO) as Objecao[]).map((k) => (
              <Chip key={k} ativo={objecao === k} onClick={() => setObjecao(k)}>
                {ROTULO_OBJECAO[k]}
              </Chip>
            ))}
          </div>
        </fieldset>

        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Mensagem
          <AreaTexto rows={9} value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>

        {ia && (
          <div className="flex flex-wrap items-center gap-2">
            <Botao variante="secundario" tamanho="sm" disabled={iaRodando || !texto.trim()} onClick={() => void reescrever()}>
              <Sparkles className="size-4" /> {iaRodando ? 'Reescrevendo…' : 'Reescrever com IA local'}
            </Botao>
            {anterior !== null && (
              <Botao variante="fantasma" tamanho="sm" onClick={() => (setTexto(anterior), setAnterior(null), setIaMsg(''))}>
                <Undo2 className="size-4" /> Desfazer
              </Botao>
            )}
          </div>
        )}
        {iaMsg && <p className="text-sm text-suave" role="status">{iaMsg}</p>}
        <p className="text-xs text-suave">O WhatsApp abre com o texto pronto. Você confere e toca em enviar. Nada é enviado sozinho.</p>
      </div>
    </Modal>
  );
}

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativo} className={cn('min-h-11 rounded-full border px-3.5 text-sm font-medium', ativo ? 'border-petroleo-600 bg-petroleo-700 text-white' : 'border-linha bg-white text-tinta hover:bg-petroleo-50')}>
      {children}
    </button>
  );
}
