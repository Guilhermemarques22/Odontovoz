import type { Achado, EstadoDente, ItemPlano, Odontograma, StatusDente } from './tipos';

const PRIORIDADE: StatusDente[] = ['ausente', 'implante', 'extracao', 'coroa', 'canal', 'fratura', 'carie', 'restaurado', 'selante', 'mancha', 'higido'];

export const ROTULO_STATUS: Record<StatusDente, string> = {
  higido: 'Sem registro',
  carie: 'Cárie',
  restaurado: 'Restaurado',
  ausente: 'Ausente',
  canal: 'Canal tratado',
  coroa: 'Coroa',
  implante: 'Implante',
  extracao: 'Extração indicada',
  fratura: 'Fratura',
  selante: 'Selante',
  mancha: 'Mancha branca',
};

function aplicar(od: Odontograma, dente: number, status: StatusDente, faces: string[] = [], tipoFace?: 'carie' | 'restaurado' | 'selante') {
  const atual: EstadoDente = od[dente] ?? { status: 'higido', faces: {} };
  if (PRIORIDADE.indexOf(status) < PRIORIDADE.indexOf(atual.status)) atual.status = status;
  if (tipoFace) for (const f of faces) atual.faces[f as keyof EstadoDente['faces']] = tipoFace;
  od[dente] = atual;
}

/** Monta o odontograma a partir do que foi organizado (achados, feito hoje e plano). */
export function montarOdontograma(achados: Achado[], feitoHoje: ItemPlano[], plano: ItemPlano[]): Odontograma {
  const od: Odontograma = {};
  for (const a of achados) {
    if (!a.dente) continue;
    switch (a.condicao) {
      case 'carie': aplicar(od, a.dente, 'carie', a.faces, 'carie'); break;
      case 'restauracao': aplicar(od, a.dente, 'restaurado', a.faces, 'restaurado'); break;
      case 'fratura': aplicar(od, a.dente, 'fratura'); break;
      case 'ausente': aplicar(od, a.dente, 'ausente'); break;
      case 'canal': aplicar(od, a.dente, 'canal'); break;
      case 'coroa': aplicar(od, a.dente, 'coroa'); break;
      case 'implante': aplicar(od, a.dente, 'implante'); break;
      case 'extracao_indicada': aplicar(od, a.dente, 'extracao'); break;
      case 'mancha_branca': aplicar(od, a.dente, 'mancha'); break;
      case 'selante': aplicar(od, a.dente, 'selante', a.faces, 'selante'); break;
      default: {
        const e = od[a.dente] ?? { status: 'higido', faces: {} };
        e.nota = [e.nota, a.condicao.replace('_', ' ')].filter(Boolean).join(', ');
        od[a.dente] = e;
      }
    }
  }
  for (const f of feitoHoje) {
    if (!f.dente) continue;
    const p = f.procedimento;
    if (p.startsWith('restauracao') || p === 'troca_restauracao') {
      const e = od[f.dente];
      if (e) for (const k of f.faces) if (e.faces[k] === 'carie') delete e.faces[k];
      if (e?.status === 'carie') e.status = 'higido';
      aplicar(od, f.dente, 'restaurado', f.faces, 'restaurado');
    } else if (p.startsWith('endo')) aplicar(od, f.dente, 'canal');
    else if (p.startsWith('exodontia')) od[f.dente] = { status: 'ausente', faces: {} };
    else if (p === 'selante') aplicar(od, f.dente, 'selante', f.faces, 'selante');
    else if (p.startsWith('coroa')) aplicar(od, f.dente, 'coroa');
    else if (p === 'implante') aplicar(od, f.dente, 'implante');
  }
  for (const p of plano) {
    if (!p.dente) continue;
    const e = od[p.dente] ?? { status: 'higido', faces: {} };
    e.planejado = true;
    od[p.dente] = e;
  }
  return od;
}
