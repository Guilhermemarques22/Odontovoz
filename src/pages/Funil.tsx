import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { GripVertical, List } from 'lucide-react';
import { Cabecalho, Etiqueta, cn } from '@/components/ui';
import { ModalMotivoRecusa } from '@/components/MotivoRecusa';
import { useCarregar } from '@/hooks/useCarregar';
import { orcamentos, pacientes } from '@/lib/db/repositorio';
import { ETAPAS, mudarEtapa } from '@/lib/funil/etapas';
import { procedimentoPrincipal } from '@/lib/funil/acoes';
import { calcularTotais, formatarReais } from '@/lib/orcamento/calculo';
import { COR_ETAPA, ROTULO_ETAPA, diasDesde } from '@/lib/rotulos';
import type { Etapa, Orcamento, Paciente } from '@/lib/tipos';

export function Funil() {
  const { dados } = useCarregar(async () => ({ os: await orcamentos.todos(), ps: await pacientes.todos() }));
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [recusar, setRecusar] = useState<Orcamento | null>(null);
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );
  const ps = new Map((dados?.ps ?? []).map((p) => [p.id, p]));
  const os = dados?.os ?? [];

  function mover(o: Orcamento, etapa: Etapa) {
    if (o.etapa === etapa) return;
    if (etapa === 'recusado') return setRecusar(o);
    void orcamentos.salvar(mudarEtapa(o, etapa));
  }

  function soltar(e: DragEndEvent) {
    setArrastando(null);
    const o = os.find((x) => x.id === e.active.id);
    if (o && e.over) mover(o, e.over.id as Etapa);
  }

  const emArraste = os.find((o) => o.id === arrastando);

  return (
    <div className="flex flex-col gap-4">
      <Cabecalho
        titulo="Funil"
        subtitulo="Arraste o cartão para a etapa certa, ou use “Mover para”."
        acao={
          <Link to="/orcamentos" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-petroleo-200 bg-white px-3 text-sm font-semibold text-petroleo-800 hover:bg-petroleo-50">
            <List className="size-4" /> Lista
          </Link>
        }
      />
      <DndContext
        sensors={sensores}
        onDragStart={(e) => setArrastando(String(e.active.id))}
        onDragCancel={() => setArrastando(null)}
        onDragEnd={soltar}
        accessibility={{
          announcements: {
            onDragStart: () => 'Cartão pego. Use as setas e solte com espaço.',
            onDragOver: ({ over }) => (over ? `Sobre a etapa ${ROTULO_ETAPA[over.id as Etapa]}.` : 'Fora das etapas.'),
            onDragEnd: ({ over }) => (over ? `Movido para ${ROTULO_ETAPA[over.id as Etapa]}.` : 'Nada foi movido.'),
            onDragCancel: () => 'Cancelado. Nada foi movido.',
          },
          screenReaderInstructions: { draggable: 'Para mover, aperte espaço, use as setas e aperte espaço de novo para soltar.' },
        }}
      >
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8">
          {ETAPAS.map((etapa) => {
            const doEstagio = os.filter((o) => o.etapa === etapa).sort((a, b) => b.atualizadoEm - a.atualizadoEm);
            return <Coluna key={etapa} etapa={etapa} orcs={doEstagio} ps={ps} aoMover={mover} />;
          })}
        </div>
        <DragOverlay>{emArraste ? <CartaoOrc o={emArraste} p={ps.get(emArraste.pacienteId)} sobreposto /> : null}</DragOverlay>
      </DndContext>

      <ModalMotivoRecusa
        aberto={!!recusar}
        aoFechar={() => setRecusar(null)}
        aoConfirmar={(m, texto, naoContatar) => {
          if (!recusar) return;
          void orcamentos.salvar(mudarEtapa(recusar, 'recusado', { motivo: m, texto }));
          const p = ps.get(recusar.pacienteId);
          if (naoContatar && p) void pacientes.salvar({ ...p, naoContatar: true });
          setRecusar(null);
        }}
      />
    </div>
  );
}

function Coluna({ etapa, orcs, ps, aoMover }: { etapa: Etapa; orcs: Orcamento[]; ps: Map<string, Paciente>; aoMover: (o: Orcamento, e: Etapa) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: etapa });
  const total = orcs.reduce((s, o) => s + calcularTotais(o).total, 0);
  return (
    <section
      ref={setNodeRef}
      aria-label={`${ROTULO_ETAPA[etapa]}: ${orcs.length} orçamento(s)`}
      className={cn('flex w-[17rem] shrink-0 snap-start flex-col rounded-2xl border bg-white/70 p-2.5', isOver ? 'border-petroleo-400 bg-petroleo-50' : 'border-linha')}
    >
      <header className="mb-2 flex items-center justify-between px-1">
        <Etiqueta cor={COR_ETAPA[etapa]}>{ROTULO_ETAPA[etapa]}</Etiqueta>
        <span className="text-xs text-suave">
          {orcs.length} · {formatarReais(total)}
        </span>
      </header>
      <ul className="flex min-h-24 flex-col gap-2">
        {orcs.map((o) => (
          <li key={o.id}>
            <Arrastavel o={o} p={ps.get(o.pacienteId)} aoMover={aoMover} />
          </li>
        ))}
        {orcs.length === 0 && <li className="grid min-h-20 place-items-center rounded-xl border border-dashed border-linha text-xs text-suave">vazio</li>}
      </ul>
    </section>
  );
}

function Arrastavel({ o, p, aoMover }: { o: Orcamento; p?: Paciente; aoMover: (o: Orcamento, e: Etapa) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: o.id });
  return (
    <div ref={setNodeRef} className={cn(isDragging && 'opacity-40')}>
      <CartaoOrc o={o} p={p} alca={<button {...listeners} {...attributes} aria-label={`Arrastar orçamento de ${p?.nome ?? 'paciente'}`} className="grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-suave hover:bg-petroleo-50 active:cursor-grabbing"><GripVertical className="size-5" /></button>} aoMover={aoMover} />
    </div>
  );
}

function CartaoOrc({ o, p, alca, aoMover, sobreposto }: { o: Orcamento; p?: Paciente; alca?: React.ReactNode; aoMover?: (o: Orcamento, e: Etapa) => void; sobreposto?: boolean }) {
  const dias = diasDesde(o.historico[o.historico.length - 1]?.em ?? o.atualizadoEm);
  return (
    <div className={cn('rounded-xl border border-linha bg-white p-2.5 shadow-sm', sobreposto && 'rotate-1 shadow-lg')}>
      <div className="flex items-start gap-1">
        {alca}
        <div className="min-w-0 flex-1">
          <Link to={`/orcamento/${o.id}`} className="block truncate font-semibold text-petroleo-900 hover:underline">
            {p?.nome ?? 'Paciente'}
          </Link>
          <p className="truncate text-xs text-suave">{procedimentoPrincipal(o)}</p>
          <p className="mt-1 text-sm font-semibold">{formatarReais(calcularTotais(o).total)}</p>
          <p className="text-xs text-suave">
            {dias === 0 ? 'hoje nesta etapa' : `${dias} dia(s) nesta etapa`}
            {p?.naoContatar ? ' · não contatar' : ''}
          </p>
        </div>
      </div>
      {aoMover && (
        <label className="mt-2 flex items-center gap-2 text-xs text-suave">
          Mover para
          <select
            className="min-h-11 flex-1 rounded-lg border border-linha bg-white px-2 text-sm text-tinta"
            value={o.etapa}
            onChange={(e) => aoMover(o, e.target.value as Etapa)}
            aria-label={`Mover orçamento de ${p?.nome ?? 'paciente'} para outra etapa`}
          >
            {ETAPAS.map((e) => (
              <option key={e} value={e}>
                {ROTULO_ETAPA[e]}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
