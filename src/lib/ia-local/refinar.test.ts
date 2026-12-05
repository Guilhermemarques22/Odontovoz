import { describe, expect, it } from 'vitest';
import { parsearTranscricao } from '../parser/parser';
import { mesclarSugestoesIA } from './refinar';

describe('mescla da IA local', () => {
  const base = parsearTranscricao('Cárie no 36 oclusal. Vamos fazer resina no 36.');
  it('adiciona itens novos como incertos e mantém os do leitor', () => {
    const { resultado, novos } = mesclarSugestoesIA(base, JSON.stringify({ achados: [{ dente: 36, faces: 'O', condicao: 'carie' }, { dente: 46, condicao: 'fratura' }], plano: [] }));
    expect(novos).toBe(1);
    expect(resultado.achados.find((a) => a.dente === 46)?.incerto).toBe(true);
    expect(resultado.achados).toHaveLength(2);
  });
  it('ignora JSON inválido, dente inexistente e chave inventada', () => {
    expect(mesclarSugestoesIA(base, 'não é json').novos).toBe(0);
    expect(mesclarSugestoesIA(base, JSON.stringify({ achados: [{ dente: 99, condicao: 'carie' }] })).novos).toBe(0);
    expect(mesclarSugestoesIA(base, JSON.stringify({ plano: [{ dente: 11, procedimento: 'cirurgia_magica' }] })).novos).toBe(0);
  });
});
