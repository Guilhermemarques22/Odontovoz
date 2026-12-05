import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, FileText, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { AreaTexto, Aviso, Botao, Cabecalho, Cartao, Entrada, Etiqueta, Selecao, Vazio, cn } from '@/components/ui';
import { Odontograma } from '@/components/Odontograma';
import { useCarregar } from '@/hooks/useCarregar';
import { config, consultas, orcamentos, pacientes } from '@/lib/db/repositorio';
import { CATALOGO, CATALOGO_POR_ID } from '@/lib/catalogo';
import { ROTULO_CONDICAO } from '@/lib/rotulos';
import { denticaoPorIdade, ehFDIValido, idade } from '@/lib/parser/dentes';
import { parsearTranscricao } from '@/lib/parser/parser';
import { corrigirTranscricao, juntarCorrecao } from '@/lib/transcricao/correcoes';
import { montarOdontograma } from '@/lib/odontograma';
import { itensDoPlano, pagamentoPadrao } from '@/lib/orcamento/calculo';
import { MODELO_LLM, perguntarJSON, webgpuDisponivel } from '@/lib/ia-local/llm';
import { SISTEMA_ESTRUTURAR, mesclarSugestoesIA, montarPergunta } from '@/lib/ia-local/refinar';
import type { Achado, CondicaoKey, Consulta, Face, ItemPlano, Orcamento, Prioridade } from '@/lib/tipos';

const ehFace = (s: string): s is Face => /^[MODVLPI]$/.test(s);
const lerFaces = (s: string): Face[] => [...new Set(s.toUpperCase().split('').filter(ehFace))];

export function Revisao() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { dados, carregando } = useCarregar(async () => {
    const c = await consultas.obter(id);
    const p = c ? await pacientes.obter(c.pacienteId) : undefined;
    const os = c ? (await orcamentos.onde('consultaId', c.id)) : [];
    return { c, p, orc: os[0], sin: await config.sinonimos(), precos: await config.precos(), cli: await config.clinica() };
  }, [id]);
  const [c, setC] = useState<Consulta>();
  const [ia, setIa] = useState<{ ok: boolean } | null>(null);
  const [iaStatus, setIaStatus] = useState('');
  const [iaRodando, setIaRodando] = useState(false);
  const [ouvido, setOuvido] = useState('');
  const [certo, setCerto] = useState('');
  const [ensinou, setEnsinou] = useState('');
  const salvarTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (dados?.c && (!c || c.id !== dados.c.id)) setC(dados.c);
  }, [dados?.c, c]);
  useEffect(() => {
    void webgpuDisponivel().then(setIa);
  }, []);

  if (carregando && !c) return null;
  if (!c || !dados?.p) return <Vazio titulo="Consulta não encontrada" />;
  const p = dados.p;
  const aprovada = c.status === 'aprovada';
  const pr = c.prontuario;

  function atualizar(novo: Consulta) {
    setC(novo);
    clearTimeout(salvarTimer.current);
    salvarTimer.current = setTimeout(() => void consultas.salvar(novo), 400);
  }
  const setPr = (mud: Partial<Consulta['prontuario']>) => atualizar({ ...c!, prontuario: { ...c!.prontuario, ...mud } });

  const incertos = pr.achados.filter((a) => a.incerto).length + pr.plano.filter((x) => x.incerto).length + pr.feitoHoje.filter((x) => x.incerto).length;

  function reorganizar() {
    if (!confirm('Reorganizar a partir do texto? As edições feitas no prontuário serão substituídas.')) return;
    const r = parsearTranscricao(c!.transcricao, { sinonimos: dados?.sin });
    atualizar({
      ...c!,
      prontuario: { ...pr, queixa: r.queixa || pr.queixa, anamnese: r.anamnese.join('\n') || pr.anamnese, achados: r.achados, feitoHoje: r.feitoHoje, plano: r.plano },
      odontograma: montarOdontograma(r.achados, r.feitoHoje, r.plano),
    });
  }

  /** Corrige a palavra nesta consulta (transcrição e prontuário) e guarda para as próximas. */
  async function ensinarCorrecao() {
    const nova = { de: ouvido.trim(), para: certo.trim() };
    if (!nova.de || !nova.para) return;
    await config.salvarCorrecoes(juntarCorrecao(await config.correcoes(), nova));
    const so = (t: string) => corrigirTranscricao(t, [nova], { vocabulario: false });
    const tr = so(c!.transcricao);
    atualizar({
      ...c!,
      transcricao: tr.texto,
      correcoes: [...(c!.correcoes ?? []), ...tr.trocas],
      prontuario: { ...pr, queixa: so(pr.queixa).texto, anamnese: so(pr.anamnese).texto, observacoes: so(pr.observacoes).texto },
    });
    setEnsinou(tr.trocas.length ? `Pronto: “${nova.de}” virou “${nova.para}” e o app vai lembrar nas próximas consultas.` : `Guardado. O app não achou “${nova.de}” neste texto, mas vai corrigir nas próximas consultas.`);
    setOuvido('');
    setCerto('');
  }

  function desfazerCorrecoes() {
    if (!c?.transcricaoOriginal) return;
    if (!confirm('Voltar a transcrição para o texto original, sem as correções automáticas?')) return;
    atualizar({ ...c, transcricao: c.transcricaoOriginal, transcricaoOriginal: undefined, correcoes: undefined });
  }

  async function melhorarComIA() {
    setIaRodando(true);
    setIaStatus('Preparando a IA local…');
    try {
      const base = { queixa: pr.queixa, anamnese: [], achados: pr.achados, plano: pr.plano, feitoHoje: pr.feitoHoje, ignorados: [], avisos: [] };
      const resposta = await perguntarJSON(SISTEMA_ESTRUTURAR, montarPergunta(c!.transcricao, base), (t, f) => setIaStatus(`${t} (${Math.round(f * 100)}%)`));
      const { resultado, novos } = mesclarSugestoesIA(base, resposta);
      atualizar({ ...c!, prontuario: { ...pr, achados: resultado.achados, plano: resultado.plano }, odontograma: montarOdontograma(resultado.achados, pr.feitoHoje, resultado.plano) });
      setIaStatus(novos ? `A IA sugeriu ${novos} item(ns) novo(s), marcados em amarelo para você conferir.` : 'A IA não encontrou nada além do que já estava organizado.');
    } catch (e) {
      setIaStatus(`Não foi possível usar a IA local: ${e instanceof Error ? e.message : e}. O resultado do leitor automático continua valendo.`);
    } finally {
      setIaRodando(false);
    }
  }

  async function aprovar() {
    const novo: Consulta = { ...c!, status: 'aprovada', aprovadaEm: Date.now() };
    clearTimeout(salvarTimer.current);
    await consultas.salvar(novo);
    setC(novo);
  }

  async function gerarOrcamento() {
    if (dados?.orc) return nav(`/orcamento/${dados.orc.id}`);
    const agora = Date.now();
    const o: Orcamento = {
      id: crypto.randomUUID(),
      pacienteId: p.id,
      consultaId: c!.id,
      etapa: 'rascunho',
      criadoEm: agora,
      atualizadoEm: agora,
      validadeDias: dados?.cli?.validadeDias ?? 15,
      itens: itensDoPlano(pr.plano, dados?.precos ?? []),
      descontoPct: 0,
      pagamento: pagamentoPadrao(),
      observacoes: '',
      historico: [{ etapa: 'rascunho', em: agora }],
    };
    await orcamentos.salvar(o);
    nav(`/orcamento/${o.id}`);
  }

  return (
    <div className="flex flex-col gap-5">
      <Cabecalho
        voltar={
          <Link to={`/pacientes/${p.id}`} className="mb-2 inline-flex items-center gap-1 text-sm text-petroleo-700">
            <ArrowLeft className="size-4" /> {p.nome}
          </Link>
        }
        titulo="Revisão do prontuário"
        subtitulo={`${new Date(c.data).toLocaleString('pt-BR')}${c.consentimentoGravacaoEm ? ' · gravação autorizada' : ''}`}
        acao={<Etiqueta cor={aprovada ? 'verde' : 'ambar'}>{aprovada ? 'Aprovado' : 'Rascunho'}</Etiqueta>}
      />

      <Aviso tipo="info" titulo="A IA não faz diagnóstico">
        O app só organizou o que você falou. Tudo aqui é um <strong>rascunho</strong> até você revisar e aprovar. Itens em <span className="rounded bg-incerto px-1">amarelo</span> precisam da sua conferência.
      </Aviso>

      {!aprovada && !!c.correcoes?.length && (
        <Aviso tipo="incerto" titulo="O app corrigiu estas palavras do áudio. Confira:">
          <ul className="my-1 flex flex-col gap-0.5">
            {c.correcoes.map((t, i) => (
              <li key={i}>
                “{t.de}” → <strong>{t.para}</strong>
                {t.origem === 'minha' && <span className="text-xs text-suave"> (correção sua)</span>}
              </li>
            ))}
          </ul>
          Nome de remédio errado no prontuário é coisa séria: confirme com o paciente.
          {c.transcricaoOriginal && (
            <button type="button" className="mt-1 block min-h-11 text-sm font-semibold text-petroleo-800 underline" onClick={desfazerCorrecoes}>
              Desfazer as correções automáticas
            </button>
          )}
        </Aviso>
      )}

      <details className="rounded-2xl border border-linha bg-white p-4 [&[open]>summary]:mb-3">
        <summary className="cursor-pointer font-semibold">Transcrição da consulta</summary>
        <AreaTexto rows={6} value={c.transcricao} disabled={aprovada} onChange={(e) => atualizar({ ...c, transcricao: e.target.value })} aria-label="Transcrição" />
        {!aprovada && (
          <div className="mt-2 flex flex-wrap gap-2">
            <Botao variante="secundario" tamanho="sm" onClick={reorganizar}>
              <RefreshCw className="size-4" /> Reorganizar a partir do texto
            </Botao>
          </div>
        )}
      </details>

      {!aprovada && (
        <form
          className="flex flex-col gap-2 rounded-2xl border border-linha bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void ensinarCorrecao();
          }}
        >
          <p className="text-sm font-semibold">O app errou uma palavra? Ensine uma vez e ele corrige sempre.</p>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Entrada aria-label="Como o app escreveu" placeholder="Como saiu (ex.: irmãos Jaro)" value={ouvido} onChange={(e) => setOuvido(e.target.value)} />
            <Entrada aria-label="Como é o certo" placeholder="Como é o certo (ex.: Mounjaro)" value={certo} onChange={(e) => setCerto(e.target.value)} />
            <Botao type="submit" variante="secundario" disabled={!ouvido.trim() || !certo.trim()}>
              Corrigir e lembrar
            </Botao>
          </div>
          {ensinou && (
            <p className="text-sm text-emerald-700" role="status">
              {ensinou}
            </p>
          )}
        </form>
      )}

      {!aprovada && (
        <Cartao className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 font-semibold">
                <Sparkles className="size-4 text-petroleo-600" /> Melhorar com IA local
              </p>
              <p className="text-sm text-suave">
                {ia?.ok ? `Roda no seu aparelho. Na primeira vez baixa ${MODELO_LLM.tamanho}.` : 'Precisa de um aparelho com WebGPU (Chrome/Edge recentes em computador ou celular mais novo). Sem ela, fica o resultado do leitor automático, que já funciona.'}
              </p>
            </div>
            <Botao variante="secundario" disabled={!ia?.ok || iaRodando} onClick={() => void melhorarComIA()}>
              {iaRodando ? 'Pensando…' : 'Melhorar'}
            </Botao>
          </div>
          {iaStatus && <p className="mt-2 text-sm text-suave" aria-live="polite">{iaStatus}</p>}
        </Cartao>
      )}

      <fieldset disabled={aprovada || iaRodando} aria-busy={iaRodando} className="flex min-w-0 flex-col gap-5">
        <Cartao className="flex flex-col gap-4 p-4">
          <h2 className="text-lg font-semibold">Prontuário</h2>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Queixa principal
            <AreaTexto rows={2} value={pr.queixa} onChange={(e) => setPr({ queixa: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Anamnese resumida
            <AreaTexto rows={2} value={pr.anamnese} onChange={(e) => setPr({ anamnese: e.target.value })} placeholder="Alergias, doenças, medicamentos…" />
          </label>
        </Cartao>

        <Cartao className="p-4">
          <h2 className="mb-3 text-lg font-semibold">Achados por dente</h2>
          <ListaAchados achados={pr.achados} aoMudar={(achados) => atualizar({ ...c, prontuario: { ...pr, achados }, odontograma: montarOdontograma(achados, pr.feitoHoje, pr.plano) })} />
        </Cartao>

        <Cartao className="p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Odontograma</h2>
            <Botao variante="fantasma" tamanho="sm" onClick={() => atualizar({ ...c, odontograma: montarOdontograma(pr.achados, pr.feitoHoje, pr.plano) })}>
              <RefreshCw className="size-4" /> Refazer pelos achados
            </Botao>
          </div>
          <p className="mb-2 text-sm text-suave">Toque em um dente para corrigir.</p>
          <Odontograma valor={c.odontograma} aoMudar={aprovada ? undefined : (od) => atualizar({ ...c, odontograma: od })} denticao={denticaoPorIdade(idade(p.nascimento))} />
        </Cartao>

        <Cartao className="p-4">
          <h2 className="mb-1 text-lg font-semibold">Feito hoje</h2>
          <ListaItens itens={pr.feitoHoje} aoMudar={(feitoHoje) => setPr({ feitoHoje })} semPrioridade />
        </Cartao>

        <Cartao className="p-4">
          <h2 className="mb-1 text-lg font-semibold">Plano de tratamento</h2>
          <p className="mb-3 text-sm text-suave">É daqui que sai o orçamento.</p>
          <ListaItens itens={pr.plano} aoMudar={(plano) => atualizar({ ...c, prontuario: { ...pr, plano }, odontograma: montarOdontograma(pr.achados, pr.feitoHoje, plano) })} />
        </Cartao>

        <Cartao className="p-4">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Observações
            <AreaTexto rows={3} value={pr.observacoes} onChange={(e) => setPr({ observacoes: e.target.value })} />
          </label>
        </Cartao>
      </fieldset>

      <div className="barra-acao z-10 flex flex-col gap-2 rounded-2xl border border-linha bg-white/95 p-3 shadow-lg backdrop-blur">
        {!aprovada ? (
          <>
            {incertos > 0 && <p className="text-center text-sm text-amber-900">Confira {incertos} item(ns) em amarelo para poder aprovar.</p>}
            <Botao tamanho="lg" disabled={incertos > 0} onClick={() => void aprovar()}>
              <Check className="size-5" /> Aprovar prontuário
            </Botao>
          </>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Botao variante="secundario" onClick={() => atualizar({ ...c, status: 'rascunho' })}>
              Reabrir para editar
            </Botao>
            <Botao tamanho="lg" className="flex-1" onClick={() => void gerarOrcamento()} disabled={!pr.plano.length && !dados.orc}>
              <FileText className="size-5" /> {dados.orc ? 'Ver orçamento' : 'Gerar orçamento'}
            </Botao>
          </div>
        )}
      </div>
    </div>
  );
}

function BotaoConferir({ aoConferir }: { aoConferir: () => void }) {
  return (
    <Botao tamanho="sm" variante="secundario" className="border-incerto-borda/60" onClick={aoConferir}>
      <Check className="size-4" /> Está certo
    </Botao>
  );
}

/** Campo de dente: aceita digitar tecla a tecla e só confirma números FDI válidos. */
function CampoDente({ dente, aoMudar }: { dente?: number; aoMudar: (d: number | undefined) => void }) {
  const [texto, setTexto] = useState(dente?.toString() ?? '');
  useEffect(() => setTexto(dente?.toString() ?? ''), [dente]);
  const invalido = texto !== '' && !ehFDIValido(+texto);
  return (
    <Entrada
      aria-label="Dente"
      aria-invalid={invalido}
      inputMode="numeric"
      maxLength={2}
      placeholder="Dente"
      className={invalido ? 'border-red-400' : undefined}
      value={texto}
      onChange={(e) => {
        const v = e.target.value.replace(/\D/g, '').slice(0, 2);
        setTexto(v);
        if (v === '') aoMudar(undefined);
        else if (ehFDIValido(+v)) aoMudar(+v);
      }}
      onBlur={() => invalido && setTexto(dente?.toString() ?? '')}
    />
  );
}

function ListaAchados({ achados, aoMudar }: { achados: Achado[]; aoMudar: (a: Achado[]) => void }) {
  const mudar = (i: number, m: Partial<Achado>) => aoMudar(achados.map((a, k) => (k === i ? { ...a, ...m } : a)));
  return (
    <div className="flex flex-col gap-2">
      {achados.length === 0 && <p className="text-sm text-suave">Nenhum achado organizado.</p>}
      {achados.map((a, i) => (
        <div key={a.id} className={cn('rounded-xl border p-3', a.incerto ? 'border-incerto-borda bg-incerto' : 'border-linha')}>
          {/* no celular a condição ocupa a linha inteira, para o nome não ficar cortado */}
          <div className="grid grid-cols-[4.5rem_1fr_auto] gap-2 sm:grid-cols-[4.5rem_1fr_5rem_auto]">
            <CampoDente dente={a.dente} aoMudar={(d) => mudar(i, { dente: d })} />
            <Selecao aria-label="Condição" className="order-first col-span-3 sm:order-none sm:col-span-1" value={a.condicao} onChange={(e) => mudar(i, { condicao: e.target.value as CondicaoKey })}>
              {Object.entries(ROTULO_CONDICAO).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Selecao>
            <Entrada aria-label="Faces" placeholder="Faces" value={a.faces.join('')} onChange={(e) => mudar(i, { faces: lerFaces(e.target.value) })} />
            <Botao variante="fantasma" className="px-2 sm:px-4" aria-label="Remover achado" onClick={() => aoMudar(achados.filter((_, k) => k !== i))}>
              <Trash2 className="size-4" />
            </Botao>
          </div>
          {a.incerto && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>⚠ {a.motivoIncerto ?? 'Confira'}</span>
              <BotaoConferir aoConferir={() => mudar(i, { incerto: false, motivoIncerto: undefined })} />
            </div>
          )}
          {a.trecho && <p className="mt-1.5 text-xs text-suave italic">“{a.trecho}”</p>}
        </div>
      ))}
      <Botao variante="secundario" tamanho="sm" className="self-start" onClick={() => aoMudar([...achados, { id: crypto.randomUUID(), faces: [], condicao: 'carie', incerto: false, trecho: '', origem: 'manual' }])}>
        <Plus className="size-4" /> Adicionar achado
      </Botao>
    </div>
  );
}

function ListaItens({ itens, aoMudar, semPrioridade }: { itens: ItemPlano[]; aoMudar: (i: ItemPlano[]) => void; semPrioridade?: boolean }) {
  const mudar = (i: number, m: Partial<ItemPlano>) => aoMudar(itens.map((a, k) => (k === i ? { ...a, ...m } : a)));
  const ordenados = semPrioridade ? itens : itens;
  return (
    <div className="flex flex-col gap-2">
      {itens.length === 0 && <p className="text-sm text-suave">Nada por aqui.</p>}
      {ordenados.map((it, i) => (
        <div key={it.id} className={cn('rounded-xl border p-3', it.incerto ? 'border-incerto-borda bg-incerto' : 'border-linha')}>
          <div className={cn('grid gap-2', semPrioridade ? 'grid-cols-[4.5rem_1fr_auto] sm:grid-cols-[1fr_5rem_6rem_auto]' : 'grid-cols-[4.5rem_4.5rem_1fr_auto] sm:grid-cols-[1fr_5rem_6rem_8rem_auto]')}>
            <Selecao aria-label="Procedimento" className={cn('sm:col-span-1', semPrioridade ? 'col-span-3' : 'col-span-4')} value={it.procedimento} onChange={(e) => mudar(i, { procedimento: e.target.value })}>
              {!CATALOGO_POR_ID[it.procedimento] && <option value={it.procedimento}>{it.procedimento}</option>}
              {CATALOGO.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Selecao>
            <CampoDente dente={it.dente} aoMudar={(d) => mudar(i, { dente: d })} />
            <Entrada aria-label="Faces" placeholder="Faces" value={it.faces.join('')} onChange={(e) => mudar(i, { faces: lerFaces(e.target.value) })} />
            {!semPrioridade && (
              <Selecao aria-label="Prioridade" value={it.prioridade} onChange={(e) => mudar(i, { prioridade: e.target.value as Prioridade })}>
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </Selecao>
            )}
            <Botao variante="fantasma" className="px-2 sm:px-4" aria-label="Remover item" onClick={() => aoMudar(itens.filter((_, k) => k !== i))}>
              <Trash2 className="size-4" />
            </Botao>
          </div>
          {it.incerto && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>⚠ {it.motivoIncerto ?? 'Confira'}</span>
              <BotaoConferir aoConferir={() => mudar(i, { incerto: false, motivoIncerto: undefined })} />
            </div>
          )}
          {it.trecho && <p className="mt-1.5 text-xs text-suave italic">“{it.trecho}”</p>}
        </div>
      ))}
      <Botao variante="secundario" tamanho="sm" className="self-start" onClick={() => aoMudar([...itens, { id: crypto.randomUUID(), procedimento: 'avaliacao', faces: [], prioridade: 'media', incerto: false, trecho: '', origem: 'manual' }])}>
        <Plus className="size-4" /> Adicionar item
      </Botao>
    </div>
  );
}
