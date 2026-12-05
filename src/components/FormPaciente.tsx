import { useState } from 'react';
import { Botao, CampoTexto } from './ui';
import type { Paciente } from '@/lib/tipos';
import { pacientes } from '@/lib/db/repositorio';
import { idade } from '@/lib/parser/dentes';

export function FormPaciente({ inicial, aoSalvar, aoCancelar }: { inicial?: Paciente; aoSalvar: (p: Paciente) => void; aoCancelar?: () => void }) {
  const [p, setP] = useState<Paciente>(inicial ?? { id: crypto.randomUUID(), nome: '', whatsapp: '', criadoEm: Date.now() });
  const [erro, setErro] = useState('');
  const anos = idade(p.nascimento);
  const menor = anos !== undefined && anos < 18;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!p.nome.trim()) return setErro('Informe o nome.');
        if (p.whatsapp && p.whatsapp.replace(/\D/g, '').length < 10) return setErro('WhatsApp precisa ter DDD + número.');
        const salvo = await pacientes.salvar({ ...p, nome: p.nome.trim() });
        aoSalvar(salvo);
      }}
    >
      <CampoTexto rotulo="Nome completo" required autoFocus value={p.nome} onChange={(e) => setP({ ...p, nome: e.target.value })} />
      <CampoTexto rotulo="WhatsApp (com DDD)" inputMode="tel" value={p.whatsapp} onChange={(e) => setP({ ...p, whatsapp: e.target.value })} placeholder="(11) 98888-7777" />
      <CampoTexto rotulo="Data de nascimento" type="date" value={p.nascimento ?? ''} onChange={(e) => setP({ ...p, nascimento: e.target.value || undefined })} dica={anos !== undefined ? `${anos} anos${anos < 13 ? ' · o odontograma mostrará dentes de leite' : ''}` : undefined} />
      {menor && <CampoTexto rotulo="Responsável" value={p.responsavel ?? ''} onChange={(e) => setP({ ...p, responsavel: e.target.value || undefined })} placeholder="Nome e parentesco" />}
      <CampoTexto rotulo="Convênio (opcional)" value={p.convenio ?? ''} onChange={(e) => setP({ ...p, convenio: e.target.value || undefined })} />
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      <div className="flex justify-end gap-2">
        {aoCancelar && (
          <Botao variante="secundario" onClick={aoCancelar}>
            Cancelar
          </Botao>
        )}
        <Botao type="submit">Salvar paciente</Botao>
      </div>
    </form>
  );
}
