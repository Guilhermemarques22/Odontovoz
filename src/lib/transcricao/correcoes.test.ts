import { describe, expect, it } from 'vitest';
import { corrigirTranscricao, fonetica } from './correcoes';
import { CASOS_DEMO } from '../demo/demo';

describe('correção da transcrição', () => {
  it('corrige remédios e siglas parecidos pelo som', () => {
    const r = corrigirTranscricao('Faço uso de Ozempik e agora estou tomando Monjaro para o TTH, e uso Rivotriu.');
    expect(r.texto).toBe('Faço uso de Ozempic e agora estou tomando Mounjaro para o TDAH, e uso Rivotril.');
    expect(r.trocas.map((t) => t.para)).toEqual(['Ozempic', 'Mounjaro', 'TDAH', 'Rivotril']);
  });

  it('junta duas palavras quando soam como um remédio', () => {
    expect(corrigirTranscricao('toma mon jaro toda semana').texto).toBe('toma Mounjaro toda semana');
  });

  it('usa as correções ensinadas pelo dentista, antes de tudo', () => {
    const minhas = [{ de: 'irmãos Jaro', para: 'Mounjaro' }, { de: 'libertdi', para: 'Liberty' }];
    const r = corrigirTranscricao('Faça o uso de Libertdi 50mg e agora estou fazendo os Irmaos jaro e é isso', minhas);
    expect(r.texto).toBe('Faça o uso de Liberty 50mg e agora estou fazendo os Mounjaro e é isso');
    expect(r.trocas.every((t) => t.origem === 'minha')).toBe(true);
  });

  it('não mexe em texto odontológico comum', () => {
    const textos = [
      ...CASOS_DEMO.map((c) => c.transcricao),
      'O 36 tem cárie na oclusal. Vamos fazer resina no 36. Profilaxia e raspagem. Paciente hipertensa, toma losartana.',
      'Vou consertar a restauração do 47, fazer canal no 11 e colocar coroa. Gengiva sangrando, tem diabetes.',
      'Extração do 48, implante no 36, clareamento caseiro, faceta no 21, placa de bruxismo e aplicação de flúor.',
    ];
    for (const t of textos) expect(corrigirTranscricao(t).trocas, t).toEqual([]);
  });

  it('não atravessa pontuação nem mexe em maiúsculas à toa', () => {
    expect(corrigirTranscricao('mon, jaro').trocas).toEqual([]);
    const r = corrigirTranscricao('toma ozempic');
    expect(r.texto).toBe('toma Ozempic');
    expect(r.trocas).toEqual([]); // só a maiúscula mudou
  });

  it('compara pelo som do português', () => {
    expect(fonetica('Mounjaro')).toBe(fonetica('munjaro'));
    expect(fonetica('Xarelto')).toBe(fonetica('charelto'));
  });
});
