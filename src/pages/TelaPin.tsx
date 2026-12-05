import { useEffect, useState } from 'react';
import { Delete } from 'lucide-react';
import { Marca } from '@/app/Layout';
import { Aviso, Botao, Entrada, Modal } from '@/components/ui';
import { desbloquear, segundosParaNovaTentativa } from '@/lib/db/sessao';
import { apagarTudo } from '@/lib/backup';

export function TelaPin() {
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState('');
  const [verificando, setVerificando] = useState(false);
  const [espera, setEspera] = useState(0);
  const [modoSenha, setModoSenha] = useState(false);
  const [esqueci, setEsqueci] = useState(false);

  useEffect(() => {
    void segundosParaNovaTentativa().then(setEspera);
  }, []);
  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  async function tentar(valor: string) {
    setVerificando(true);
    const ok = await desbloquear(valor);
    setVerificando(false);
    if (!ok) {
      setPin('');
      const s = await segundosParaNovaTentativa();
      setEspera(s);
      setErro(s > 0 ? 'Muitas tentativas. Aguarde um pouco.' : 'PIN incorreto.');
    }
  }

  function tecla(d: string) {
    if (verificando || espera > 0) return;
    const novo = (pin + d).slice(0, 6);
    setPin(novo);
    setErro('');
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col items-center px-4 py-10">
      <Marca />
      <h1 className="mt-10 text-xl font-semibold">Digite seu PIN</h1>
      <p className="mt-1 h-6 text-sm text-red-700" role="alert">
        {espera > 0 ? `Tente de novo em ${espera}s` : erro}
      </p>
      {modoSenha ? (
        <form
          className="mt-4 flex w-full flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void tentar(pin);
          }}
        >
          <Entrada type="password" autoFocus value={pin} onChange={(e) => setPin(e.target.value)} aria-label="Senha" />
          <Botao type="submit" tamanho="lg" disabled={verificando || espera > 0}>
            Entrar
          </Botao>
        </form>
      ) : (
        <>
          <div className="my-6 flex gap-3" role="status" aria-live="polite" aria-label={`${pin.length} dígitos digitados`}>
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className={`size-4 rounded-full border-2 ${i < pin.length ? 'border-petroleo-700 bg-petroleo-700' : 'border-petroleo-200'}`} />
            ))}
          </div>
          <div className="grid w-full grid-cols-3 gap-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button key={d} onClick={() => tecla(d)} className="min-h-18 rounded-2xl border border-linha bg-white text-2xl font-semibold active:bg-petroleo-50">
                {d}
              </button>
            ))}
            <button onClick={() => setPin(pin.slice(0, -1))} className="grid min-h-18 place-items-center rounded-2xl text-suave" aria-label="Apagar">
              <Delete className="size-7" />
            </button>
            <button onClick={() => tecla('0')} className="min-h-18 rounded-2xl border border-linha bg-white text-2xl font-semibold active:bg-petroleo-50">
              0
            </button>
            <button onClick={() => void tentar(pin)} disabled={pin.length < 4 || verificando || espera > 0} className="min-h-18 rounded-full bg-[#0F5C63] hover:bg-[#0B474D] text-lg font-semibold text-white disabled:opacity-40">
              {verificando ? '…' : 'Entrar'}
            </button>
          </div>
        </>
      )}
      <button className="mt-6 text-sm text-petroleo-700 underline" onClick={() => (setModoSenha(!modoSenha), setPin(''))}>
        {modoSenha ? 'Usar teclado numérico' : 'Uso uma senha com letras'}
      </button>
      <button className="mt-3 text-sm text-suave underline" onClick={() => setEsqueci(true)}>
        Esqueci o PIN
      </button>
      <Modal aberto={esqueci} aoFechar={() => setEsqueci(false)} titulo="Esqueci o PIN">
        <p className="leading-relaxed">Por segurança, ninguém consegue abrir os dados sem o PIN, nem a gente. O que dá para fazer:</p>
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          <li>Apagar os dados deste aparelho e começar de novo;</li>
          <li>Depois, em Ajustes → Backup, importar o seu último arquivo de backup (com a senha do backup).</li>
        </ol>
        <Aviso tipo="alerta" className="mt-4">
          Apagar remove todos os pacientes e orçamentos deste aparelho. Sem backup, não há como recuperar.
        </Aviso>
        <Botao
          variante="perigo"
          className="mt-4 w-full"
          onClick={async () => {
            if (confirm('Tem certeza? Isso apaga TUDO deste aparelho.')) {
              await apagarTudo();
              location.reload();
            }
          }}
        >
          Apagar tudo e recomeçar
        </Botao>
      </Modal>
    </div>
  );
}
