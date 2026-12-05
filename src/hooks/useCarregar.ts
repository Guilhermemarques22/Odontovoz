import { useCallback, useEffect, useState } from 'react';
import { aoMudarDados } from '@/lib/db/repositorio';

/** Carrega dados assíncronos e recarrega quando o banco muda. */
export function useCarregar<T>(fn: () => Promise<T>, deps: unknown[] = []): { dados: T | undefined; carregando: boolean; erro?: string; recarregar: () => void } {
  const [dados, setDados] = useState<T>();
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string>();
  const [versao, setVersao] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const f = useCallback(fn, deps);
  useEffect(() => aoMudarDados(() => setVersao((v) => v + 1)), []);
  useEffect(() => {
    let vivo = true;
    f()
      .then((d) => vivo && (setDados(d), setErro(undefined)))
      .catch((e: unknown) => vivo && setErro(e instanceof Error ? e.message : String(e)))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [f, versao]);
  return { dados, carregando, erro, recarregar: () => setVersao((v) => v + 1) };
}
