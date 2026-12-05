import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BarChart3, CalendarCheck, Columns3, HeartHandshake, Home, Lock, Mic, Settings, Users } from 'lucide-react';
import { bloquear } from '@/lib/db/sessao';
import { cn } from '@/components/ui';
import { AvisoAtualizacao } from '@/components/AvisoAtualizacao';

// os 4 primeiros aparecem na barra de baixo do celular; o resto fica em "Mais" (menu do topo)
const ITENS = [
  { para: '/', rotulo: 'Início', Icone: Home, fim: true },
  { para: '/hoje', rotulo: 'Hoje', Icone: CalendarCheck },
  { para: '/funil', rotulo: 'Funil', Icone: Columns3 },
  { para: '/pacientes', rotulo: 'Pacientes', Icone: Users },
  { para: '/painel', rotulo: 'Resultados', Icone: BarChart3 },
  { para: '/reativacao', rotulo: 'Reativação', Icone: HeartHandshake },
  { para: '/ajustes', rotulo: 'Ajustes', Icone: Settings },
];

export function Layout() {
  const nav = useNavigate();
  return (
    <div className="min-h-dvh md:flex">
      {/* barra lateral (tablet/computador) */}
      <aside className="nao-imprimir sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-linha bg-white px-3 py-5 md:flex">
        <Marca />
        <button onClick={() => nav('/consulta/nova')} className="mt-6 mb-4 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-petroleo-700 text-lg font-semibold text-white shadow-sm hover:bg-petroleo-800">
          <Mic className="size-5" /> Nova consulta
        </button>
        <nav className="flex flex-col gap-1" aria-label="Menu principal">
          {ITENS.map(({ para, rotulo, Icone, fim }) => (
            <NavLink key={para} to={para} end={fim} className={({ isActive }) => cn('flex min-h-12 items-center gap-3 rounded-xl px-3 font-medium', isActive ? 'bg-petroleo-50 text-petroleo-800' : 'text-suave hover:bg-petroleo-50/60')}>
              <Icone className="size-5" /> {rotulo}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto">
          <p className="mb-3 rounded-xl bg-petroleo-50 p-3 text-xs leading-relaxed text-petroleo-900">🔒 Seus dados ficam só neste aparelho, criptografados.</p>
          <button onClick={bloquear} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-sm text-suave hover:bg-petroleo-50">
            <Lock className="size-4" /> Bloquear agora
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="nao-imprimir sticky top-0 z-20 flex items-center justify-between border-b border-linha bg-papel/90 px-4 py-2.5 backdrop-blur md:hidden">
          <Marca />
          <div className="flex items-center">
            {ITENS.slice(4).map(({ para, rotulo, Icone }) => (
              <NavLink key={para} to={para} aria-label={rotulo} title={rotulo} className={({ isActive }) => cn('grid size-11 place-items-center rounded-full hover:bg-petroleo-50', isActive ? 'text-petroleo-700' : 'text-suave')}>
                <Icone className="size-5" />
              </NavLink>
            ))}
            <button onClick={bloquear} className="grid size-11 place-items-center rounded-full text-suave hover:bg-petroleo-50" aria-label="Bloquear o app">
              <Lock className="size-5" />
            </button>
          </div>
        </header>
        <AvisoAtualizacao />
        <main className="pb-seguro mx-auto max-w-5xl px-4 pt-5 md:px-8 md:pt-8 md:pb-12">
          <Outlet />
        </main>
      </div>

      {/* barra inferior (celular) */}
      <nav className="nao-imprimir fixed inset-x-0 bottom-0 z-30 border-t border-linha bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Menu principal">
        <div className="relative grid grid-cols-5">
          {ITENS.slice(0, 2).map((i) => (
            <ItemBarra key={i.para} {...i} />
          ))}
          <div className="flex justify-center">
            <button onClick={() => nav('/consulta/nova')} className="-mt-6 grid size-16 place-items-center rounded-full bg-petroleo-700 text-white shadow-lg ring-4 ring-papel" aria-label="Nova consulta">
              <Mic className="size-7" />
            </button>
          </div>
          {ITENS.slice(2, 4).map((i) => (
            <ItemBarra key={i.para} {...i} />
          ))}
        </div>
      </nav>
    </div>
  );
}

function ItemBarra({ para, rotulo, Icone, fim }: (typeof ITENS)[number]) {
  return (
    <NavLink to={para} end={fim} className={({ isActive }) => cn('flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium', isActive ? 'text-petroleo-700' : 'text-suave')}>
      <Icone className="size-6" />
      {rotulo}
    </NavLink>
  );
}

export function Marca() {
  return (
    <div className="flex items-center gap-2">
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-8" />
      <span className="titulo-display text-xl font-semibold tracking-[-0.03em] text-petroleo-900">oclusia</span>
    </div>
  );
}
