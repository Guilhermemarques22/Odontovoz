import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Camera, Save, Share2, Trash2 } from 'lucide-react';
import { Aviso, Botao, Cabecalho, Caixa, Cartao, Vazio, cn } from '@/components/ui';
import { useCarregar } from '@/hooks/useCarregar';
import { fotos, orcamentos, pacientes } from '@/lib/db/repositorio';
import { AVISO_SIMULACAO, bocaAberta, clarearDentes, mascaraPoligono, suavizar, type Ponto } from '@/lib/sorriso/clarear';
import { encontrarBoca, fecharDetector } from '@/lib/sorriso/rosto';
import { baixarArquivo } from '@/lib/backup';
import { primeiroNome } from '@/lib/orcamento/link';
import type { FotoSorriso } from '@/lib/tipos';

const NIVEIS = [
  { valor: 0.35, rotulo: 'Suave' },
  { valor: 0.6, rotulo: 'Médio' },
  { valor: 0.85, rotulo: 'Forte' },
];

type Fase = 'inicio' | 'processando' | 'pronto';

export default function Sorriso() {
  const { pacienteId = '' } = useParams();
  const [busca] = useSearchParams();
  const orcamentoId = busca.get('orcamento') ?? undefined;
  const { dados } = useCarregar(async () => ({ p: await pacientes.obter(pacienteId), salvas: await fotos.onde('pacienteId', pacienteId) }), [pacienteId]);

  const [consentimento, setConsentimento] = useState<number | null>(null);
  const [fase, setFase] = useState<Fase>('inicio');
  const [status, setStatus] = useState('');
  const [erro, setErro] = useState('');
  const [nivel, setNivel] = useState(1);
  const [antes, setAntes] = useState<string>('');
  const [depois, setDepois] = useState<string>('');
  const [salva, setSalva] = useState<FotoSorriso | null>(null);
  const [envioAutorizado, setEnvioAutorizado] = useState<number | null>(null);
  const original = useRef<HTMLCanvasElement | null>(null);
  const boca = useRef<Ponto[] | null>(null);
  const [aviso, setAviso] = useState('');

  // ao sair da tela, libera a memória do leitor de rosto
  useEffect(() => () => void fecharDetector(), []);

  // reaplica o clareamento quando muda a intensidade
  useEffect(() => {
    if (fase !== 'pronto' || !original.current || !boca.current) return;
    setDepois(aplicar(original.current, boca.current, NIVEIS[nivel].valor));
    setSalva(null);
  }, [nivel, fase]);

  if (!dados) return null;
  const p = dados.p;
  if (!p) return <Vazio titulo="Paciente não encontrado" />;

  async function escolherFoto(arquivo?: File) {
    if (!arquivo) return;
    setErro('');
    setFase('processando');
    try {
      setStatus('Preparando a foto…');
      const c = await paraCanvas(arquivo, 1280);
      setStatus('Procurando o sorriso na foto (no seu aparelho)…');
      const pts = await encontrarBoca(c);
      if (!pts) throw new Error('Não encontrei um rosto na foto. Tente uma foto de frente, com boa luz.');
      if (!bocaAberta(pts)) throw new Error('A boca parece fechada. Peça para o paciente sorrir mostrando os dentes e tire outra foto.');
      original.current = c;
      boca.current = pts;
      setAntes(c.toDataURL('image/jpeg', 0.88));
      setFase('pronto'); // o efeito acima aplica o clareamento
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setFase('inicio');
    } finally {
      setStatus('');
    }
  }

  async function salvar() {
    const f: FotoSorriso = {
      id: salva?.id ?? crypto.randomUUID(),
      pacienteId: p!.id,
      orcamentoId,
      criadoEm: Date.now(),
      consentimentoImagemEm: consentimento!,
      autorizouEnvioEm: envioAutorizado ?? undefined,
      intensidade: NIVEIS[nivel].valor,
      antes,
      depois: await comAviso(depois),
    };
    await fotos.salvar(f);
    setSalva(f);
  }

  /** Guarda quando o paciente autorizou receber a imagem (também na simulação já guardada). */
  async function autorizarEnvio(v: boolean) {
    const quando = v ? Date.now() : null;
    setEnvioAutorizado(quando);
    if (salva) {
      const f = { ...salva, autorizouEnvioEm: quando ?? undefined };
      await fotos.salvar(f);
      setSalva(f);
    }
  }

  async function compartilhar() {
    setAviso('');
    const blob = await ladoALado(antes, depois);
    const nome = `simulacao-sorriso-${primeiroNome(p!.nome).toLowerCase()}.jpg`;
    const arq = new File([blob], nome, { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [arq] })) {
      const enviou = await navigator.share({ files: [arq], title: 'Simulação do sorriso', text: AVISO_SIMULACAO }).then(
        () => true,
        () => false,
      );
      if (!enviou) return; // a pessoa cancelou: nada muda no orçamento
    } else {
      baixarArquivo(blob, nome);
      setAviso('A imagem foi baixada para este aparelho, sem criptografia. Depois de enviar ao paciente, apague o arquivo da pasta de downloads.');
    }
    // registra a autorização junto com o envio
    if (salva && !salva.autorizouEnvioEm && envioAutorizado) await autorizarEnvio(true);
    if (orcamentoId) {
      const o = await orcamentos.obter(orcamentoId);
      if (o && !o.incluirFoto) await orcamentos.salvar({ ...o, incluirFoto: true });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Cabecalho
        voltar={
          <Link to={orcamentoId ? `/orcamento/${orcamentoId}` : `/pacientes/${p.id}`} className="mb-2 inline-flex items-center gap-1 text-sm text-petroleo-700">
            <ArrowLeft className="size-4" /> Voltar
          </Link>
        }
        titulo="Prévia do clareamento"
        subtitulo={p.nome}
      />

      <Aviso tipo="incerto" titulo={AVISO_SIMULACAO}>
        É só uma ilustração para ajudar na conversa: o app clareia a cor da imagem, não analisa os dentes e não faz diagnóstico. O resultado real depende de avaliação.
      </Aviso>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">1. Autorização de imagem</h2>
        <Caixa marcado={!!consentimento} aoMudar={(v) => setConsentimento(v ? Date.now() : null)} obrigatorio desativado={fase !== 'inicio'}>
          <strong>O paciente autorizou tirar uma foto do sorriso</strong> para esta simulação. A foto fica só neste aparelho, criptografada.
          {consentimento && <span className="mt-1 block text-xs text-suave">Registrado em {new Date(consentimento).toLocaleString('pt-BR')}</span>}
        </Caixa>
      </section>

      {fase !== 'pronto' && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">2. Foto</h2>
          <label className={cn('flex min-h-20 cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-4 text-lg font-semibold', consentimento && fase === 'inicio' ? 'border-petroleo-300 bg-white text-petroleo-800 hover:bg-petroleo-50' : 'pointer-events-none border-linha text-suave opacity-60')}>
            <Camera className="size-6" /> {fase === 'processando' ? status || 'Processando…' : 'Tirar ou escolher foto'}
            <input type="file" accept="image/*" className="sr-only" disabled={!consentimento || fase !== 'inicio'} onChange={(e) => void escolherFoto(e.target.files?.[0])} aria-label="Tirar ou escolher foto do sorriso" />
          </label>
          <p className="text-xs text-suave">Dica: foto de frente, boa luz, sorriso mostrando os dentes. Na primeira vez o app prepara o leitor de rosto (ele já vem dentro do app; a foto não sai do aparelho).</p>
        </section>
      )}

      {erro && <Aviso tipo="alerta">{erro}</Aviso>}

      {fase === 'pronto' && (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="font-semibold">2. Antes e depois</h2>
            <AntesDepois antes={antes} depois={depois} />
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Intensidade">
              <span className="text-sm font-semibold">Intensidade:</span>
              {NIVEIS.map((n, i) => (
                <button key={n.rotulo} onClick={() => setNivel(i)} aria-pressed={nivel === i} className={cn('min-h-11 rounded-full border px-4 text-sm font-medium', nivel === i ? 'border-petroleo-700 bg-petroleo-700 text-white' : 'border-linha bg-white')}>
                  {n.rotulo}
                </button>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-semibold">3. Guardar ou enviar</h2>
            <div className="flex flex-wrap gap-2">
              <Botao variante="secundario" onClick={() => void salvar()} disabled={!!salva}>
                <Save className="size-4" /> {salva ? 'Guardada no aparelho' : 'Guardar no aparelho'}
              </Botao>
              <Botao
                variante="fantasma"
                onClick={() => {
                  setFase('inicio');
                  setAntes('');
                  setDepois('');
                  setSalva(null);
                  original.current = null;
                }}
              >
                Tirar outra foto
              </Botao>
            </div>
            <Caixa marcado={!!envioAutorizado} aoMudar={(v) => void autorizarEnvio(v)}>
              <strong>O paciente autorizou receber esta imagem</strong> no WhatsApp dele.
            </Caixa>
            <Botao variante="whats" disabled={!envioAutorizado} onClick={() => void compartilhar()}>
              <Share2 className="size-4" /> Enviar imagem ao paciente
            </Botao>
            {aviso && <Aviso tipo="incerto">{aviso}</Aviso>}
            <p className="text-xs leading-relaxed text-suave">
              A imagem vai pelo menu de compartilhar do celular (escolha o WhatsApp), com o aviso “{AVISO_SIMULACAO}” gravado nela. Ela <strong>não</strong> vai dentro do link do orçamento: a página do paciente só diz que a simulação foi enviada à parte.
            </p>
          </section>
        </>
      )}

      {dados.salvas.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">Simulações guardadas</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {dados.salvas
              .sort((a, b) => b.criadoEm - a.criadoEm)
              .map((f) => (
                <Cartao key={f.id} className="overflow-hidden">
                  <img src={f.depois} alt={`Simulação de ${new Date(f.criadoEm).toLocaleDateString('pt-BR')}`} className="aspect-square w-full object-cover" />
                  <div className="flex items-center justify-between p-2 text-xs text-suave">
                    {new Date(f.criadoEm).toLocaleDateString('pt-BR')}
                    <button className="grid size-11 place-items-center rounded-lg hover:bg-red-50" aria-label="Apagar simulação" onClick={() => confirm('Apagar esta simulação do aparelho?') && void fotos.excluir(f.id)}>
                      <Trash2 className="size-4 text-red-700" />
                    </button>
                  </div>
                </Cartao>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Comparador arrastável: a linha divide o antes (esquerda) e o depois (direita). */
function AntesDepois({ antes, depois }: { antes: string; depois: string }) {
  const [pos, setPos] = useState(50);
  return (
    <div className="relative overflow-hidden rounded-2xl border border-linha bg-black select-none focus-within:ring-4 focus-within:ring-petroleo-400">
      <img src={depois} alt="Depois (simulação)" className="block w-full" draggable={false} />
      <img src={antes} alt="Antes" className="absolute inset-0 block h-full w-full" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} draggable={false} />
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }} aria-hidden />
      <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">Antes</span>
      <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">Depois</span>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/65 px-3 py-1.5 text-center text-xs font-semibold text-white">{AVISO_SIMULACAO}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(+e.target.value)}
        aria-label="Comparar antes e depois"
        aria-valuetext={`${pos}% mostrando o antes`}
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}

async function paraCanvas(arquivo: Blob, max: number): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(arquivo);
  const esc = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * esc);
  c.height = Math.round(bmp.height * esc);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

function aplicar(orig: HTMLCanvasElement, pts: Ponto[], intensidade: number): string {
  const w = orig.width;
  const h = orig.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(orig, 0, 0);
  // trabalha só no retângulo da boca (mais rápido)
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  const m = 6;
  const x0 = Math.max(0, Math.floor(Math.min(...xs)) - m);
  const y0 = Math.max(0, Math.floor(Math.min(...ys)) - m);
  const x1 = Math.min(w, Math.ceil(Math.max(...xs)) + m);
  const y1 = Math.min(h, Math.ceil(Math.max(...ys)) + m);
  const rw = x1 - x0;
  const rh = y1 - y0;
  if (rw <= 0 || rh <= 0) return c.toDataURL('image/jpeg', 0.88);
  const dados = ctx.getImageData(x0, y0, rw, rh);
  const local = pts.map((q) => ({ x: q.x - x0, y: q.y - y0 }));
  const mascara = suavizar(mascaraPoligono(rw, rh, local), rw, rh, Math.max(1, Math.round(rw / 60)));
  clarearDentes(dados.data, mascara, intensidade);
  ctx.putImageData(dados, x0, y0);
  return c.toDataURL('image/jpeg', 0.88);
}

function carregar(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, falha) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = falha;
    i.src = src;
  });
}

function faixaAviso(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const alt = Math.max(28, Math.round(h * 0.06));
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(0, h - alt, w, alt);
  ctx.fillStyle = '#fff';
  ctx.font = `600 ${Math.round(alt * 0.42)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(AVISO_SIMULACAO, w / 2, h - alt / 2, w - 16);
}

/** "Depois" com o aviso gravado na imagem. */
async function comAviso(src: string): Promise<string> {
  const i = await carregar(src);
  const c = document.createElement('canvas');
  c.width = i.width;
  c.height = i.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(i, 0, 0);
  faixaAviso(ctx, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.88);
}

/** Antes e depois lado a lado, com rótulos e o aviso gravado. */
async function ladoALado(a: string, d: string): Promise<Blob> {
  const [ia, id] = await Promise.all([carregar(a), carregar(d)]);
  const esc = Math.min(1, 800 / ia.width);
  const w = Math.round(ia.width * esc);
  const h = Math.round(ia.height * esc);
  const c = document.createElement('canvas');
  c.width = w * 2;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(ia, 0, 0, w, h);
  ctx.drawImage(id, w, 0, w, h);
  ctx.font = `600 ${Math.round(h * 0.035)}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  for (const [t, x] of [['Antes', 12], ['Depois (simulação)', w + 12]] as const) {
    const tw = ctx.measureText(t).width;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 6, 10, tw + 12, h * 0.05);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'top';
    ctx.fillText(t, x, 14);
  }
  faixaAviso(ctx, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.88));
}
