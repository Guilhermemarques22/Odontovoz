import type { ProcedimentoPreco } from './tipos';

type Base = Omit<ProcedimentoPreco, 'preco'>;
const p = (
  id: string,
  categoria: string,
  nome: string,
  nomeSimples: string,
  explicacao: string,
  porDente = true,
): Base => ({ id, categoria, nome, nomeSimples, explicacao, porDente });

/**
 * Catálogo inicial (~40 procedimentos comuns). Os preços começam vazios:
 * o dentista preenche em Configurações > Tabela de preços.
 * As explicações são em linguagem simples, para a página do paciente.
 */
export const CATALOGO: Base[] = [
  p('avaliacao', 'Clínica geral', 'Consulta de avaliação', 'Consulta de avaliação', 'Uma consulta para olhar toda a boca com calma e planejar o tratamento.', false),
  p('urgencia', 'Clínica geral', 'Atendimento de urgência', 'Atendimento de urgência', 'Atendimento para aliviar dor ou resolver um problema que não pode esperar.', false),
  p('radiografia_periapical', 'Diagnóstico', 'Radiografia periapical', 'Raio-X do dente', 'Uma foto de raio-X pequena, que mostra o dente inteiro, inclusive a raiz.'),
  p('radiografia_panoramica', 'Diagnóstico', 'Radiografia panorâmica', 'Raio-X da boca toda', 'Um raio-X que mostra todos os dentes e os ossos da boca numa imagem só.', false),
  p('profilaxia', 'Prevenção', 'Profilaxia', 'Limpeza profissional', 'Limpeza feita no consultório que tira a placa e deixa os dentes lisos e polidos.', false),
  p('raspagem', 'Gengiva', 'Raspagem supragengival', 'Remoção de tártaro', 'Tiramos o tártaro (a placa endurecida) que a escova não consegue remover.', false),
  p('raspagem_subgengival', 'Gengiva', 'Raspagem subgengival (por sextante)', 'Limpeza profunda da gengiva', 'Limpeza por baixo da gengiva, para tratar a inflamação e evitar que o osso seja perdido.', false),
  p('aplicacao_fluor', 'Prevenção', 'Aplicação tópica de flúor', 'Aplicação de flúor', 'Passamos flúor nos dentes para deixar o esmalte mais forte contra a cárie.', false),
  p('selante', 'Prevenção', 'Selante de fóssulas e fissuras', 'Selante', 'Fechamos os sulquinhos do dente com uma camada fina, para a sujeira e a cárie não entrarem.'),
  p('restauracao_resina_1f', 'Dentística', 'Restauração em resina (1 face)', 'Restauração', 'Removemos a parte com cárie e fechamos com resina da cor do dente.'),
  p('restauracao_resina_2f', 'Dentística', 'Restauração em resina (2 faces)', 'Restauração', 'Removemos a parte com cárie e reconstruímos o dente com resina da cor do dente.'),
  p('restauracao_resina_3f', 'Dentística', 'Restauração em resina (3 ou mais faces)', 'Restauração maior', 'Reconstruímos uma parte grande do dente com resina da cor do dente.'),
  p('restauracao_amalgama', 'Dentística', 'Restauração em amálgama', 'Restauração prateada', 'Removemos a cárie e fechamos o dente com um material metálico resistente.'),
  p('restauracao_ionomero', 'Dentística', 'Restauração em ionômero de vidro', 'Restauração com material que solta flúor', 'Fechamos o dente com um material que libera flúor e protege contra novas cáries. Muito usado em crianças.'),
  p('troca_restauracao', 'Dentística', 'Substituição de restauração', 'Troca de restauração', 'Trocamos uma restauração antiga ou desgastada por uma nova.'),
  p('faceta_resina', 'Estética', 'Faceta em resina', 'Faceta em resina', 'Uma camada de resina na frente do dente para melhorar cor e formato.'),
  p('faceta_porcelana', 'Estética', 'Faceta/lente de porcelana', 'Lente de contato dental', 'Uma lâmina fina de porcelana colada na frente do dente para melhorar cor e formato.'),
  p('clareamento_consultorio', 'Estética', 'Clareamento em consultório', 'Clareamento no consultório', 'Deixamos os dentes mais brancos com um gel aplicado aqui no consultório.', false),
  p('clareamento_caseiro', 'Estética', 'Clareamento caseiro (moldeira)', 'Clareamento em casa', 'Você usa em casa uma moldeira com gel clareador, com nosso acompanhamento.', false),
  p('endo_anterior', 'Endodontia', 'Tratamento de canal (dente anterior)', 'Tratamento de canal', 'Limpamos a parte de dentro do dente (o "nervo") e fechamos, para tirar a dor e salvar o dente.'),
  p('endo_premolar', 'Endodontia', 'Tratamento de canal (pré-molar)', 'Tratamento de canal', 'Limpamos a parte de dentro do dente (o "nervo") e fechamos, para tirar a dor e salvar o dente.'),
  p('endo_molar', 'Endodontia', 'Tratamento de canal (molar)', 'Tratamento de canal', 'Limpamos a parte de dentro do dente (o "nervo") e fechamos, para tirar a dor e salvar o dente.'),
  p('retratamento_endo', 'Endodontia', 'Retratamento de canal', 'Refazer o canal', 'Refazemos um tratamento de canal antigo que voltou a dar problema.'),
  p('pulpotomia', 'Odontopediatria', 'Pulpotomia', 'Tratamento do nervo do dente de leite', 'Tratamos a parte de dentro do dente de leite para ele ficar na boca até a hora certa de cair.'),
  p('nucleo_pino', 'Prótese', 'Núcleo/pino intrarradicular', 'Pino', 'Colocamos um pino dentro da raiz para dar firmeza ao dente antes da coroa.'),
  p('coroa_provisoria', 'Prótese', 'Coroa provisória', 'Coroa provisória', 'Uma "capa" temporária que protege o dente enquanto a definitiva fica pronta.'),
  p('coroa_ceramica', 'Prótese', 'Coroa de cerâmica/porcelana', 'Coroa (capa do dente)', 'Uma "capa" feita sob medida que cobre e protege um dente muito destruído ou com canal.'),
  p('protese_parcial', 'Prótese', 'Prótese parcial removível', 'Prótese removível', 'Uma peça que você tira e coloca e que repõe alguns dentes que faltam.', false),
  p('protese_total', 'Prótese', 'Prótese total (dentadura)', 'Dentadura', 'Uma peça que repõe todos os dentes de cima ou de baixo.', false),
  p('implante', 'Implante', 'Implante dentário', 'Implante', 'Colocamos um "parafuso" no osso, que funciona como a raiz de um dente novo.'),
  p('coroa_implante', 'Implante', 'Coroa sobre implante', 'Dente sobre o implante', 'O dente que fica por cima do implante, feito sob medida.'),
  p('exodontia_simples', 'Cirurgia', 'Extração simples', 'Extração', 'Retiramos o dente com anestesia, de forma cuidadosa.'),
  p('exodontia_terceiro_molar', 'Cirurgia', 'Extração de siso', 'Extração do siso', 'Retiramos o dente do siso com anestesia, de forma cuidadosa.'),
  p('exodontia_deciduo', 'Odontopediatria', 'Extração de dente de leite', 'Extração do dente de leite', 'Retiramos o dente de leite com anestesia, com todo o cuidado com a criança.'),
  p('mantenedor_espaco', 'Odontopediatria', 'Mantenedor de espaço', 'Mantenedor de espaço', 'Um aparelhinho que guarda o lugar do dente permanente que ainda vai nascer.', false),
  p('frenectomia', 'Cirurgia', 'Frenectomia', 'Cirurgia do "freio"', 'Uma pequena cirurgia na pele que liga o lábio ou a língua à gengiva.', false),
  p('gengivoplastia', 'Gengiva', 'Gengivoplastia', 'Ajuste da gengiva', 'Ajustamos o contorno da gengiva para melhorar a saúde e a estética do sorriso.', false),
  p('placa_bruxismo', 'Clínica geral', 'Placa miorrelaxante (bruxismo)', 'Placa para ranger os dentes', 'Uma placa para usar à noite que protege os dentes de quem range ou aperta.', false),
  p('ajuste_oclusal', 'Clínica geral', 'Ajuste oclusal', 'Ajuste da mordida', 'Pequenos desgastes para os dentes se encaixarem melhor ao morder.', false),
  p('dessensibilizacao', 'Clínica geral', 'Tratamento de sensibilidade', 'Tratamento para sensibilidade', 'Aplicamos um produto que diminui a sensibilidade ao frio e ao doce.'),
  p('ortodontia_avaliacao', 'Ortodontia', 'Documentação/avaliação ortodôntica', 'Avaliação para aparelho', 'Exames e fotos para planejar o aparelho para alinhar os dentes.', false),
  p('ortodontia_instalacao', 'Ortodontia', 'Instalação de aparelho fixo', 'Colocação do aparelho', 'Colamos o aparelho que vai alinhar os dentes aos poucos.', false),
];

export const CATALOGO_POR_ID: Record<string, Base> = Object.fromEntries(CATALOGO.map((c) => [c.id, c]));

export function nomeProcedimento(id: string): string {
  return CATALOGO_POR_ID[id]?.nome ?? id;
}

/** Tabela de preços inicial (sem preços). */
export function tabelaInicial(): ProcedimentoPreco[] {
  return CATALOGO.map((c) => ({ ...c, preco: 0 }));
}
