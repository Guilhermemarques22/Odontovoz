import { useState } from 'react';
import type { EstadoDente, Face, Odontograma as Od, StatusDente } from '@/lib/tipos';
import { NOME_FACE } from '@/lib/tipos';
import { DECIDUOS_INF, DECIDUOS_SUP, PERMANENTES_INF, PERMANENTES_SUP, ehDenteDeciduo } from '@/lib/parser/dentes';
import { ROTULO_STATUS } from '@/lib/odontograma';
import { Botao, Modal, cn } from './ui';

/**
 * Odontograma próprio em SVG (numeração FDI), escrito para a Oclusia (licença MIT).
 * Cada dente tem 5 faces no desenho clássico em cruz. Toque no dente para corrigir.
 */

const COR_FACE = { carie: '#dc2626', restaurado: '#2563eb', selante: '#059669' } as const;
const T = 36; // tamanho do dente

type Regiao = 'cima' | 'baixo' | 'esq' | 'dir' | 'centro';

function faceDaRegiao(dente: number, r: Regiao): Face {
  const q = Math.floor(dente / 10);
  const sup = [1, 2, 5, 6].includes(q);
  const ladoDireitoPaciente = [1, 4, 5, 8].includes(q); // aparece à esquerda do desenho
  const u = dente % 10;
  const anterior = ehDenteDeciduo(dente) ? u <= 3 : u <= 3;
  switch (r) {
    case 'centro':
      return anterior ? 'I' : 'O';
    case 'cima':
      return sup ? 'V' : 'L';
    case 'baixo':
      return sup ? 'P' : 'V';
    case 'esq':
      return ladoDireitoPaciente ? 'D' : 'M';
    case 'dir':
      return ladoDireitoPaciente ? 'M' : 'D';
  }
}

function Dente({ n, e, aoTocar, superior }: { n: number; e?: EstadoDente; aoTocar?: () => void; superior: boolean }) {
  const s = T;
  const i = s * 0.3;
  const regs: [Regiao, string][] = [
    ['cima', `0,0 ${s},0 ${s - i},${i} ${i},${i}`],
    ['baixo', `${i},${s - i} ${s - i},${s - i} ${s},${s} 0,${s}`],
    ['esq', `0,0 ${i},${i} ${i},${s - i} 0,${s}`],
    ['dir', `${s},0 ${s},${s} ${s - i},${s - i} ${s - i},${i}`],
    ['centro', `${i},${i} ${s - i},${i} ${s - i},${s - i} ${i},${s - i}`],
  ];
  const st: StatusDente = e?.status ?? 'higido';
  const ausente = st === 'ausente';
  const descricao = [`Dente ${n}`, ROTULO_STATUS[st], e?.planejado ? 'com tratamento planejado' : '', e?.nota ?? '']
    .concat(Object.entries(e?.faces ?? {}).map(([f, t]) => `${NOME_FACE[f as Face]}: ${t}`))
    .filter(Boolean)
    .join(', ');
  return (
    <g
      role={aoTocar ? 'button' : 'img'}
      tabIndex={aoTocar ? 0 : undefined}
      aria-label={descricao}
      onClick={aoTocar}
      onKeyDown={(ev) => {
        if (aoTocar && (ev.key === 'Enter' || ev.key === ' ')) {
          ev.preventDefault();
          aoTocar();
        }
      }}
      className={cn(aoTocar && 'cursor-pointer focus:outline-none [&:focus>rect.foco]:stroke-petroleo-400')}
    >
      <title>{descricao}</title>
      <text x={s / 2} y={superior ? -6 : s + 15} textAnchor="middle" fontSize="11" fontWeight="600" fill={ehDenteDeciduo(n) ? '#5b7275' : '#13282b'}>
        {n}
      </text>
      {regs.map(([r, pts]) => {
        const tipo = e?.faces[faceDaRegiao(n, r)];
        return <polygon key={r} points={pts} fill={ausente ? '#eef2f2' : tipo ? COR_FACE[tipo] : '#fff'} stroke="#9fb4b6" strokeWidth={1} />;
      })}
      {st === 'carie' && !Object.values(e?.faces ?? {}).includes('carie') && <rect x={2} y={2} width={s - 4} height={s - 4} fill="none" stroke={COR_FACE.carie} strokeWidth={3} />}
      {st === 'restaurado' && !Object.keys(e?.faces ?? {}).length && <rect x={i} y={i} width={s - 2 * i} height={s - 2 * i} fill={COR_FACE.restaurado} />}
      {ausente && <path d={`M4 4 L${s - 4} ${s - 4} M${s - 4} 4 L4 ${s - 4}`} stroke="#475569" strokeWidth={3} strokeLinecap="round" />}
      {st === 'extracao' && <path d={`M4 4 L${s - 4} ${s - 4} M${s - 4} 4 L4 ${s - 4}`} stroke={COR_FACE.carie} strokeWidth={3} strokeLinecap="round" />}
      {st === 'canal' && <line x1={s / 2} y1={-2} x2={s / 2} y2={s + 2} stroke="#7c3aed" strokeWidth={3} />}
      {st === 'coroa' && <circle cx={s / 2} cy={s / 2} r={s / 2 + 2} fill="none" stroke="#b45309" strokeWidth={2.5} />}
      {st === 'implante' && (
        <text x={s / 2} y={s / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f5c63">
          IMP
        </text>
      )}
      {st === 'fratura' && <path d={`M6 6 L${s / 2} ${s / 2 - 4} L${s / 2 - 4} ${s / 2 + 4} L${s - 6} ${s - 6}`} fill="none" stroke="#dc2626" strokeWidth={2.5} />}
      {st === 'mancha' && <circle cx={s / 2} cy={s / 2} r={5} fill="#fff" stroke="#64748b" strokeWidth={1.5} />}
      {e?.planejado && <rect x={-3} y={-3} width={s + 6} height={s + 6} rx={6} fill="none" stroke="#ea580c" strokeWidth={2} strokeDasharray="4 3" />}
      <rect className="foco" x={-5} y={-5} width={s + 10} height={s + 10} rx={8} fill="none" stroke="transparent" strokeWidth={3} />
    </g>
  );
}

function Fileira({ dentes, od, superior, aoTocar, y, capacidade }: { dentes: number[]; od: Od; superior: boolean; aoTocar?: (n: number) => void; y: number; capacidade: number }) {
  const gap = 6;
  const meio = capacidade === 16 ? 8 : 0; // espaço entre os lados direito e esquerdo
  const largura = dentes.length * (T + gap);
  const x0 = (capacidade * (T + gap) - largura) / 2;
  return (
    <g transform={`translate(${x0 + 8}, ${y})`}>
      {dentes.map((n, k) => (
        <g key={n} transform={`translate(${k * (T + gap) + (k >= dentes.length / 2 ? meio : 0)}, 0)`}>
          <Dente n={n} e={od[n]} superior={superior} aoTocar={aoTocar ? () => aoTocar(n) : undefined} />
        </g>
      ))}
    </g>
  );
}

type Linha = { dentes: number[]; sup: boolean };

/** Desenho do odontograma. "capacidade" = quantos dentes cabem numa fileira (16 no computador, 8 no celular). */
function Desenho({ linhas, capacidade, valor, aoTocar, className }: { linhas: Linha[]; capacidade: number; valor: Od; aoTocar?: (n: number) => void; className?: string }) {
  const larg = capacidade * (T + 6) + 24;
  const altLinha = T + 34;
  const alt = linhas.length * altLinha + 20;
  const metadeSup = linhas.filter((l) => l.sup).length;
  return (
    <svg viewBox={`0 0 ${larg} ${alt}`} className={className} role="group" aria-label="Odontograma">
      {capacidade === 16 && <line x1={larg / 2} y1={4} x2={larg / 2} y2={alt - 4} stroke="#dbe6e6" strokeWidth={1.5} />}
      <line x1={8} y1={20 + metadeSup * altLinha - 12} x2={larg - 8} y2={20 + metadeSup * altLinha - 12} stroke="#dbe6e6" strokeWidth={1.5} />
      {linhas.map((l, k) => (
        <Fileira key={k} dentes={l.dentes} od={valor} superior={l.sup} capacidade={capacidade} y={20 + k * altLinha + (l.sup ? 0 : 10)} aoTocar={aoTocar} />
      ))}
    </svg>
  );
}

export function Odontograma({ valor, aoMudar, denticao = 'permanente', className, legenda = true }: { valor: Od; aoMudar?: (od: Od) => void; denticao?: 'permanente' | 'mista' | 'decidua'; className?: string; legenda?: boolean }) {
  const [editando, setEditando] = useState<number | null>(null);
  const linhas: Linha[] = [];
  if (denticao !== 'decidua') linhas.push({ dentes: PERMANENTES_SUP, sup: true });
  if (denticao !== 'permanente') linhas.push({ dentes: DECIDUOS_SUP, sup: true }, { dentes: DECIDUOS_INF, sup: false });
  if (denticao !== 'decidua') linhas.push({ dentes: PERMANENTES_INF, sup: false });
  // No celular, cada arcada quebra em duas fileiras (lado direito e lado esquerdo do paciente): nada rola para o lado.
  const metade = (l: Linha): Linha[] => {
    const m = Math.ceil(l.dentes.length / 2);
    return [
      { dentes: l.dentes.slice(0, m), sup: l.sup },
      { dentes: l.dentes.slice(m), sup: l.sup },
    ];
  };
  const linhasCelular = linhas.flatMap(metade);
  const tocar = aoMudar ? setEditando : undefined;
  return (
    <div className={className}>
      <Desenho linhas={linhas} capacidade={16} valor={valor} aoTocar={tocar} className="mx-auto hidden w-full max-w-3xl md:block" />
      <Desenho linhas={linhasCelular} capacidade={8} valor={valor} aoTocar={tocar} className="mx-auto block w-full max-w-md md:hidden" />
      {legenda && <Legenda />}
      {aoMudar && editando !== null && (
        <EditorDente
          dente={editando}
          estado={valor[editando]}
          aoFechar={() => setEditando(null)}
          aoSalvar={(e) => {
            const novo = { ...valor };
            if (e.status === 'higido' && !Object.keys(e.faces).length && !e.planejado && !e.nota) delete novo[editando];
            else novo[editando] = e;
            aoMudar(novo);
            setEditando(null);
          }}
        />
      )}
    </div>
  );
}

export function Legenda() {
  const itens: [string, React.ReactNode][] = [
    ['Cárie', <span className="inline-block size-3 rounded-sm bg-red-600" />],
    ['Restaurado', <span className="inline-block size-3 rounded-sm bg-blue-600" />],
    ['Selante', <span className="inline-block size-3 rounded-sm bg-emerald-600" />],
    ['Canal', <span className="inline-block h-3 w-0.5 bg-violet-600" />],
    ['Coroa', <span className="inline-block size-3 rounded-full border-2 border-amber-700" />],
    ['Ausente', <span className="font-bold text-slate-600">✕</span>],
    ['Extração indicada', <span className="font-bold text-red-600">✕</span>],
    ['Planejado', <span className="inline-block size-3 rounded border-2 border-dashed border-orange-600" />],
  ];
  return (
    <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-suave">
      {itens.map(([t, ic]) => (
        <li key={t} className="flex items-center gap-1.5">
          {ic}
          {t}
        </li>
      ))}
    </ul>
  );
}

const STATUS_EDITAVEIS: StatusDente[] = ['higido', 'carie', 'restaurado', 'fratura', 'canal', 'coroa', 'implante', 'ausente', 'extracao', 'selante', 'mancha'];

function EditorDente({ dente, estado, aoFechar, aoSalvar }: { dente: number; estado?: EstadoDente; aoFechar: () => void; aoSalvar: (e: EstadoDente) => void }) {
  const [e, setE] = useState<EstadoDente>(() => structuredClone(estado ?? { status: 'higido', faces: {} }));
  const [pincel, setPincel] = useState<'carie' | 'restaurado' | 'selante'>('carie');
  const sup = [1, 2, 5, 6].includes(Math.floor(dente / 10));
  const anterior = dente % 10 <= 3;
  const faces: Face[] = ['M', anterior ? 'I' : 'O', 'D', 'V', sup ? 'P' : 'L'];
  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo={`Dente ${dente}${ehDenteDeciduo(dente) ? ' (de leite)' : ''}`}
      rodape={
        <>
          <Botao variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao onClick={() => aoSalvar(e)}>Salvar dente</Botao>
        </>
      }
    >
      <p className="mb-2 text-sm font-semibold">Situação do dente</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {STATUS_EDITAVEIS.map((s) => (
          <button
            key={s}
            onClick={() => setE({ ...e, status: s, faces: s === 'ausente' ? {} : e.faces })}
            className={cn('min-h-12 rounded-xl border px-3 text-sm font-medium', e.status === s ? 'border-petroleo-600 bg-petroleo-700 text-white' : 'border-linha bg-white hover:bg-petroleo-50')}
            aria-pressed={e.status === s}
          >
            {ROTULO_STATUS[s]}
          </button>
        ))}
      </div>
      <p className="mt-5 mb-2 text-sm font-semibold">Faces (escolha o tipo e toque nas faces)</p>
      <div className="mb-2 flex gap-2">
        {(['carie', 'restaurado', 'selante'] as const).map((p) => (
          <button key={p} onClick={() => setPincel(p)} aria-pressed={pincel === p} className={cn('min-h-10 flex-1 rounded-lg border text-sm font-medium', pincel === p ? 'border-transparent text-white' : 'border-linha bg-white')} style={pincel === p ? { background: COR_FACE[p] } : undefined}>
            {p === 'carie' ? 'Cárie' : p === 'restaurado' ? 'Restauração' : 'Selante'}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-2">
        {faces.map((f) => {
          const atual = e.faces[f];
          return (
            <button
              key={f}
              onClick={() => {
                const nf = { ...e.faces };
                if (atual === pincel) delete nf[f];
                else nf[f] = pincel;
                setE({ ...e, faces: nf });
              }}
              className="flex min-h-14 flex-col items-center justify-center rounded-xl border border-linha text-xs"
              style={atual ? { background: COR_FACE[atual], color: '#fff', borderColor: 'transparent' } : undefined}
              aria-pressed={!!atual}
              aria-label={`${NOME_FACE[f]}${atual ? `: ${atual}` : ''}`}
            >
              <span className="text-base font-bold">{f}</span>
              <span className="truncate">{NOME_FACE[f]}</span>
            </button>
          );
        })}
      </div>
      <label className="mt-5 flex items-center gap-3 text-sm">
        <input type="checkbox" className="size-5 accent-orange-600" checked={!!e.planejado} onChange={(ev) => setE({ ...e, planejado: ev.target.checked })} />
        Tem tratamento planejado neste dente
      </label>
      <label className="mt-4 block text-sm font-semibold" htmlFor="nota-dente">
        Observação
      </label>
      <input id="nota-dente" className="mt-1 min-h-11 w-full rounded-xl border border-linha px-3" value={e.nota ?? ''} onChange={(ev) => setE({ ...e, nota: ev.target.value })} />
    </Modal>
  );
}
