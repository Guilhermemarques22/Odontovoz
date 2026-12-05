import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Keyboard, Lock, Mic, Pause, Play, Search, Square, UserPlus, Zap } from 'lucide-react';
import { Aviso, Botao, Cabecalho, Caixa, Cartao, Entrada, AreaTexto, Modal, cn } from '@/components/ui';
import { FormPaciente } from '@/components/FormPaciente';
import { useCarregar } from '@/hooks/useCarregar';
import { config, consultas, pacientes } from '@/lib/db/repositorio';
import { Gravador, paraPcm16k } from '@/lib/transcricao/audio';
import { ReconhecimentoNavegador, reconhecimentoSuportado } from '@/lib/transcricao/navegador';
import { corrigirTranscricao } from '@/lib/transcricao/correcoes';
import { MODELOS_WHISPER, carregarWhisper, formatarMB, modeloEmCache, temWebGPU, transcreverWhisper, type Progresso } from '@/lib/transcricao/whisper';
import { parsearTranscricao } from '@/lib/parser/parser';
import { montarOdontograma } from '@/lib/odontograma';
import { semAcento } from '@/lib/parser/dicionario';
import { registrarAtividade } from '@/lib/db/sessao';
import type { Consulta, Paciente } from '@/lib/tipos';

type Motor = 'whisper' | 'navegador' | 'digitado';
type Fase = 'preparar' | 'gravando' | 'pausado' | 'processando';

export function Gravacao() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { dados } = useCarregar(async () => ({ ps: await pacientes.todos(), cli: await config.clinica(), sin: await config.sinonimos(), corr: await config.correcoes() }));
  const [pacienteId, setPacienteId] = useState(params.get('paciente') ?? '');
  const [busca, setBusca] = useState('');
  const [novoPac, setNovoPac] = useState(false);
  const [consentimento, setConsentimento] = useState<number | null>(null);
  const [motor, setMotor] = useState<Motor>('whisper');
  const [fase, setFase] = useState<Fase>('preparar');
  const [segundos, setSegundos] = useState(0);
  const [textoAoVivo, setTextoAoVivo] = useState('');
  const [textoDigitado, setTextoDigitado] = useState('');
  const [etapas, setEtapas] = useState<{ t: string; ok: boolean }[]>([]);
  const [progresso, setProgresso] = useState<Progresso | null>(null);
  const [erro, setErro] = useState('');
  const [emCache, setEmCache] = useState<boolean | null>(null);
  const gravador = useRef<Gravador | null>(null);
  const reconhecedor = useRef<ReconhecimentoNavegador | null>(null);
  /** Áudio já convertido, guardado só na memória para tentar de novo se a transcrição falhar. */
  const pcmGuardado = useRef<Float32Array | null>(null);
  const [audioPendente, setAudioPendente] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const niveis = useRef<number[]>([]);
  const carregamento = useRef<Promise<void> | null>(null);
  const modelo = dados?.cli?.modeloWhisper ?? 'base';

  const motorEscolhido = useRef(false);
  useEffect(() => {
    // aplica o modo padrão só uma vez e só se o dentista ainda não escolheu outro
    if (dados?.cli && !motorEscolhido.current) {
      motorEscolhido.current = true;
      setMotor(dados.cli.motorTranscricao === 'navegador' && reconhecimentoSuportado() ? 'navegador' : 'whisper');
    }
  }, [dados?.cli]);
  const escolherMotor = (m: Motor) => {
    motorEscolhido.current = true;
    setMotor(m);
  };
  useEffect(() => {
    void modeloEmCache(modelo).then(setEmCache);
  }, [modelo]);

  // cronômetro + onda
  useEffect(() => {
    if (fase !== 'gravando') return;
    const t = setInterval(() => {
      setSegundos((s) => s + 1);
      registrarAtividade(); // consulta longa sem tocar na tela não deve bloquear o app no meio da gravação
    }, 1000);
    let raf = 0;
    const desenhar = () => {
      const c = canvas.current;
      const g = gravador.current;
      if (c && g) {
        niveis.current.push(g.nivel());
        if (niveis.current.length > 60) niveis.current.shift();
        const ctx = c.getContext('2d')!;
        ctx.clearRect(0, 0, c.width, c.height);
        const w = c.width / 60;
        niveis.current.forEach((n, i) => {
          const h = Math.max(4, n * c.height);
          ctx.fillStyle = '#248489';
          ctx.fillRect(i * w + 1, (c.height - h) / 2, w - 2, h);
        });
      }
      raf = requestAnimationFrame(desenhar);
    };
    raf = requestAnimationFrame(desenhar);
    return () => {
      clearInterval(t);
      cancelAnimationFrame(raf);
    };
  }, [fase]);

  // enquanto transcreve (pode levar minutos), também não bloqueia
  useEffect(() => {
    if (fase !== 'processando' && fase !== 'pausado') return;
    const t = setInterval(registrarAtividade, 30_000);
    return () => clearInterval(t);
  }, [fase]);

  // ao sair da tela: para o microfone e o reconhecimento do navegador (que reinicia sozinho se não for parado)
  useEffect(
    () => () => {
      reconhecedor.current?.pausar();
      gravador.current?.liberar();
    },
    [],
  );

  const paciente = dados?.ps.find((p) => p.id === pacienteId);
  const podeGravar = !!paciente && !!consentimento;

  function prepararModelo() {
    carregamento.current ??= carregarWhisper(modelo, setProgresso, (t) => setEtapas((e) => [...e, { t, ok: true }])).then(() => {
      setProgresso(null);
      setEmCache(true);
    });
    carregamento.current.catch(() => (carregamento.current = null));
    return carregamento.current;
  }

  async function iniciar() {
    setErro('');
    pcmGuardado.current = null;
    setAudioPendente(false);
    try {
      if (motor === 'navegador') {
        reconhecedor.current = new ReconhecimentoNavegador(setTextoAoVivo, setErro);
        reconhecedor.current.iniciar();
      }
      gravador.current = new Gravador();
      if (motor === 'whisper' || motor === 'navegador') {
        try {
          await gravador.current.iniciar();
        } catch {
          if (motor === 'whisper') throw new Error('Não foi possível usar o microfone. Verifique a permissão do navegador.');
          gravador.current = null; // no modo rápido a onda é só enfeite
        }
      }
      if (motor === 'whisper') void prepararModelo(); // baixa o modelo enquanto grava
      setFase('gravando');
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  function pausar() {
    gravador.current?.pausar();
    reconhecedor.current?.pausar();
    setFase('pausado');
  }
  function retomar() {
    gravador.current?.retomar();
    reconhecedor.current?.retomar();
    setFase('gravando');
  }

  async function finalizar(textoPronto?: string) {
    if (!paciente || !consentimento) return;
    setFase('processando');
    setErro('');
    const marcar = (t: string) => setEtapas((e) => [...e.map((x) => ({ ...x, ok: true })), { t, ok: false }]);
    try {
      let texto = textoPronto ?? '';
      if (motor === 'navegador') {
        texto = reconhecedor.current?.parar() ?? textoAoVivo;
        await gravador.current?.parar();
      } else if (motor === 'whisper') {
        marcar('Preparando o áudio…');
        const pcm = pcmGuardado.current ?? (await paraPcm16k(await gravador.current!.parar()));
        pcmGuardado.current = pcm;
        marcar(emCache ? 'Carregando o modelo de transcrição…' : 'Baixando o modelo de transcrição (só na primeira vez)…');
        await prepararModelo();
        marcar('Transcrevendo (no seu aparelho)…');
        texto = await transcreverWhisper(pcm.slice()); // cópia: o original fica para tentar de novo
      }
      if (!texto.trim()) throw new Error('Não consegui ouvir nada. Tente gravar de novo mais perto do aparelho, ou digite o texto.');
      // corrige remédios, siglas e as palavras que o dentista ensinou (não vale para o texto digitado)
      const original = texto;
      const corr = textoPronto === undefined ? corrigirTranscricao(texto, dados?.corr) : { texto, trocas: [] };
      texto = corr.texto;
      marcar('Organizando o prontuário…');
      const r = parsearTranscricao(texto, { sinonimos: dados?.sin });
      const c: Consulta = {
        id: crypto.randomUUID(),
        pacienteId: paciente.id,
        data: Date.now(),
        status: 'rascunho',
        consentimentoGravacaoEm: consentimento,
        duracaoSeg: segundos,
        motor,
        transcricao: texto,
        ...(corr.trocas.length ? { transcricaoOriginal: original, correcoes: corr.trocas } : {}),
        prontuario: { queixa: r.queixa, anamnese: r.anamnese.join('\n'), achados: r.achados, feitoHoje: r.feitoHoje, plano: r.plano, observacoes: '' },
        odontograma: montarOdontograma(r.achados, r.feitoHoje, r.plano),
      };
      await consultas.salvar(c);
      pcmGuardado.current = null;
      setAudioPendente(false);
      nav(`/consulta/${c.id}`, { replace: true });
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setFase(textoPronto !== undefined ? 'preparar' : 'pausado');
      if (motor === 'whisper') {
        setFase('preparar');
        setAudioPendente(!!pcmGuardado.current);
      }
    }
  }

  const q = semAcento(busca);
  const filtrados = (dados?.ps ?? []).filter((p) => !q || semAcento(p.nome).includes(q)).slice(0, 6);
  const mm = String(Math.floor(segundos / 60)).padStart(2, '0');
  const ss = String(segundos % 60).padStart(2, '0');

  if (fase === 'processando') {
    return (
      <div className="mx-auto max-w-md py-10">
        <h1 className="titulo-display mb-6 text-2xl font-semibold text-petroleo-900">Processando a consulta</h1>
        <Cartao className="p-5">
          <ol className="flex flex-col gap-3">
            {etapas.map((e, i) => (
              <li key={i} className="flex items-center gap-3">
                {e.ok ? <Check className="size-5 text-emerald-600" /> : <span className="size-5 animate-spin rounded-full border-2 border-petroleo-200 border-t-petroleo-700" />}
                <span className={e.ok ? 'text-suave' : 'font-medium'}>{e.t}</span>
              </li>
            ))}
          </ol>
          {progresso && progresso.total > 0 && (
            <div className="mt-5">
              <div className="h-3 overflow-hidden rounded-full bg-petroleo-100" role="progressbar" aria-valuenow={Math.round(progresso.progresso)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full bg-petroleo-600 transition-all" style={{ width: `${progresso.progresso}%` }} />
              </div>
              <p className="mt-1 text-sm text-suave">
                {formatarMB(progresso.baixado)} de {formatarMB(progresso.total)} — fica guardado no aparelho para as próximas vezes.
              </p>
            </div>
          )}
          {erro && <Aviso tipo="alerta" className="mt-4">{erro}</Aviso>}
        </Cartao>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Cabecalho titulo="Nova consulta" />

      {/* 1. paciente */}
      <section>
        <h2 className="mb-2 font-semibold">1. Paciente</h2>
        {paciente ? (
          <Cartao className="flex items-center justify-between p-4">
            <span className="font-semibold">{paciente.nome}</span>
            {fase === 'preparar' && (
              <Botao variante="fantasma" tamanho="sm" onClick={() => setPacienteId('')}>
                Trocar
              </Botao>
            )}
          </Cartao>
        ) : (
          <Cartao className="p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-suave" />
              <Entrada placeholder="Buscar paciente" value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-11" aria-label="Buscar paciente" />
            </div>
            <ul className="mt-2 flex flex-col">
              {filtrados.map((p: Paciente) => (
                <li key={p.id}>
                  <button className="min-h-12 w-full rounded-lg px-3 text-left hover:bg-petroleo-50" onClick={() => setPacienteId(p.id)}>
                    {p.nome}
                  </button>
                </li>
              ))}
            </ul>
            <Botao variante="secundario" className="mt-2 w-full" onClick={() => setNovoPac(true)}>
              <UserPlus className="size-5" /> Cadastrar novo paciente
            </Botao>
          </Cartao>
        )}
      </section>

      {/* 2. consentimento */}
      <section>
        <h2 className="mb-2 font-semibold">2. Autorização</h2>
        <Caixa marcado={!!consentimento} aoMudar={(v) => setConsentimento(v ? Date.now() : null)} obrigatorio desativado={fase !== 'preparar' || audioPendente}>
          <strong>O paciente (ou responsável) autorizou a gravação</strong> desta consulta para gerar o prontuário.
          {consentimento && <span className="mt-1 block text-xs text-suave">Registrado em {new Date(consentimento).toLocaleString('pt-BR')}</span>}
        </Caixa>
      </section>

      {/* 3. modo */}
      {fase === 'preparar' && (
        <section>
          <h2 className="mb-2 font-semibold">3. Como transcrever</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            <OpcaoMotor ativo={motor === 'whisper'} aoEscolher={() => escolherMotor('whisper')} Icone={Lock} titulo="Privado (no aparelho)" texto={emCache ? 'Modelo já baixado. O áudio não sai daqui.' : `Baixa o modelo uma vez (${MODELOS_WHISPER[modelo].tamanho}). O áudio não sai daqui.`} />
            <OpcaoMotor ativo={motor === 'navegador'} aoEscolher={() => escolherMotor('navegador')} Icone={Zap} titulo="Rápido (navegador)" texto={reconhecimentoSuportado() ? 'Texto em tempo real. Precisa de internet.' : 'Não disponível neste navegador.'} desativado={!reconhecimentoSuportado()} />
            <OpcaoMotor ativo={motor === 'digitado'} aoEscolher={() => escolherMotor('digitado')} Icone={Keyboard} titulo="Digitar ou colar" texto="Sem microfone: escreva ou cole o texto." />
          </div>
          {motor === 'navegador' && (
            <Aviso tipo="incerto" className="mt-2">
              No modo rápido, o áudio passa pelo serviço de voz do navegador (Google no Chrome, Apple no Safari). Para total privacidade, use o modo Privado.
            </Aviso>
          )}
          {motor !== 'digitado' && (
            <details className="mt-2 text-sm text-suave">
              <summary className="cursor-pointer font-semibold text-petroleo-800">Dicas para a transcrição sair melhor</summary>
              <ul className="mt-1 list-disc pl-5">
                <li>Celular a uns 20 a 30 cm da boca, longe de barulho (ar-condicionado, sugador, rádio).</li>
                <li>Fale em ritmo calmo e faça uma pequena pausa antes de nomes de remédio.</li>
                <li>Nomes de remédio e siglas são os mais difíceis: o app corrige os mais comuns e mostra o que trocou. Se errar sempre a mesma palavra, ensine na revisão.</li>
                {motor === 'whisper' && modelo === 'base' && <li>No computador, o modelo “Small” (em Ajustes → Transcrição) acerta mais, mas é mais lento.</li>}
              </ul>
            </details>
          )}
          {motor === 'whisper' && !temWebGPU() && <p className="mt-2 text-sm text-suave">Este aparelho não tem aceleração gráfica (WebGPU): a transcrição privada vai funcionar, mas mais devagar.</p>}
        </section>
      )}

      {erro && <Aviso tipo="alerta">{erro}</Aviso>}

      {audioPendente && fase === 'preparar' && (
        <Cartao className="flex flex-col gap-3 p-4">
          <p className="text-sm">
            A gravação de {mm}:{ss} <strong>não foi perdida</strong>. Ela está guardada só na memória deste aparelho até você sair desta tela.
          </p>
          <div className="flex flex-wrap gap-2">
            <Botao onClick={() => void finalizar()}>Tentar transcrever de novo</Botao>
            <Botao
              variante="secundario"
              onClick={() => {
                pcmGuardado.current = null;
                setAudioPendente(false);
                setSegundos(0);
              }}
            >
              Descartar e gravar de novo
            </Botao>
          </div>
        </Cartao>
      )}

      {/* 4. gravar */}
      {motor === 'digitado' && fase === 'preparar' ? (
        <section className="flex flex-col gap-3">
          <AreaTexto rows={8} value={textoDigitado} onChange={(e) => setTextoDigitado(e.target.value)} placeholder="Ex.: O 36 tem cárie na oclusal. Vamos fazer resina no 36. Profilaxia." aria-label="Texto da consulta" />
          <Botao tamanho="lg" disabled={!podeGravar || !textoDigitado.trim()} onClick={() => void finalizar(textoDigitado)}>
            Organizar prontuário
          </Botao>
        </section>
      ) : (
        <section className="flex flex-col items-center gap-4 py-4">
          <div className="text-5xl font-light tabular-nums text-petroleo-900" aria-live="off">
            {mm}:{ss}
          </div>
          <canvas ref={canvas} width={600} height={80} className={cn('h-16 w-full max-w-md', fase === 'preparar' && 'opacity-30')} aria-hidden />
          {fase === 'preparar' && (
            <button onClick={() => void iniciar()} disabled={!podeGravar} className="grid size-36 place-items-center rounded-full bg-[#0F5C63] text-white shadow-xl transition hover:bg-[#0B474D] disabled:bg-slate-300 disabled:shadow-none" aria-label="Começar a gravar">
              <Mic className="size-16" />
            </button>
          )}
          {(fase === 'gravando' || fase === 'pausado') && (
            <div className="flex items-center gap-6">
              <button onClick={fase === 'gravando' ? pausar : retomar} className="grid size-24 place-items-center rounded-full border-2 border-petroleo-200 bg-white text-petroleo-800 shadow" aria-label={fase === 'gravando' ? 'Pausar' : 'Continuar'}>
                {fase === 'gravando' ? <Pause className="size-10" /> : <Play className="size-10" />}
              </button>
              <button onClick={() => void finalizar()} className={cn('grid size-36 place-items-center rounded-full bg-[#0F5C63] text-white shadow-xl', fase === 'gravando' && 'gravando')} aria-label="Parar e organizar">
                <Square className="size-14" fill="currentColor" />
              </button>
            </div>
          )}
          <p className="text-center text-suave">
            {fase === 'preparar' && (podeGravar ? 'Toque para começar a gravar' : 'Escolha o paciente e confirme a autorização')}
            {fase === 'gravando' && 'Gravando… fale normalmente. Toque no quadrado para terminar.'}
            {fase === 'pausado' && 'Pausado'}
          </p>
          {progresso && progresso.total > 0 && fase !== 'preparar' && <p className="text-sm text-suave">Baixando modelo: {Math.round(progresso.progresso)}%</p>}
          {motor === 'navegador' && textoAoVivo && (
            <Cartao className="w-full p-4 text-sm leading-relaxed text-suave" aria-live="polite">
              {textoAoVivo}
            </Cartao>
          )}
        </section>
      )}

      <Modal aberto={novoPac} aoFechar={() => setNovoPac(false)} titulo="Novo paciente">
        <FormPaciente aoSalvar={(p) => (setPacienteId(p.id), setNovoPac(false))} aoCancelar={() => setNovoPac(false)} />
      </Modal>
    </div>
  );
}

function OpcaoMotor({ ativo, aoEscolher, Icone, titulo, texto, desativado }: { ativo: boolean; aoEscolher: () => void; Icone: typeof Lock; titulo: string; texto: string; desativado?: boolean }) {
  return (
    <button disabled={desativado} onClick={aoEscolher} aria-pressed={ativo} className={cn('flex min-h-24 flex-col items-start gap-1 rounded-2xl border p-4 text-left disabled:opacity-50', ativo ? 'border-petroleo-500 bg-petroleo-50 ring-2 ring-petroleo-200' : 'border-linha bg-white hover:bg-petroleo-50/50')}>
      <span className="flex items-center gap-2 font-semibold">
        <Icone className="size-4" /> {titulo}
      </span>
      <span className="text-sm text-suave">{texto}</span>
    </button>
  );
}
