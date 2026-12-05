import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Aviso, Botao, Cartao, CampoTexto, Selecao, Campo } from '@/components/ui';
import { Marca } from '@/app/Layout';
import { config, clinicaPadrao } from '@/lib/db/repositorio';
import { criarCofre } from '@/lib/db/sessao';
import { pinValido } from '@/lib/crypto/cofre';
import { reduzirImagem } from '@/lib/imagem';
import { carregarDemonstracao } from '@/lib/demo/demo';
import type { Clinica } from '@/lib/tipos';

export const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');

export function BoasVindas() {
  const [passo, setPasso] = useState<1 | 2>(1);
  const [c, setC] = useState<Clinica>(clinicaPadrao());
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [demo, setDemo] = useState(false);

  const okPasso1 = c.nome.trim() && c.dentista.trim() && c.whatsapp.replace(/\D/g, '').length >= 10;

  async function concluir() {
    if (!pinValido(pin)) return setErro('Use de 4 a 6 números (ou uma senha com 8 caracteres ou mais).');
    if (pin !== pin2) return setErro('Os dois PINs não são iguais.');
    setSalvando(true);
    try {
      // a clínica e a demonstração são gravadas antes de abrir o app, para não aparecer nada pela metade
      await criarCofre(pin, undefined, async () => {
        await config.salvarClinica(c);
        if (demo) await carregarDemonstracao();
      });
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setSalvando(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 py-8">
      <Marca />
      <h1 className="titulo-display mt-8 text-3xl font-semibold text-petroleo-900">
        {passo === 1 ? 'Vamos configurar sua clínica' : 'Crie um PIN para proteger os dados'}
      </h1>
      <p className="mt-2 text-suave">
        {passo === 1 ? 'Leva menos de um minuto. Esses dados aparecem no orçamento que o paciente recebe.' : 'O PIN abre o app e embaralha (criptografa) os dados dos pacientes neste aparelho.'}
      </p>

      <Cartao className="mt-6 p-5">
        {passo === 1 ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (okPasso1) setPasso(2);
            }}
          >
            <CampoTexto rotulo="Nome da clínica" required value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} placeholder="Ex.: Clínica Sorriso Leve" />
            <CampoTexto rotulo="Nome do(a) dentista" required value={c.dentista} onChange={(e) => setC({ ...c, dentista: e.target.value })} placeholder="Ex.: Dra. Ana Lima" />
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <CampoTexto rotulo="CRO" inputMode="numeric" value={c.cro} onChange={(e) => setC({ ...c, cro: e.target.value })} />
              <Campo rotulo="UF" id="uf">
                <Selecao id="uf" value={c.uf} onChange={(e) => setC({ ...c, uf: e.target.value })}>
                  <option value="">—</option>
                  {UFS.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </Selecao>
              </Campo>
            </div>
            <CampoTexto rotulo="WhatsApp da clínica (com DDD)" required inputMode="tel" value={c.whatsapp} onChange={(e) => setC({ ...c, whatsapp: e.target.value })} placeholder="(11) 98888-7777" dica="É para onde o paciente vai responder." />
            <Campo rotulo="Logo (opcional)" id="logo">
              <div className="flex items-center gap-3">
                {c.logo && <img src={c.logo} alt="Logo" className="size-14 rounded-xl border border-linha object-contain" />}
                <input id="logo" type="file" accept="image/*" className="text-sm" onChange={async (e) => e.target.files?.[0] && setC({ ...c, logo: await reduzirImagem(e.target.files[0]) })} />
              </div>
            </Campo>
            <Botao type="submit" tamanho="lg" disabled={!okPasso1}>
              Continuar
            </Botao>
          </form>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void concluir();
            }}
          >
            <CampoTexto rotulo="PIN (4 a 6 números)" type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => (setPin(e.target.value), setErro(''))} className="text-center text-2xl tracking-[0.5em]" />
            <CampoTexto rotulo="Repita o PIN" type="password" inputMode="numeric" autoComplete="new-password" value={pin2} onChange={(e) => (setPin2(e.target.value), setErro(''))} className="text-center text-2xl tracking-[0.5em]" erro={erro} />
            <Aviso tipo="incerto" titulo="Guarde bem o seu PIN">
              Não existe "esqueci o PIN": sem ele, os dados não podem ser abertos. Faça backups em Ajustes. Um PIN só de números protege contra curiosos, mas alguém com conhecimento técnico e o aparelho em mãos consegue descobri-lo. <strong>Recomendado:</strong> uma senha com 8 caracteres ou mais (letras e números) no lugar do PIN.
            </Aviso>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" className="size-5 accent-petroleo-700" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
              Carregar pacientes de demonstração (para conhecer o app)
            </label>
            <div className="flex gap-2">
              <Botao variante="secundario" tamanho="lg" onClick={() => setPasso(1)}>
                Voltar
              </Botao>
              <Botao type="submit" tamanho="lg" className="flex-1" disabled={salvando}>
                {salvando ? 'Protegendo os dados…' : 'Começar a usar'}
              </Botao>
            </div>
          </form>
        )}
      </Cartao>
      <p className="mt-6 flex items-start gap-2 text-sm text-suave">
        <ShieldCheck className="size-5 shrink-0 text-petroleo-600" />
        Tudo fica só neste aparelho. Nenhum dado de paciente é enviado para a internet.
      </p>
    </div>
  );
}
