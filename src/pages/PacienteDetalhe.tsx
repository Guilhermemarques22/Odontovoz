import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Mic, Pencil, Smile, Trash2 } from 'lucide-react';
import { Aviso, Botao, Cabecalho, Cartao, Etiqueta, Modal, Vazio } from '@/components/ui';
import { FormPaciente } from '@/components/FormPaciente';
import { useCarregar } from '@/hooks/useCarregar';
import { consultas, contatos, fotos, orcamentos, pacientes } from '@/lib/db/repositorio';
import { idade } from '@/lib/parser/dentes';
import { calcularTotais, formatarData, formatarReais } from '@/lib/orcamento/calculo';
import { COR_ETAPA, ROTULO_ETAPA } from '@/lib/rotulos';

export function PacienteDetalhe() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const [editar, setEditar] = useState(false);
  const [excluir, setExcluir] = useState(false);
  const { dados, carregando } = useCarregar(async () => {
    const [p, cs, os] = await Promise.all([pacientes.obter(id), consultas.onde('pacienteId', id), orcamentos.onde('pacienteId', id)]);
    return { p, cs: cs.sort((a, b) => b.data - a.data), os: os.sort((a, b) => b.criadoEm - a.criadoEm) };
  }, [id]);
  if (carregando) return null;
  const p = dados?.p;
  if (!p) return <Vazio titulo="Paciente não encontrado" />;
  const a = idade(p.nascimento);

  return (
    <div className="flex flex-col gap-5">
      <Cabecalho
        voltar={
          <Link to="/pacientes" className="mb-2 inline-flex items-center gap-1 text-sm text-petroleo-700">
            <ArrowLeft className="size-4" /> Pacientes
          </Link>
        }
        titulo={p.nome}
        subtitulo={[a !== undefined && `${a} anos`, p.whatsapp, p.responsavel && `Resp.: ${p.responsavel}`, p.convenio].filter(Boolean).join(' · ')}
        acao={
          <Botao variante="secundario" onClick={() => setEditar(true)} aria-label="Editar paciente">
            <Pencil className="size-4" />
          </Botao>
        }
      />
      {p.naoContatar ? (
        <Aviso tipo="incerto" titulo="Não contatar">
          Este paciente pediu para não receber mais mensagens sobre orçamentos. O app não sugere contato com ele.{' '}
          <button className="font-semibold underline" onClick={() => void pacientes.salvar({ ...p, naoContatar: false })}>
            Ele voltou a ter interesse
          </button>
        </Aviso>
      ) : (
        <button className="self-start text-sm text-suave underline" onClick={() => confirm('Marcar que este paciente não quer mais receber mensagens sobre orçamentos?') && void pacientes.salvar({ ...p, naoContatar: true })}>
          O paciente pediu para não receber mensagens
        </button>
      )}
      <Botao tamanho="lg" onClick={() => nav(`/consulta/nova?paciente=${p.id}`)}>
        <Mic className="size-5" /> Nova consulta com {p.nome.split(' ')[0]}
      </Botao>
      <Botao variante="secundario" onClick={() => nav(`/sorriso/${p.id}`)}>
        <Smile className="size-5" /> Prévia do clareamento
      </Botao>

      <section>
        <h2 className="mb-2 font-semibold">Consultas</h2>
        {dados.cs.length === 0 ? (
          <Vazio titulo="Nenhuma consulta" />
        ) : (
          <Cartao className="divide-y divide-linha">
            {dados.cs.map((c) => (
              <Link key={c.id} to={`/consulta/${c.id}`} className="flex min-h-14 items-center justify-between px-4 py-3 hover:bg-petroleo-50/50">
                <span>
                  {formatarData(c.data)} · {c.prontuario.plano.length} item(ns) no plano
                </span>
                <Etiqueta cor={c.status === 'aprovada' ? 'verde' : 'ambar'}>{c.status === 'aprovada' ? 'Aprovado' : 'Rascunho'}</Etiqueta>
              </Link>
            ))}
          </Cartao>
        )}
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Orçamentos</h2>
        {dados.os.length === 0 ? (
          <Vazio titulo="Nenhum orçamento" />
        ) : (
          <Cartao className="divide-y divide-linha">
            {dados.os.map((o) => (
              <Link key={o.id} to={`/orcamento/${o.id}`} className="flex min-h-14 items-center justify-between px-4 py-3 hover:bg-petroleo-50/50">
                <span>
                  {formatarData(o.criadoEm)} · {formatarReais(calcularTotais(o).total)}
                </span>
                <Etiqueta cor={COR_ETAPA[o.etapa]}>{ROTULO_ETAPA[o.etapa]}</Etiqueta>
              </Link>
            ))}
          </Cartao>
        )}
      </section>
      <Botao variante="perigo" className="self-start" onClick={() => setExcluir(true)}>
        <Trash2 className="size-4" /> Excluir paciente e todos os dados
      </Botao>

      <Modal aberto={editar} aoFechar={() => setEditar(false)} titulo="Editar paciente">
        <FormPaciente inicial={p} aoSalvar={() => setEditar(false)} aoCancelar={() => setEditar(false)} />
      </Modal>
      <Modal
        aberto={excluir}
        aoFechar={() => setExcluir(false)}
        titulo="Excluir paciente?"
        rodape={
          <>
            <Botao variante="secundario" onClick={() => setExcluir(false)}>
              Cancelar
            </Botao>
            <Botao
              variante="perigo"
              onClick={async () => {
                for (const c of dados.cs) await consultas.excluir(c.id);
                for (const o of dados.os) await orcamentos.excluir(o.id);
                for (const c of await contatos.onde('pacienteId', p.id)) await contatos.excluir(c.id);
                for (const f of await fotos.onde('pacienteId', p.id)) await fotos.excluir(f.id);
                await pacientes.excluir(p.id);
                nav('/pacientes');
              }}
            >
              Excluir definitivamente
            </Botao>
          </>
        }
      >
        <p>Isso apaga o cadastro, as consultas, os prontuários, os orçamentos, o histórico de mensagens e as simulações do sorriso de {p.nome} deste aparelho. Use quando o paciente pedir a exclusão dos dados (direito previsto na LGPD).</p>
        <Aviso tipo="incerto" className="mt-3">
          Atenção: as normas do CFO exigem guardar o prontuário por um tempo mínimo. Se precisar manter o histórico clínico, faça um backup antes de excluir.
        </Aviso>
      </Modal>
    </div>
  );
}
