import { useRegisterSW } from 'virtual:pwa-register/react';
import { Botao } from './ui';

/** Avisa quando há uma versão nova do app (o app funciona offline e se atualiza sozinho com um toque). */
export function AvisoAtualizacao() {
  const {
    needRefresh: [precisa, setPrecisa],
    updateServiceWorker,
  } = useRegisterSW();
  if (!precisa) return null;
  return (
    <div className="nao-imprimir mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl border border-petroleo-200 bg-petroleo-50 p-3 text-sm md:mx-8">
      <span>Há uma versão nova do OdontoVoz.</span>
      <div className="flex gap-2">
        <Botao tamanho="sm" variante="fantasma" onClick={() => setPrecisa(false)}>
          Depois
        </Botao>
        <Botao tamanho="sm" onClick={() => void updateServiceWorker(true)}>
          Atualizar
        </Botao>
      </div>
    </div>
  );
}
