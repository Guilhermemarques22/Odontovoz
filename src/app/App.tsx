import { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { aoMudarSessao, cofreExiste, estaDesbloqueado, registrarAtividade } from '@/lib/db/sessao';
import { Layout } from './Layout';
import { BoasVindas } from '@/pages/BoasVindas';
import { TelaPin } from '@/pages/TelaPin';
import { Inicio } from '@/pages/Inicio';
import { Pacientes } from '@/pages/Pacientes';
import { PacienteDetalhe } from '@/pages/PacienteDetalhe';
import { Gravacao } from '@/pages/Gravacao';
import { Revisao } from '@/pages/Revisao';
import { OrcamentoPagina } from '@/pages/OrcamentoPagina';
import { Orcamentos } from '@/pages/Orcamentos';
import { Configuracoes } from '@/pages/Configuracoes';
import { pedirArmazenamentoPersistente } from '@/lib/backup';

export function App() {
  const [estado, setEstado] = useState<'carregando' | 'novo' | 'bloqueado' | 'aberto'>('carregando');

  useEffect(() => {
    const atualizar = async () => {
      if (!(await cofreExiste())) setEstado('novo');
      else setEstado(estaDesbloqueado() ? 'aberto' : 'bloqueado');
    };
    void atualizar();
    const sair = aoMudarSessao(() => void atualizar());
    const atividade = () => registrarAtividade();
    window.addEventListener('pointerdown', atividade);
    window.addEventListener('keydown', atividade);
    return () => {
      sair();
      window.removeEventListener('pointerdown', atividade);
      window.removeEventListener('keydown', atividade);
    };
  }, []);

  useEffect(() => {
    if (estado === 'aberto') void pedirArmazenamentoPersistente();
  }, [estado]);

  if (estado === 'carregando') return <div className="grid min-h-dvh place-items-center text-suave">Carregando…</div>;
  if (estado === 'novo') return <BoasVindas />;
  if (estado === 'bloqueado') return <TelaPin />;

  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Inicio />} />
          <Route path="pacientes" element={<Pacientes />} />
          <Route path="pacientes/:id" element={<PacienteDetalhe />} />
          <Route path="consulta/nova" element={<Gravacao />} />
          <Route path="consulta/:id" element={<Revisao />} />
          <Route path="orcamentos" element={<Orcamentos />} />
          <Route path="orcamento/:id" element={<OrcamentoPagina />} />
          <Route path="ajustes/*" element={<Configuracoes />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
