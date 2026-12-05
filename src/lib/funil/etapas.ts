import type { Etapa, MotivoRecusa, Orcamento } from '../tipos';

export const ETAPAS: Etapa[] = ['rascunho', 'enviado', 'conversa', 'aceito', 'tratamento', 'recusado', 'expirado'];

/** Muda a etapa do orçamento, registrando a data no histórico. */
export function mudarEtapa(o: Orcamento, etapa: Etapa, motivo?: { motivo: MotivoRecusa; texto?: string }, agora = Date.now()): Orcamento {
  if (etapa === 'recusado' && !motivo) throw new Error('Informe o motivo da recusa.');
  const n: Orcamento = { ...o, etapa, atualizadoEm: agora, historico: [...o.historico, { etapa, em: agora }] };
  // reenviar um orçamento vencido ou recusado renova a validade (e a cadência recomeça desta data)
  if (etapa === 'enviado' && (!o.enviadoEm || o.etapa === 'expirado' || o.etapa === 'recusado')) n.enviadoEm = agora;
  if ((etapa === 'aceito' || etapa === 'tratamento') && !o.aceitoEm) n.aceitoEm = agora;
  if (etapa === 'recusado') {
    n.motivoRecusa = motivo!.motivo;
    n.motivoRecusaTexto = motivo!.texto;
  }
  if (etapa !== 'recusado' && etapa !== 'expirado') {
    n.motivoRecusa = undefined;
    n.motivoRecusaTexto = undefined;
  }
  return n;
}
