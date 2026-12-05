import { describe, expect, it } from 'vitest';
import { calcularTotais, lerReais, pagamentoPadrao, itensDoPlano } from './calculo';
import { codificar, decodificar, montarDadosPublicos } from './link';
import { linkWhatsApp, preencherModelo } from '../whatsapp/whatsapp';
import { tabelaInicial } from '../catalogo';
import type { Clinica, Orcamento, Paciente } from '../tipos';

const cli: Clinica = {
  nome: 'Clínica Sorriso', dentista: 'Dra. Ana', cro: '12345', uf: 'SP', whatsapp: '(11) 98888-7777',
  tom: 'acolhedor', motorTranscricao: 'whisper', modeloWhisper: 'base', validadeDias: 15, modeloMensagemEnvio: '',
};
const pac: Paciente = { id: 'p', nome: 'Maria da Silva Souza', whatsapp: '11977776666', nascimento: '1980-02-03', criadoEm: 0 };

function orc(): Orcamento {
  const precos = tabelaInicial().map((p) => ({ ...p, preco: p.id === 'restauracao_resina_1f' ? 25000 : p.id === 'endo_molar' ? 90000 : 0 }));
  const itens = itensDoPlano(
    [
      { id: '1', procedimento: 'restauracao_resina_1f', dente: 36, faces: ['O'], prioridade: 'media', incerto: false, trecho: '', origem: 'parser' },
      { id: '2', procedimento: 'endo_molar', dente: 46, faces: [], prioridade: 'alta', incerto: false, trecho: '', origem: 'parser' },
    ],
    precos,
  );
  return {
    id: 'o', pacienteId: 'p', etapa: 'rascunho', criadoEm: Date.UTC(2026, 0, 1), atualizadoEm: 0, validadeDias: 15,
    itens, descontoPct: 10, pagamento: pagamentoPadrao(), observacoes: 'segredo clínico', historico: [],
  };
}

describe('orçamento', () => {
  it('calcula totais com desconto e parcelas', () => {
    const t = calcularTotais(orc());
    expect(t.subtotal).toBe(115000);
    expect(t.desconto).toBe(11500);
    expect(t.total).toBe(103500);
    expect(t.avista).toBe(98325);
    expect(t.parcela).toBe(10350);
  });
  it('lê valores em reais', () => {
    expect(lerReais('1.234,56')).toBe(123456);
    expect(lerReais('R$ 80')).toBe(8000);
    expect(lerReais('1.500')).toBe(150000);
    expect(lerReais('12.000')).toBe(1200000);
    expect(lerReais('80.5')).toBe(8050);
    expect(lerReais('1500')).toBe(150000);
    expect(lerReais('abc')).toBe(0);
  });
  it('link público: compacta, valida e minimiza dados pessoais', () => {
    const d = montarDadosPublicos(orc(), pac, cli, tabelaInicial());
    const json = JSON.stringify(d);
    expect(d.p).toBe('Maria');
    expect(json).not.toContain('Souza');
    expect(json).not.toContain('977776666');
    expect(json).not.toContain('1980');
    expect(json).not.toContain('segredo');
    const h = codificar(d);
    expect(h).toMatch(/^[A-Za-z0-9+\-$]+$/);
    expect(decodificar('#' + h)).toEqual(d);
    expect(decodificar('lixo')).toBeNull();
  });
  it('wa.me com DDI 55 e texto codificado', () => {
    expect(linkWhatsApp('(11) 97777-6666', 'Olá & tchau')).toBe('https://wa.me/5511977776666?text=Ol%C3%A1%20%26%20tchau');
    expect(preencherModelo('Oi {primeiro_nome}, {x}', { primeiro_nome: 'Ana' })).toBe('Oi Ana, {x}');
  });
});
