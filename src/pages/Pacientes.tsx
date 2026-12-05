import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, UserPlus, Users } from 'lucide-react';
import { Botao, Cabecalho, Cartao, Entrada, Modal, Vazio } from '@/components/ui';
import { FormPaciente } from '@/components/FormPaciente';
import { useCarregar } from '@/hooks/useCarregar';
import { pacientes } from '@/lib/db/repositorio';
import { idade } from '@/lib/parser/dentes';
import { semAcento } from '@/lib/parser/dicionario';

export function Pacientes() {
  const nav = useNavigate();
  const [busca, setBusca] = useState('');
  const [novo, setNovo] = useState(false);
  const { dados } = useCarregar(() => pacientes.todos());
  const q = semAcento(busca.trim());
  const lista = (dados ?? [])
    .filter((p) => !q || semAcento(p.nome).includes(q) || p.whatsapp.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '#'))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  return (
    <div>
      <Cabecalho
        titulo="Pacientes"
        subtitulo={`${dados?.length ?? 0} cadastrado(s)`}
        acao={
          <Botao onClick={() => setNovo(true)}>
            <UserPlus className="size-5" /> <span className="hidden sm:inline">Novo paciente</span>
          </Botao>
        }
      />
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-suave" />
        <Entrada type="search" placeholder="Buscar por nome ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-11" aria-label="Buscar paciente" />
      </div>
      {lista.length === 0 ? (
        <Vazio titulo={busca ? 'Ninguém encontrado' : 'Nenhum paciente ainda'} icone={<Users className="size-8 text-petroleo-300" />}>
          {!busca && 'Cadastre aqui ou direto ao começar uma consulta.'}
        </Vazio>
      ) : (
        <Cartao className="divide-y divide-linha">
          {lista.map((p) => {
            const a = idade(p.nascimento);
            return (
              <Link key={p.id} to={`/pacientes/${p.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-petroleo-50/50">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-petroleo-100 font-semibold text-petroleo-800">{p.nome.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{p.nome}</span>
                  <span className="text-sm text-suave">
                    {a !== undefined ? `${a} anos` : 'Idade não informada'}
                    {p.convenio ? ` · ${p.convenio}` : ''}
                  </span>
                </span>
              </Link>
            );
          })}
        </Cartao>
      )}
      <Modal aberto={novo} aoFechar={() => setNovo(false)} titulo="Novo paciente">
        <FormPaciente aoSalvar={(p) => (setNovo(false), nav(`/pacientes/${p.id}`))} aoCancelar={() => setNovo(false)} />
      </Modal>
    </div>
  );
}
