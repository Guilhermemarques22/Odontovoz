import { Suspense, lazy, useEffect, useState } from 'react';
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
import { Hoje } from '@/pages/Hoje';
import { Funil } from '@/pages/Funil';
import { Reativacao } from '@/pages/Reativacao';
import { config, contatos, orcamentos, pacientes } from '@/lib/db/repositorio';
import { vencerOrcamentos } from '@/lib/funil/acoes';
import { followupsDeHoje } from '@/lib/funil/cadencia';
import { avisarPendencias } from '@/lib/notificacoes';

// telas pesadas (gráficos e leitor de rosto) só carregam quando abertas
const Painel = lazy(() => import('@/pages/Painel'));
const Sorriso = lazy(() => import('@/pages/Sorriso'));

/** Ao abrir o app: marca orçamentos vencidos e avisa quantos pacientes há para acompanhar hoje. */
async function rotinaDoDia() {
  try {
    await vencerOrcamentos();
    const [os, ps, cs, cad] = await Promise.all([orcamentos.todos(), pacientes.todos(), contatos.todos(), config.cadencia()]);
    await avisarPendencias(followupsDeHoje(os, ps, cs, cad).pendentes.length);
  } catch {
    /* app bloqueado no meio do caminho: tenta de novo na próxima abertura */
  }
}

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
    if (estado !== 'aberto') return;
    void pedirArmazenamentoPersistente();
    void rotinaDoDia();
    const voltou = () => document.visibilityState === 'visible' && void rotinaDoDia();
    document.addEventListener('visibilitychange', voltou);
    return () => document.removeEventListener('visibilitychange', voltou);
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
          <Route path="hoje" element={<Hoje />} />
          <Route path="funil" element={<Funil />} />
          <Route path="reativacao" element={<Reativacao />} />
          <Route path="painel" element={<Suspense fallback={<Carregando />}><Painel /></Suspense>} />
          <Route path="sorriso/:pacienteId" element={<Suspense fallback={<Carregando />}><Sorriso /></Suspense>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

function Carregando() {
  return <p className="py-10 text-center text-suave">Carregando…</p>;
}
