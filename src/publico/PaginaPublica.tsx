import { useEffect, useState } from 'react';
import { CalendarCheck, Clock, HelpCircle, ImageIcon, ShieldCheck, Sparkles, X } from 'lucide-react';
import { POR_QUE_AGORA } from '@/lib/porQueAgora';
import { decodificar, totaisPublicos, type DadosPublicos } from '@/lib/orcamento/link';
import { CATALOGO_POR_ID } from '@/lib/catalogo';
import { formatarData, formatarReais } from '@/lib/orcamento/calculo';
import { linkWhatsApp } from '@/lib/whatsapp/whatsapp';
import { localSimples } from '@/lib/parser/dentes';
import { Odontograma } from '@/components/Odontograma';
import { NOME_FACE, type Face, type Odontograma as Od } from '@/lib/tipos';

/**
 * Página pública do orçamento. Não tem servidor nem banco:
 * os dados vêm compactados no próprio link (depois do #) e são validados.
 */
export function PaginaPublica() {
  const [d, setD] = useState<DadosPublicos | null | undefined>(undefined);
  useEffect(() => {
    const ler = () => setD(decodificar(location.hash));
    ler();
    window.addEventListener('hashchange', ler);
    return () => window.removeEventListener('hashchange', ler);
  }, []);
  useEffect(() => {
    if (d) document.title = `Seu orçamento · ${d.c.n}`;
  }, [d]);

  if (d === undefined) return null;
  if (d === null)
    return (
      <div className="mx-auto max-w-md px-5 py-16 text-center">
        <h1 className="titulo-display text-2xl font-semibold text-petroleo-900">Link incompleto</h1>
        <p className="mt-2 text-suave">Este link de orçamento não abriu direito. Peça para a clínica enviar de novo.</p>
      </div>
    );

  const t = totaisPublicos(d);
  const expirado = Date.now() > d.ate;
  const dentes = [...new Set(d.i.map((i) => i.d).filter((x): x is number => !!x))];
  const od: Od = Object.fromEntries(dentes.map((n) => [n, { status: 'higido', faces: {}, planejado: true }]));
  const temDecíduo = dentes.some((n) => n >= 51);
  const temPermanente = dentes.some((n) => n < 51);
  const msg = (texto: string) => linkWhatsApp(d.c.w, texto);
  const iniciais = d.c.n.split(/\s+/).filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  return (
    <div className="min-h-dvh bg-papel pb-36">
      <header className="bg-petroleo-800 px-5 pt-8 pb-16 text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-white/15 text-lg font-bold ring-1 ring-white/25">{iniciais || '+'}</span>
          <div>
            <p className="font-semibold">{d.c.n}</p>
            <p className="text-sm text-petroleo-100">
              {d.c.d}
              {d.c.r ? ` · ${d.c.r}` : ''}
            </p>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-2xl">
          <h1 className="titulo-display text-3xl leading-tight font-semibold">Olá, {d.p}! 👋</h1>
          <p className="mt-2 text-petroleo-100">Este é o seu plano de tratamento, explicado de um jeito simples.</p>
        </div>
      </header>

      <main className="mx-auto -mt-10 flex max-w-2xl flex-col gap-4 px-4">
        {expirado && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
            <p className="font-semibold">Este orçamento venceu em {formatarData(d.ate)}.</p>
            <p className="text-sm">Os valores podem ter mudado. Fale com a clínica para atualizar.</p>
          </div>
        )}

        <section className="rounded-3xl border border-linha bg-white p-5 shadow-sm" aria-labelledby="o-que">
          <h2 id="o-que" className="mb-4 text-lg font-semibold">O que vamos fazer</h2>
          <ol className="flex flex-col gap-4">
            {d.i.map((it, k) => {
              const cat = CATALOGO_POR_ID[it.k];
              const nome = it.n ?? cat?.nomeSimples ?? it.k;
              const exp = it.e ?? cat?.explicacao;
              const faces = (it.f ?? '').split('').filter(Boolean) as Face[];
              return (
                <li key={k} className="flex gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-petroleo-100 text-sm font-bold text-petroleo-800">{k + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="font-semibold">
                        {nome}
                        {it.d ? ` no dente ${it.d}` : ''}
                        {it.q > 1 ? ` (${it.q}x)` : ''}
                      </p>
                      <p className="text-sm font-semibold text-petroleo-800 tabular-nums">{formatarReais(it.v * it.q)}</p>
                    </div>
                    {it.d && (
                      <p className="text-sm text-suave">
                        Dente {localSimples(it.d)}
                        {faces.length ? ` · parte ${faces.map((f) => NOME_FACE[f]).join(', ')}` : ''}
                      </p>
                    )}
                    {exp && <p className="mt-1 leading-relaxed">{exp}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {dentes.length > 0 && (
          <section className="rounded-3xl border border-linha bg-white p-5 shadow-sm" aria-labelledby="onde">
            <h2 id="onde" className="mb-1 text-lg font-semibold">Onde fica cada dente</h2>
            <p className="mb-3 text-sm text-suave">Os dentes que vamos tratar estão marcados com um contorno laranja. O desenho mostra a sua boca como o dentista vê, de frente para você (o seu lado direito aparece à esquerda).</p>
            <Odontograma legenda={false} valor={od} denticao={temDecíduo && temPermanente ? 'mista' : temDecíduo ? 'decidua' : 'permanente'} />
          </section>
        )}

        <section className="rounded-3xl border border-linha bg-white p-5 shadow-sm" aria-labelledby="valores">
          <h2 id="valores" className="mb-3 text-lg font-semibold">Valores</h2>
          {t.desconto > 0 && (
            <p className="text-sm text-suave">
              De <s>{formatarReais(t.subtotal)}</s> por
            </p>
          )}
          <p className="text-3xl font-bold text-petroleo-900">{formatarReais(t.total)}</p>
          {(() => {
            const opcoes = [d.pg.a && d.pg.ad > 0, d.pg.c && t.parcelas > 1].filter(Boolean).length;
            return opcoes === 2 ? <p className="mt-4 text-sm font-semibold">Compare as formas de pagar:</p> : null;
          })()}
          <div className="mt-2 grid grid-cols-2 gap-3">
            {d.pg.a && d.pg.ad > 0 && (
              <div className="rounded-2xl bg-petroleo-50 p-4">
                <p className="text-sm text-suave">À vista{d.pg.x ? ' ou Pix' : ''}</p>
                <p className="text-xl font-bold">{formatarReais(t.avista)}</p>
                <p className="text-sm text-petroleo-700">economia de {formatarReais(t.total - t.avista)}</p>
              </div>
            )}
            {d.pg.c && t.parcelas > 1 && (
              <div className="rounded-2xl bg-petroleo-50 p-4">
                <p className="text-sm text-suave">No cartão</p>
                <p className="text-xl font-bold">
                  {t.parcelas}x de {formatarReais(t.parcela)}
                </p>
              </div>
            )}
          </div>
          <p className="mt-3 text-sm text-suave">
            Formas de pagamento: {[d.pg.x && 'Pix', d.pg.a && 'à vista', d.pg.c && 'cartão', d.pg.b && 'boleto'].filter(Boolean).join(', ') || 'a combinar'}.
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-suave">
            <Clock className="size-4" /> Válido até {formatarData(d.ate)}.
          </p>
        </section>

        {d.pq && (() => {
          const frases = [...new Set(d.i.map((i) => CATALOGO_POR_ID[i.k]?.categoria).filter((c): c is string => !!c && !!POR_QUE_AGORA[c]))].slice(0, 4);
          return frases.length ? (
            <section className="rounded-3xl border border-linha bg-white p-5 shadow-sm" aria-labelledby="pq">
              <h2 id="pq" className="mb-3 flex items-center gap-2 text-lg font-semibold">
                <Sparkles className="size-5 text-petroleo-600" /> Por que fazer agora
              </h2>
              <ul className="flex flex-col gap-2.5">
                {frases.map((c) => (
                  <li key={c} className="leading-relaxed">
                    {POR_QUE_AGORA[c]}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-suave">Informação geral. O dentista explica o que vale para o seu caso, e a decisão é sempre sua, no seu tempo.</p>
            </section>
          ) : null;
        })()}

        {d.ft && (
          <p className="flex items-start gap-2 rounded-2xl border border-linha bg-white p-4 text-sm leading-relaxed">
            <ImageIcon className="size-5 shrink-0 text-petroleo-600" /> A simulação do seu sorriso foi enviada à parte, pelo WhatsApp. Ela é só uma ilustração e não representa garantia de resultado.
          </p>
        )}

        {d.fq && d.fq.length > 0 && (
          <section className="rounded-3xl border border-linha bg-white p-5 shadow-sm" aria-labelledby="faq">
            <h2 id="faq" className="mb-2 text-lg font-semibold">Perguntas frequentes</h2>
            <div className="divide-y divide-linha">
              {d.fq.map((f, k) => (
                <details key={k} className="group py-1">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-medium">
                    {f.p}
                    <span className="text-petroleo-600 transition group-open:rotate-45" aria-hidden>
                      +
                    </span>
                  </summary>
                  <p className="pb-3 leading-relaxed text-suave">{f.r}</p>
                </details>
              ))}
            </div>
          </section>
        )}

        <p className="flex items-start gap-2 px-2 text-xs leading-relaxed text-suave">
          <ShieldCheck className="size-4 shrink-0" /> Este orçamento foi preparado por {d.c.n} e está sujeito a reavaliação na consulta. Esta página não guarda nenhum dado seu.
        </p>
        <p className="px-2 text-xs leading-relaxed text-suave">
          Os botões abaixo abrem conversa com o WhatsApp <strong className="whitespace-nowrap">{formatarFone(d.c.w)}</strong>. Confira se é o mesmo número que te enviou este link. A clínica nunca pede pagamento por esta página.
        </p>
        <a href={msg(`Olá! Sou ${d.p}. Recebi o orçamento e, por enquanto, não tenho interesse. Obrigado(a)!`)} className="flex min-h-12 items-center justify-center gap-2 text-sm text-suave underline">
          <X className="size-4" /> Não tenho interesse agora
        </a>
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-linha bg-white/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-2 gap-3">
          <a href={msg(`Olá! Sou ${d.p}. Tenho uma dúvida sobre o meu orçamento:`)} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-petroleo-200 bg-white font-semibold text-petroleo-800">
            <HelpCircle className="size-5" /> Tenho uma dúvida
          </a>
          <a href={msg(`Olá! Sou ${d.p}. Vi o orçamento e quero agendar o tratamento. 😊`)} className="flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#0F5C63] font-semibold text-white shadow hover:bg-[#0B474D] [&>svg]:text-[#25D366]">
            <CalendarCheck className="size-5" /> Quero agendar
          </a>
        </div>
      </div>
    </div>
  );
}

/** 5511999990000 → +55 (11) 99999-0000 */
function formatarFone(w: string): string {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(w);
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : `+${w}`;
}
