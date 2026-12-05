/* Componentes base no estilo shadcn/ui (copiados e adaptados, sem dependência extra). */
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';

export function cn(...c: ClassValue[]) {
  return twMerge(clsx(c));
}

type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo' | 'sucesso' | 'whats';
type Tamanho = 'sm' | 'md' | 'lg' | 'xl';

/** Botão principal: #0F5C63, hover #0B474D, cantos redondos (999px). */
export const CLASSE_PRIMARIA = 'bg-[#0F5C63] text-white hover:bg-[#0B474D] active:bg-petroleo-900 shadow-sm !rounded-full';
/** Verde do WhatsApp só no ícone. */
export const ICONE_WHATS = '[&>svg]:text-[#25D366]';

const VARIANTES: Record<Variante, string> = {
  primario: CLASSE_PRIMARIA,
  secundario: 'bg-white text-petroleo-800 border border-petroleo-200 hover:bg-petroleo-50',
  fantasma: 'text-petroleo-800 hover:bg-petroleo-50',
  perigo: 'bg-white text-red-700 border border-red-200 hover:bg-red-50',
  sucesso: CLASSE_PRIMARIA,
  whats: `${CLASSE_PRIMARIA} ${ICONE_WHATS}`,
};
const TAMANHOS: Record<Tamanho, string> = {
  sm: 'min-h-11 px-3 text-sm rounded-lg gap-1.5',
  md: 'min-h-12 px-4 text-base rounded-xl gap-2',
  lg: 'min-h-14 px-5 text-lg rounded-2xl gap-2.5',
  xl: 'min-h-20 px-6 text-xl rounded-3xl gap-3',
};

export const Botao = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tamanho?: Tamanho }>(
  function Botao({ variante = 'primario', tamanho = 'md', className, type = 'button', ...p }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none select-none',
          VARIANTES[variante],
          TAMANHOS[tamanho],
          className,
        )}
        {...p}
      />
    );
  },
);

export function Cartao({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('bg-white rounded-2xl border border-linha shadow-[0_1px_2px_rgba(15,92,99,0.06)]', className)} {...p}>
      {children}
    </div>
  );
}

export function Campo({ rotulo, dica, erro, children, id }: { rotulo: string; dica?: string; erro?: string; children: ReactNode; id?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-tinta">
        {rotulo}
      </label>
      {children}
      {dica && !erro && <p className="text-xs text-suave">{dica}</p>}
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </div>
  );
}

const baseInput =
  'w-full min-h-12 rounded-xl border border-linha bg-white px-3.5 text-base text-tinta placeholder:text-suave focus:border-petroleo-500 focus:outline-none focus:ring-2 focus:ring-petroleo-200';

export const Entrada = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Entrada({ className, ...p }, ref) {
  return <input ref={ref} className={cn(baseInput, className)} {...p} />;
});

export const AreaTexto = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function AreaTexto({ className, ...p }, ref) {
  return <textarea ref={ref} className={cn(baseInput, 'py-3 min-h-24 leading-relaxed', className)} {...p} />;
});

export function Selecao({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(baseInput, 'pr-8', className)} {...p} />;
}

export function CampoTexto({ rotulo, dica, erro, ...p }: InputHTMLAttributes<HTMLInputElement> & { rotulo: string; dica?: string; erro?: string }) {
  const id = useId();
  return (
    <Campo rotulo={rotulo} dica={dica} erro={erro} id={id}>
      <Entrada id={id} aria-invalid={!!erro} {...p} />
    </Campo>
  );
}

export function Etiqueta({ cor = 'petroleo', children, className }: { cor?: 'petroleo' | 'ambar' | 'verde' | 'vermelho' | 'cinza' | 'azul'; children: ReactNode; className?: string }) {
  const cores = {
    petroleo: 'bg-petroleo-50 text-petroleo-800 border-petroleo-100',
    ambar: 'bg-incerto text-amber-900 border-incerto-borda/40',
    verde: 'bg-emerald-50 text-emerald-800 border-emerald-100',
    vermelho: 'bg-red-50 text-red-800 border-red-100',
    cinza: 'bg-slate-50 text-slate-700 border-slate-200',
    azul: 'bg-sky-50 text-sky-800 border-sky-100',
  };
  return <span className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold', cores[cor], className)}>{children}</span>;
}

export function Aviso({ tipo = 'info', titulo, children, className }: { tipo?: 'info' | 'alerta' | 'incerto'; titulo?: string; children: ReactNode; className?: string }) {
  const est = {
    info: 'bg-petroleo-50 border-petroleo-100 text-petroleo-900',
    alerta: 'bg-red-50 border-red-200 text-red-900',
    incerto: 'bg-incerto border-incerto-borda/50 text-amber-950',
  }[tipo];
  const Icone = tipo === 'info' ? Info : AlertTriangle;
  return (
    <div role={tipo === 'alerta' ? 'alert' : 'note'} className={cn('flex gap-3 rounded-xl border p-3.5 text-sm leading-relaxed', est, className)}>
      <Icone className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>
        {titulo && <p className="font-semibold">{titulo}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function Cabecalho({ titulo, subtitulo, acao, voltar }: { titulo: string; subtitulo?: ReactNode; acao?: ReactNode; voltar?: ReactNode }) {
  return (
    <header className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        {voltar}
        <h1 className="titulo-display text-[1.75rem] leading-tight font-semibold text-petroleo-900">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-suave">{subtitulo}</p>}
      </div>
      {acao}
    </header>
  );
}

export function Modal({ aberto, aoFechar, titulo, children, rodape }: { aberto: boolean; aoFechar: () => void; titulo: string; children: ReactNode; rodape?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);
  return (
    <dialog
      ref={ref}
      onClose={aoFechar}
      aria-labelledby={idTitulo}
      className="m-auto w-[min(34rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-2rem)] rounded-3xl border border-linha bg-white p-0 text-tinta shadow-2xl"
    >
      {aberto && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <div className="flex items-center justify-between border-b border-linha px-5 py-4">
            <h2 id={idTitulo} className="text-lg font-semibold">{titulo}</h2>
            <button onClick={aoFechar} className="grid size-11 place-items-center rounded-full hover:bg-petroleo-50" aria-label="Fechar">
              <X className="size-5" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {rodape && <div className="flex flex-wrap justify-end gap-2 border-t border-linha px-5 py-3">{rodape}</div>}
        </div>
      )}
    </dialog>
  );
}

export function Vazio({ titulo, children, icone }: { titulo: string; children?: ReactNode; icone?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-petroleo-200 bg-white/60 px-6 py-10 text-center">
      {icone}
      <p className="font-semibold text-petroleo-900">{titulo}</p>
      {children && <div className="text-sm text-suave">{children}</div>}
    </div>
  );
}

export function Caixa({ marcado, aoMudar, children, id, obrigatorio, desativado }: { marcado: boolean; aoMudar: (v: boolean) => void; children: ReactNode; id?: string; obrigatorio?: boolean; desativado?: boolean }) {
  const auto = useId();
  const i = id ?? auto;
  return (
    <label htmlFor={i} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3.5', desativado && 'cursor-default opacity-80', marcado ? 'border-petroleo-400 bg-petroleo-50' : 'border-linha bg-white')}>
      <input id={i} type="checkbox" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} required={obrigatorio} disabled={desativado} className="mt-0.5 size-6 shrink-0 accent-petroleo-700" />
      <span className="text-[0.95rem] leading-snug">{children}</span>
    </label>
  );
}
