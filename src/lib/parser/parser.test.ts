import { describe, expect, it } from 'vitest';
import { parsearTranscricao, normalizarFrase } from './parser';
import { converterNumeros } from './numeros';
import { ehFDIValido } from './dentes';

const p = (t: string) => parsearTranscricao(t);
const achado = (r: ReturnType<typeof p>, dente: number | undefined, condicao: string) =>
  r.achados.find((a) => a.dente === dente && a.condicao === condicao);
const item = (lista: ReturnType<typeof p>['plano'], dente: number | undefined, proc: string) =>
  lista.find((i) => i.dente === dente && i.procedimento === proc);

describe('números falados → FDI', () => {
  it('converte por extenso, sem "e", e dígito a dígito', () => {
    const v = (s: string) => converterNumeros(s.split(' ')).map((t) => t.valor);
    expect(v('trinta e seis')).toEqual([36]);
    expect(v('trinta seis')).toEqual([36]);
    expect(v('cinquenta e cinco')).toEqual([55]);
    expect(v('dezoito')).toEqual([18]);
    expect(v('um dente')).toEqual([undefined, undefined]);
  });
  it('valida FDI', () => {
    expect(ehFDIValido(36)).toBe(true);
    expect(ehFDIValido(55)).toBe(true);
    expect(ehFDIValido(19)).toBe(false);
    expect(ehFDIValido(56)).toBe(false);
    expect(ehFDIValido(9)).toBe(false);
  });
  it('normaliza 3.6, M.O.D. e acentos', () => {
    expect(normalizarFrase('Cárie M.O.D. no dente 3.6')).toContain('__fmod__');
    expect(normalizarFrase('Cárie M.O.D. no dente 3.6')).toContain('36');
  });
});

describe('transcrições de consulta', () => {
  it('1. adulto simples: cárie e plano de resina', () => {
    const r = p('Paciente veio com dor no dente de baixo. O 36 tem cárie na oclusal. Vamos fazer resina no 36.');
    expect(r.queixa).toMatch(/dor/);
    expect(achado(r, 36, 'carie')?.faces).toEqual(['O']);
    expect(item(r.plano, 36, 'restauracao_resina_1f')).toBeTruthy();
    expect(r.plano).toHaveLength(1);
  });

  it('2. números por extenso e canal por grupo de dente', () => {
    const r = p('Dente quarenta e seis com cárie profunda, indicar canal no quarenta e seis. Também o onze está fraturado na incisal.');
    expect(achado(r, 46, 'carie')).toBeTruthy();
    expect(item(r.plano, 46, 'endo_molar')?.prioridade).toBe('alta');
    expect(achado(r, 11, 'fratura')?.faces).toEqual(['I']);
  });

  it('3. criança com dentes decíduos', () => {
    const r = p('Criança de seis anos. O cinquenta e cinco está com cárie na oclusal e o setenta e quatro também tem cárie. Vamos fazer ionômero no 55 e extração do 84. Aplicação de flúor.');
    expect(achado(r, 55, 'carie')).toBeTruthy();
    expect(achado(r, 74, 'carie')).toBeTruthy();
    expect(item(r.plano, 55, 'restauracao_ionomero')).toBeTruthy();
    expect(item(r.plano, 84, 'exodontia_deciduo')).toBeTruthy();
    expect(item(r.plano, undefined, 'aplicacao_fluor')).toBeTruthy();
    // "seis anos" não pode virar dente
    expect(r.achados.every((a) => a.dente !== 6)).toBe(true);
  });

  it('4. consulta bagunçada com conversa paralela', () => {
    const r = p('E aí, como foi o fim de semana? Foi bom, fui pra praia. Então, abre a boca. O 26 tem uma restauração antiga de amálgama. O 25 com cárie mesial. A gente vai trocar a restauração do 26 e fazer resina no 25.');
    expect(r.ignorados.some((s) => /fim de semana/.test(s))).toBe(true);
    expect(achado(r, 26, 'restauracao')?.material).toBe('amalgama');
    expect(achado(r, 25, 'carie')?.faces).toEqual(['M']);
    expect(item(r.plano, 26, 'troca_restauracao')).toBeTruthy();
    expect(item(r.plano, 25, 'restauracao_resina_1f')).toBeTruthy();
  });

  it('5. abreviação MOD e dígito a dígito ("três seis")', () => {
    const r = p('Dente três seis, cárie MOD. Restaurar em resina.');
    expect(achado(r, 36, 'carie')?.faces).toEqual(['M', 'O', 'D']);
    const it3 = item(r.plano, 36, 'restauracao_resina_3f');
    expect(it3).toBeTruthy();
  });

  it('6. transcrição sem pontuação (modo rápido do navegador)', () => {
    const r = p('o 16 tem cárie oclusal vamos fazer resina no 16 o 47 precisa de canal também precisa de profilaxia');
    expect(achado(r, 16, 'carie')).toBeTruthy();
    expect(item(r.plano, 16, 'restauracao_resina_1f')).toBeTruthy();
    expect(item(r.plano, 47, 'endo_molar')).toBeTruthy();
    expect(item(r.plano, undefined, 'profilaxia')).toBeTruthy();
  });

  it('7. negação não vira achado', () => {
    const r = p('O 21 não tem cárie. Sem necessidade de canal no 22. O 23 tem cárie vestibular.');
    expect(achado(r, 21, 'carie')).toBeFalsy();
    expect(r.plano.find((i) => i.procedimento.startsWith('endo'))).toBeFalsy();
    expect(achado(r, 23, 'carie')?.faces).toEqual(['V']);
  });

  it('8. vários dentes na mesma frase', () => {
    const r = p('Cárie no 36 e no 37. Fazer restauração no 14 e canal no 15. Restauração antiga no 24.');
    expect(achado(r, 36, 'carie')).toBeTruthy();
    expect(achado(r, 37, 'carie')).toBeTruthy();
    expect(achado(r, 24, 'restauracao')).toBeTruthy();
    expect(item(r.plano, 14, 'restauracao_resina_1f')?.incerto).toBe(true); // faces não ditas
    expect(item(r.plano, 15, 'endo_premolar')).toBeTruthy();
    expect(r.plano).toHaveLength(2);
  });

  it('9. dente informado na frase anterior', () => {
    const r = p('Dente 36. Cárie na oclusal e na distal. Vamos fazer resina.');
    const c = achado(r, 36, 'carie');
    expect(c?.faces).toEqual(['O', 'D']);
    expect(c?.incerto).toBe(false);
    expect(item(r.plano, 36, 'restauracao_resina_2f')).toBeTruthy();
  });

  it('10. dente não dito fica incerto (não inventa)', () => {
    const r = p('Tem uma cárie aqui, depois a gente vê.');
    expect(r.achados).toHaveLength(1);
    expect(r.achados[0].dente).toBeUndefined();
    expect(r.achados[0].incerto).toBe(true);
  });

  it('11. feito hoje separado do plano', () => {
    const r = p('Hoje fizemos profilaxia e aplicação de flúor. Fiz restauração no 46 oclusal. Fica para a próxima consulta a resina no 45.');
    expect(item(r.feitoHoje, undefined, 'profilaxia')).toBeTruthy();
    expect(item(r.feitoHoje, 46, 'restauracao_resina_1f')).toBeTruthy();
    expect(item(r.plano, 45, 'restauracao_resina_1f')).toBeTruthy();
    expect(item(r.plano, undefined, 'profilaxia')).toBeFalsy();
  });

  it('12. ausente, implante e coroa', () => {
    const r = p('O 36 está ausente. Indico implante no 36 e coroa sobre implante. O 16 já tem canal e precisa de coroa.');
    expect(achado(r, 36, 'ausente')).toBeTruthy();
    expect(item(r.plano, 36, 'implante')).toBeTruthy();
    expect(achado(r, 16, 'canal')).toBeTruthy();
    expect(item(r.plano, 16, 'coroa_ceramica')).toBeTruthy();
    expect(item(r.plano, 36, 'coroa_implante')?.incerto).toBe(false);
    expect(r.plano.find((i) => i.procedimento.startsWith('endo'))).toBeFalsy();
  });

  it('13. siso e extração indicada', () => {
    const r = p('O 38 está incluso, extração indicada. O 48 também, extrair.');
    expect(item(r.plano, 38, 'exodontia_terceiro_molar')).toBeTruthy();
    expect(item(r.plano, 48, 'exodontia_terceiro_molar')).toBeTruthy();
  });

  it('14. erro comum de transcrição: "trinta seis" e "dente 1 1"', () => {
    const r = p('trinta seis com cárie oclusal. dente 1 1 com fratura incisal');
    expect(achado(r, 36, 'carie')).toBeTruthy();
    expect(achado(r, 11, 'fratura')?.faces).toEqual(['I']);
  });

  it('15. lingual vira palatina nos dentes de cima', () => {
    const r = p('Cárie na lingual do 26 e na lingual do 36.');
    expect(achado(r, 26, 'carie')?.faces).toEqual(['P']);
    expect(achado(r, 36, 'carie')?.faces).toEqual(['L']);
  });

  it('16. anamnese, tártaro e gengivite', () => {
    const r = p('Paciente hipertensa, toma losartana. Nega alergia. Muito tártaro na região inferior e gengivite. Vamos fazer raspagem e profilaxia.');
    expect(r.anamnese.join(' ')).toMatch(/hipertensa/);
    expect(achado(r, undefined, 'tartaro')).toBeTruthy();
    expect(achado(r, undefined, 'gengivite')).toBeTruthy();
    expect(item(r.plano, undefined, 'raspagem')).toBeTruthy();
    expect(item(r.plano, undefined, 'profilaxia')).toBeTruthy();
  });

  it('17. valores e datas não viram dentes', () => {
    const r = p('O orçamento fica em torno de 1200 reais, pode parcelar em 12 vezes. Volta em 15 dias. Cárie no 12.');
    const dentes = r.achados.map((a) => a.dente);
    expect(dentes).toEqual([12]);
  });

  it('18. estética: clareamento caseiro e facetas de porcelana', () => {
    const r = p('Paciente quer melhorar o sorriso. Vamos fazer clareamento caseiro e depois lente de contato no 11 e no 21.');
    expect(item(r.plano, undefined, 'clareamento_caseiro')).toBeTruthy();
    expect(item(r.plano, 11, 'faceta_porcelana')).toBeTruthy();
    expect(item(r.plano, 21, 'faceta_porcelana')).toBeTruthy();
    expect(r.plano.find((i) => i.procedimento.startsWith('restauracao'))).toBeFalsy();
  });

  it('19. "três meia" e restauração sem face fica incerta', () => {
    const r = p('Vamos restaurar o três meia.');
    const it1 = item(r.plano, 36, 'restauracao_resina_1f');
    expect(it1?.incerto).toBe(true);
  });

  it('20. sinônimo personalizado do dentista', () => {
    const r = parsearTranscricao('Fazer obturação provisória no 26? Não, vamos fazer um onlay no 26.', {
      sinonimos: [{ frase: 'onlay', chave: 'restauracao' }],
    });
    expect(r.plano.some((i) => i.dente === 26 && i.procedimento.startsWith('restauracao'))).toBe(true);
  });

  it('21. coroa e clareamento sem material dito ficam incertos', () => {
    const r = p('Vamos fazer coroa no 46. Clareamento.');
    expect(item(r.plano, 46, 'coroa_ceramica')?.incerto).toBe(true);
    expect(r.plano.find((i) => i.procedimento === 'clareamento_consultorio')?.incerto).toBe(true);
    const r2 = p('Vamos fazer coroa de cerâmica no 46. Clareamento caseiro.');
    expect(item(r2.plano, 46, 'coroa_ceramica')?.incerto).toBeFalsy();
    expect(r2.plano.find((i) => i.procedimento === 'clareamento_caseiro')?.incerto).toBeFalsy();
  });
});
