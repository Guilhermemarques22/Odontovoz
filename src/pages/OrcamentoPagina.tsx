import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, ExternalLink, FileDown, MessageCircle, Plus, Send, Smile, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import { AreaTexto, Aviso, Botao, CLASSE_PRIMARIA, ICONE_WHATS, Cabecalho, Cartao, Entrada, Etiqueta, Modal, Selecao, Vazio, cn } from '@/components/ui';
import { ModalMotivoRecusa } from '@/components/MotivoRecusa';
import { ModalMensagem } from '@/components/ModalMensagem';
import { registrarContato } from '@/lib/funil/acoes';
import { useCarregar } from '@/hooks/useCarregar';
import { config, contatos, fotos, orcamentos, pacientes } from '@/lib/db/repositorio';
import { calcularTotais, descreverDente, formatarData, formatarReais, lerReais, validadeAte } from '@/lib/orcamento/calculo';
import { montarDadosPublicos, primeiroNome, urlPublica } from '@/lib/orcamento/link';
import { linkWhatsApp, preencherModelo } from '@/lib/whatsapp/whatsapp';
import { mudarEtapa } from '@/lib/funil/etapas';
import { COR_ETAPA, ROTULO_ETAPA, ROTULO_MOTIVO } from '@/lib/rotulos';
import { CATALOGO_POR_ID } from '@/lib/catalogo';
import { baixarArquivo } from '@/lib/backup';
import type { Clinica, ItemOrcamento, Orcamento, PaginaPaciente, Paciente, ProcedimentoPreco } from '@/lib/tipos';

export function OrcamentoPagina() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { dados, carregando } = useCarregar(async () => {
    const o = await orcamentos.obter(id);
    return { o, p: o ? await pacientes.obter(o.pacienteId) : undefined, cli: await config.clinica(), precos: await config.precos(), pagina: await config.paginaPaciente() };
  }, [id]);
  const [o, setO] = useState<Orcamento>();
  const [enviar, setEnviar] = useState(false);
  const [recusar, setRecusar] = useState(false);
  const [mensagem, setMensagem] = useState(false);
  const [adicionar, setAdicionar] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // só pega do banco na primeira carga (ou ao trocar de orçamento): depois, o que vale é o que está na tela
  useEffect(() => {
    if (dados?.o && (!o || o.id !== dados.o.id)) setO(dados.o);
  }, [dados?.o, o]);

  if (carregando && !o) return null;
  if (!o || !dados?.p || !dados.cli) return <Vazio titulo="Orçamento não encontrado" />;
  const p = dados.p;
  const cli = dados.cli;
  const t = calcularTotais(o);
  const semPreco = o.itens.filter((i) => i.valorUnit === 0).length;

  function atualizar(n: Orcamento, imediato = false) {
    const novo = { ...n, atualizadoEm: Date.now() };
    setO(novo);
    clearTimeout(timer.current);
    if (imediato) void orcamentos.salvar(novo);
    else timer.current = setTimeout(() => void orcamentos.salvar(novo), 400);
  }
  const mudarItem = (i: number, m: Partial<ItemOrcamento>) => atualizar({ ...o, itens: o.itens.map((x, k) => (k === i ? { ...x, ...m } : x)) });
  const etapa = (e: Orcamento['etapa']) => atualizar(mudarEtapa(o, e), true);

  async function baixarPdf() {
    setGerandoPdf(true);
    try {
      const { gerarPdf } = await import('@/lib/orcamento/pdf');
      const blob = await gerarPdf(o!, p, cli, dados!.precos);
      const nome = `orcamento-${primeiroNome(p.nome).toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`;
      const arq = new File([blob], nome, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [arq] })) await navigator.share({ files: [arq], title: 'Orçamento' }).catch(() => baixarArquivo(blob, nome));
      else baixarArquivo(blob, nome);
    } finally {
      setGerandoPdf(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Cabecalho
        voltar={
          <Link to={`/pacientes/${p.id}`} className="mb-2 inline-flex items-center gap-1 text-sm text-petroleo-700">
            <ArrowLeft className="size-4" /> {p.nome}
          </Link>
        }
        titulo="Orçamento"
        subtitulo={`Criado em ${formatarData(o.criadoEm)} · válido até ${formatarData(validadeAte(o))}`}
        acao={<Etiqueta cor={COR_ETAPA[o.etapa]}>{ROTULO_ETAPA[o.etapa]}</Etiqueta>}
      />

      {o.etapa !== 'rascunho' && (
        <Cartao className="p-4">
          <p className="mb-1 text-sm text-suave">
            Status atual: <strong className="text-tinta">{ROTULO_ETAPA[o.etapa]}</strong>
          </p>
          <p className="mb-3 text-sm font-semibold">O paciente respondeu? Atualize com um toque:</p>
          <div className="grid grid-cols-3 gap-2">
            <BotaoStatus atual={o.etapa === 'conversa'} onClick={() => etapa('conversa')}>
              <MessageCircle className="size-5" /> Respondeu
            </BotaoStatus>
            <BotaoStatus atual={o.etapa === 'aceito' || o.etapa === 'tratamento'} onClick={() => etapa('aceito')}>
              <ThumbsUp className="size-5" /> Aceitou
            </BotaoStatus>
            <BotaoStatus atual={o.etapa === 'recusado'} vermelho onClick={() => setRecusar(true)}>
              <ThumbsDown className="size-5" /> Recusou
            </BotaoStatus>
          </div>
          {o.etapa === 'aceito' && (
            <Botao variante="fantasma" className="mt-2" onClick={() => etapa('tratamento')}>
              Iniciou o tratamento →
            </Botao>
          )}
          <div className="mt-3 flex flex-wrap gap-2 border-t border-linha pt-3">
            <Botao variante="secundario" tamanho="sm" onClick={() => setMensagem(true)}>
              <MessageCircle className="size-4" /> Escrever mensagem
            </Botao>
            <Botao variante="secundario" tamanho="sm" onClick={() => nav(`/sorriso/${p.id}?orcamento=${o.id}`)}>
              <Smile className="size-4" /> Simular clareamento
            </Botao>
          </div>
          {o.etapa === 'expirado' && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-incerto/60 p-3 text-sm">
              <span className="flex-1">A validade deste orçamento terminou. Para reabrir, renove a validade (conta de novo a partir de hoje).</span>
              <Botao variante="secundario" tamanho="sm" onClick={() => etapa('enviado')}>
                Renovar validade
              </Botao>
            </div>
          )}
          {o.etapa === 'conversa' && Date.now() > validadeAte(o) && (
            <p className="mt-2 text-sm text-suave">A validade passou ({formatarData(validadeAte(o))}). Se combinar novos valores ou prazo, ajuste e reenvie.</p>
          )}
          {o.motivoRecusa && <p className="mt-2 text-sm text-suave">Motivo da recusa: {ROTULO_MOTIVO[o.motivoRecusa]}{o.motivoRecusaTexto ? ` — ${o.motivoRecusaTexto}` : ''}</p>}
        </Cartao>
      )}

      {semPreco > 0 && (
        <Aviso tipo="incerto">
          {semPreco} procedimento(s) sem preço. Preencha aqui ou de uma vez em <Link className="underline" to="/ajustes/precos">Ajustes → Tabela de preços</Link>.
        </Aviso>
      )}

      <Cartao className="divide-y divide-linha">
        {o.itens.map((it, i) => (
          <div key={it.id} className={cn('flex flex-col gap-2 p-4 sm:flex-row sm:items-center', it.valorUnit === 0 && 'bg-incerto/60')}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{it.nome}</p>
              <p className="text-sm text-suave">{descreverDente(it.dente, it.faces) || 'Boca toda'}</p>
            </div>
            <div className="flex items-center gap-2">
              <Entrada aria-label="Quantidade" type="number" min={1} className="w-16 text-center" value={it.quantidade} onChange={(e) => mudarItem(i, { quantidade: Math.max(1, +e.target.value || 1) })} />
              <CampoReais valor={it.valorUnit} aoMudar={(v) => mudarItem(i, { valorUnit: v })} />
              <Botao variante="fantasma" aria-label="Remover" onClick={() => atualizar({ ...o, itens: o.itens.filter((_, k) => k !== i) })}>
                <Trash2 className="size-4" />
              </Botao>
            </div>
          </div>
        ))}
        <div className="p-3">
          <Botao variante="secundario" tamanho="sm" onClick={() => setAdicionar(true)}>
            <Plus className="size-4" /> Adicionar procedimento
          </Botao>
        </div>
      </Cartao>

      <Cartao className="grid gap-4 p-4 sm:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h2 className="font-semibold">Condições</h2>
          <LinhaNumero rotulo="Desconto geral (%)" valor={o.descontoPct} aoMudar={(v) => atualizar({ ...o, descontoPct: Math.min(100, v) })} />
          <LinhaNumero rotulo="Validade (dias)" valor={o.validadeDias} aoMudar={(v) => atualizar({ ...o, validadeDias: Math.max(1, v) })} />
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">Formas de pagamento</legend>
            <Marcar rotulo="Pix" v={o.pagamento.pix} f={(v) => atualizar({ ...o, pagamento: { ...o.pagamento, pix: v } })} />
            <div className="flex items-center gap-3">
              <Marcar rotulo="À vista com desconto de" v={o.pagamento.avista} f={(v) => atualizar({ ...o, pagamento: { ...o.pagamento, avista: v } })} />
              <Entrada aria-label="Desconto à vista (%)" type="number" min={0} max={30} className="w-20" value={o.pagamento.descontoAvistaPct} onChange={(e) => atualizar({ ...o, pagamento: { ...o.pagamento, descontoAvistaPct: Math.max(0, Math.min(30, +e.target.value || 0)) } })} />
              <span>%</span>
            </div>
            <div className="flex items-center gap-3">
              <Marcar rotulo="Cartão em até" v={o.pagamento.cartao} f={(v) => atualizar({ ...o, pagamento: { ...o.pagamento, cartao: v } })} />
              <Selecao aria-label="Parcelas" className="w-24" value={o.pagamento.parcelasCartao} onChange={(e) => atualizar({ ...o, pagamento: { ...o.pagamento, parcelasCartao: +e.target.value } })}>
                {Array.from({ length: 18 }, (_, k) => k + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}x
                  </option>
                ))}
              </Selecao>
            </div>
            <Marcar rotulo="Boleto" v={o.pagamento.boleto} f={(v) => atualizar({ ...o, pagamento: { ...o.pagamento, boleto: v } })} />
          </fieldset>
        </div>
        <div className="flex flex-col gap-2 rounded-2xl bg-petroleo-50 p-4">
          <Linha r="Subtotal" v={formatarReais(t.subtotal)} />
          {t.desconto > 0 && <Linha r={`Desconto (${o.descontoPct}%)`} v={`- ${formatarReais(t.desconto)}`} />}
          <div className="my-1 border-t border-petroleo-200" />
          <Linha r="Total" v={formatarReais(t.total)} forte />
          {o.pagamento.avista && o.pagamento.descontoAvistaPct > 0 && <Linha r="À vista / Pix" v={formatarReais(t.avista)} />}
          {o.pagamento.cartao && t.parcelas > 1 && <Linha r="No cartão" v={`${t.parcelas}x de ${formatarReais(t.parcela)}`} />}
          <label className="mt-3 flex flex-col gap-1 text-sm font-semibold">
            Observação para o paciente (vai no PDF)
            <AreaTexto rows={2} value={o.observacoes} onChange={(e) => atualizar({ ...o, observacoes: e.target.value })} />
          </label>
        </div>
      </Cartao>

      <div className="sticky bottom-20 z-10 flex flex-col gap-2 rounded-2xl border border-linha bg-white/95 p-3 shadow-lg backdrop-blur sm:flex-row md:bottom-4">
        <Botao variante="secundario" tamanho="lg" onClick={() => void baixarPdf()} disabled={gerandoPdf || !o.itens.length}>
          <FileDown className="size-5" /> {gerandoPdf ? 'Gerando…' : 'PDF'}
        </Botao>
        <Botao variante="whats" tamanho="lg" className="flex-1" onClick={() => setEnviar(true)} disabled={!o.itens.length}>
          <Send className="size-5" /> Enviar no WhatsApp
        </Botao>
      </div>

      {enviar && <ModalEnviar o={o} pagina={dados.pagina} aoFechar={() => setEnviar(false)} aoEnviado={() => {
            void registrarContato({ pacienteId: p.id, orcamentoId: o.id, tipo: 'envio', feito: Date.now() });
            // rascunho vira enviado; vencido ou recusado reenviado ganha validade nova
            if (o.etapa === 'rascunho' || o.etapa === 'expirado' || o.etapa === 'recusado') etapa('enviado');
          }} precos={dados.precos} p={p} cli={cli} />}
      {mensagem && (
        <ModalMensagem
          paciente={p}
          orcamento={o}
          tipo="followup"
          estagio={o.etapa === 'aceito' || o.etapa === 'tratamento' ? 'aceito' : o.etapa === 'expirado' ? 'expirado' : o.etapa === 'recusado' ? 'reativacao' : 'd3'}
          objecaoInicial={o.motivoRecusa && o.motivoRecusa !== 'outro' ? o.motivoRecusa : undefined}
          aoFechar={() => setMensagem(false)}
        />
      )}
      <ModalMotivoRecusa
        aberto={recusar}
        aoFechar={() => setRecusar(false)}
        aoConfirmar={(m, texto, naoContatar) => {
          atualizar(mudarEtapa(o, 'recusado', { motivo: m, texto }), true);
          if (naoContatar) void pacientes.salvar({ ...p, naoContatar: true });
          setRecusar(false);
        }}
      />
      <Modal aberto={adicionar} aoFechar={() => setAdicionar(false)} titulo="Adicionar procedimento">
        <div className="flex flex-col gap-1">
          {dados.precos.map((pr) => (
            <button
              key={pr.id}
              className="flex min-h-12 items-center justify-between rounded-lg px-3 text-left hover:bg-petroleo-50"
              onClick={() => {
                atualizar({ ...o, itens: [...o.itens, { id: crypto.randomUUID(), procedimento: pr.id, nome: pr.nome, faces: [], quantidade: 1, valorUnit: pr.preco }] });
                setAdicionar(false);
              }}
            >
              <span>{pr.nome}</span>
              <span className="text-sm text-suave">{pr.preco ? formatarReais(pr.preco) : 'sem preço'}</span>
            </button>
          ))}
        </div>
      </Modal>
      <Botao variante="fantasma" className="self-start text-red-700" onClick={async () => {
          if (!confirm('Excluir este orçamento? As mensagens registradas e as simulações de sorriso ligadas a ele também serão apagadas.')) return;
          for (const c of await contatos.onde('orcamentoId', o.id)) await contatos.excluir(c.id);
          for (const f of await fotos.onde('pacienteId', o.pacienteId)) if (f.orcamentoId === o.id) await fotos.excluir(f.id);
          await orcamentos.excluir(o.id);
          nav(-1);
        }}>
        <Trash2 className="size-4" /> Excluir orçamento
      </Botao>
    </div>
  );
}

function ModalEnviar({ o, p: pac, cli, precos, pagina, aoFechar, aoEnviado }: { o: Orcamento; p: Paciente; cli: Clinica; precos: ProcedimentoPreco[]; pagina: PaginaPaciente; aoFechar: () => void; aoEnviado: () => void }) {
  const dadosPub = montarDadosPublicos({ ...o, enviadoEm: o.enviadoEm ?? Date.now() }, pac, cli, precos, pagina, { fotoEnviada: o.incluirFoto });
  const link = urlPublica(dadosPub);
  const t = calcularTotais(o);
  const principal = o.itens[0] ? (CATALOGO_POR_ID[o.itens[0].procedimento]?.nomeSimples ?? o.itens[0].nome).toLowerCase() : 'tratamento';
  const [texto, setTexto] = useState(() =>
    preencherModelo(cli.modeloMensagemEnvio, {
      primeiro_nome: primeiroNome(pac.nome),
      dentista: cli.dentista,
      clinica: cli.nome,
      link,
      valor: formatarReais(t.total),
      parcelas: `${t.parcelas}x de ${formatarReais(t.parcela)}`,
      procedimento_simples: principal,
    }),
  );
  const [copiado, setCopiado] = useState(false);
  const semWhats = pac.whatsapp.replace(/\D/g, '').length < 10 || !!pac.naoContatar;
  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo="Enviar no WhatsApp"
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
            href={semWhats ? undefined : linkWhatsApp(pac.whatsapp, texto)}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={semWhats}
            onClick={() => {
              if (semWhats) return;
              aoEnviado();
              aoFechar();
            }}
            className={cn('inline-flex min-h-12 items-center gap-2 px-5 font-semibold', CLASSE_PRIMARIA, ICONE_WHATS, semWhats && 'pointer-events-none opacity-50')}
          >
            <Send className="size-4" /> Abrir WhatsApp
          </a>
        </>
      }
    >
      {pac.naoContatar && (
        <Aviso tipo="alerta" className="mb-3">
          Este paciente pediu para não receber mais mensagens. Se ele mesmo voltou a pedir o orçamento, desmarque isso na ficha dele antes de enviar.
        </Aviso>
      )}
      {semWhats && !pac.naoContatar && <Aviso tipo="incerto" className="mb-3">O paciente não tem WhatsApp cadastrado. Copie a mensagem ou cadastre o número.</Aviso>}
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Mensagem (você pode editar)
        <AreaTexto rows={9} value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      <p className="mt-3 text-xs text-suave">
        O link leva o orçamento dentro dele mesmo ({link.length} caracteres), sem servidor. Vai só o primeiro nome do paciente, os procedimentos e os valores. Nada de CPF, telefone ou histórico clínico.{' '}
        <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-petroleo-700 underline">
          Ver como o paciente vê <ExternalLink className="size-3" />
        </a>
      </p>
    </Modal>
  );
}

function CampoReais({ valor, aoMudar }: { valor: number; aoMudar: (v: number) => void }) {
  const [txt, setTxt] = useState(valor ? (valor / 100).toFixed(2).replace('.', ',') : '');
  useEffect(() => setTxt(valor ? (valor / 100).toFixed(2).replace('.', ',') : ''), [valor]);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-suave">R$</span>
      <Entrada aria-label="Valor" inputMode="decimal" className="w-32 pl-9 text-right" value={txt} placeholder="0,00" onChange={(e) => setTxt(e.target.value)} onBlur={() => aoMudar(lerReais(txt))} />
    </div>
  );
}

function LinhaNumero({ rotulo, valor, aoMudar }: { rotulo: string; valor: number; aoMudar: (v: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm font-semibold">
      {rotulo}
      <Entrada type="number" min={0} className="w-24" value={valor} onChange={(e) => aoMudar(Math.max(0, +e.target.value || 0))} />
    </label>
  );
}

function Marcar({ rotulo, v, f }: { rotulo: string; v: boolean; f: (v: boolean) => void }) {
  return (
    <label className="flex min-h-10 items-center gap-2.5">
      <input type="checkbox" className="size-5 accent-petroleo-700" checked={v} onChange={(e) => f(e.target.checked)} />
      {rotulo}
    </label>
  );
}

function Linha({ r, v, forte }: { r: string; v: string; forte?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-3', forte && 'text-xl font-bold text-petroleo-900')}>
      <span>{r}</span>
      <span className="tabular-nums">{v}</span>
    </div>
  );
}

/** Botão de status: contorno; só o status atual fica preenchido. Vermelho só para "Recusou". */
function BotaoStatus({ atual, vermelho, onClick, children }: { atual: boolean; vermelho?: boolean; onClick: () => void; children: React.ReactNode }) {
  const cor = vermelho
    ? atual
      ? 'border-red-700 bg-red-700 text-white'
      : 'border-red-300 bg-white text-red-700 hover:bg-red-50'
    : atual
      ? 'border-[#0F5C63] bg-[#0F5C63] text-white'
      : 'border-[#0F5C63]/40 bg-white text-[#0F5C63] hover:bg-petroleo-50';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={atual}
      aria-pressed={atual}
      className={cn('inline-flex min-h-14 flex-col items-center justify-center gap-1 rounded-full border-2 px-2 text-sm font-semibold sm:flex-row sm:gap-2 sm:text-base', cor, atual && 'cursor-default')}
    >
      {children}
    </button>
  );
}
