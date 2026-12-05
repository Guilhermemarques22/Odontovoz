/**
 * Avisos do app (PWA). Sem servidor não existe "push" de verdade:
 * o aviso aparece quando o app é aberto (ou volta para a tela) e há pacientes para acompanhar.
 * O texto do aviso NUNCA leva nome de paciente (aparece na tela bloqueada do celular).
 */
import { db } from './db/banco';
import { inicioDoDia } from './funil/cadencia';

export type EstadoNotificacao = 'indisponivel' | 'padrao' | 'permitido' | 'negado';

export function estadoNotificacao(): EstadoNotificacao {
  if (typeof Notification === 'undefined') return 'indisponivel';
  return Notification.permission === 'granted' ? 'permitido' : Notification.permission === 'denied' ? 'negado' : 'padrao';
}

export async function pedirNotificacoes(): Promise<EstadoNotificacao> {
  if (typeof Notification === 'undefined') return 'indisponivel';
  await Notification.requestPermission();
  return estadoNotificacao();
}

/** Mostra (uma vez por dia) quantos pacientes há para acompanhar e atualiza o número no ícone do app. */
export async function avisarPendencias(quantidade: number, agora = Date.now()) {
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (quantidade > 0) await nav.setAppBadge?.(quantidade);
    else await nav.clearAppBadge?.();
  } catch {
    /* navegador sem suporte ao número no ícone */
  }
  if (quantidade === 0 || estadoNotificacao() !== 'permitido') return;
  const ultimo = (await db.meta.get('ultimoAviso'))?.valor as number | undefined;
  if (ultimo && inicioDoDia(ultimo) === inicioDoDia(agora)) return;
  await db.meta.put({ chave: 'ultimoAviso', valor: agora });
  const titulo = 'OdontoVoz';
  const opcoes: NotificationOptions = {
    body: quantidade === 1 ? '1 paciente para acompanhar hoje.' : `${quantidade} pacientes para acompanhar hoje.`,
    tag: 'odontovoz-hoje',
    icon: `${import.meta.env.BASE_URL}icon-192.png`,
  };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(titulo, opcoes);
    else new Notification(titulo, opcoes);
  } catch {
    /* sem suporte */
  }
}
