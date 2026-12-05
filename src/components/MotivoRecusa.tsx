import { useState } from 'react';
import { Botao, Entrada, Modal, cn } from './ui';
import { ROTULO_MOTIVO } from '@/lib/rotulos';
import type { MotivoRecusa as M } from '@/lib/tipos';

export function ModalMotivoRecusa({ aberto, aoFechar, aoConfirmar }: { aberto: boolean; aoFechar: () => void; aoConfirmar: (m: M, texto?: string) => void }) {
  const [m, setM] = useState<M | null>(null);
  const [texto, setTexto] = useState('');
  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Por que o paciente recusou?"
      rodape={
        <>
          <Botao variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="perigo" disabled={!m} onClick={() => m && aoConfirmar(m, texto || undefined)}>
            Marcar como recusado
          </Botao>
        </>
      }
    >
      <p className="mb-3 text-sm text-suave">O motivo vira relatório para você entender o que mais trava os fechamentos.</p>
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(ROTULO_MOTIVO) as M[]).map((k) => (
          <button key={k} onClick={() => setM(k)} aria-pressed={m === k} className={cn('min-h-12 rounded-xl border px-3 text-sm font-medium', m === k ? 'border-red-300 bg-red-50 text-red-900' : 'border-linha bg-white')}>
            {ROTULO_MOTIVO[k]}
          </button>
        ))}
      </div>
      <Entrada className="mt-3" placeholder="Detalhe (opcional)" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Detalhe do motivo" />
    </Modal>
  );
}
