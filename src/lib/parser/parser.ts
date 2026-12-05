/**
 * Leitor determinístico de fala odontológica em português.
 *
 * NÃO faz diagnóstico: só organiza o que o dentista falou.
 * O que não estiver claro sai com `incerto: true` para o dentista conferir.
 */
import type { Achado, Face, ItemPlano, Material, Prioridade } from '../tipos';
import { ehDenteDeciduo, ehFDIValido, ehTerceiroMolar, grupoDente } from './dentes';
import { converterNumeros } from './numeros';
import {
  EXISTENCIA,
  FACES_ABREV_MINUSCULAS,
  FACES_PALAVRAS,
  INTENCAO_FEITO,
  INTENCAO_PLANO,
  MARCAS_ANAMNESE,
  MARCAS_QUEIXA,
  MATERIAIS,
  NEGACAO,
  PAUSAS,
  montarDicionario,
  semAcento,
  type EntradaDicionario,
  type SinonimoUsuario,
} from './dicionario';

export interface ResultadoParser {
  queixa: string;
  anamnese: string[];
  achados: Achado[];
  plano: ItemPlano[];
  feitoHoje: ItemPlano[];
  ignorados: string[];
  avisos: string[];
}

export interface OpcoesParser {
  sinonimos?: SinonimoUsuario[];
  /** gera ids; nos testes pode ser determinístico */
  gerarId?: () => string;
}

type Tipo = 'num' | 'palavra' | 'virgula';
interface Tok {
  txt: string;
  tipo: Tipo;
  valor?: number;
  dente?: number;
  faces?: Face[];
  marca?: 'plano' | 'feito' | 'existe' | 'neg' | 'pausa';
  usado?: boolean;
}

type Intencao = 'achado' | 'plano' | 'feito';
interface Evento {
  entrada: EntradaDicionario;
  frase: string;
  ini: number;
  fim: number; // exclusivo
  dentes: number[];
  faces: Set<Face>;
  intencao: Intencao;
  negado: boolean;
  denteDeduzido?: 'contexto' | 'irmao';
  incertoContexto?: boolean;
}

const NAO_DENTE_DEPOIS = new Set([
  'mil', 'reais', 'real', 'anos', 'ano', 'dias', 'dia', 'horas', 'hora', 'h', 'minutos', 'minuto', 'semanas', 'semana', 'meses',
  'mes', 'vezes', 'vez', 'por', 'x', 'parcelas', 'parcela', 'graus', 'centavos', 'pacientes', 'kg', 'quilos', 'mg', 'ml', 'porcento', 'sessoes', 'sessao',
]);
const NAO_DENTE_ANTES = new Set(['mil', 'r', 'as', 'numero', 'telefone', 'idade']);
const DEPOIS_EXISTE = new Set(['antiga', 'antigo', 'antigas', 'antigos', 'existente', 'satisfatoria', 'satisfatorio', 'integra', 'integro', 'adaptada', 'adaptado', 'boa', 'bom']);
const CONECTORES = new Set(['e', 'ou', ',', 'tambem', 'com', 'de', 'no', 'na', 'do', 'da']);
const PARTICIPIOS_ACHADO = new Set(['restaurado', 'restaurada', 'obturado', 'obturada', 'tratado endodonticamente', 'selado', 'selada', 'provisorio']);
const INFINITIVOS_PLANO = new Set(['restaurar', 'obturar', 'selar', 'extrair', 'arrancar', 'clarear', 'raspar', 'tratar o canal', 'dessensibilizar', 'tirar o dente', 'tirar esse dente', 'tirar este dente', 'remover o dente']);
const SO_MATERIAL = new Set(['resina', 'resina composta', 'amalgama', 'ionomero', 'ionomero de vidro']);

const ARCADA_SUPERIOR = new Set([1, 2, 5, 6]);

function padraoPalavras(frases: string[]): string[][] {
  return frases.map((f) => f.split(' ').filter(Boolean)).sort((a, b) => b.length - a.length);
}
const P_PLANO = padraoPalavras(INTENCAO_PLANO);
const P_FEITO = padraoPalavras(INTENCAO_FEITO);
const P_EXISTE = padraoPalavras(EXISTENCIA);
const P_NEG = padraoPalavras(NEGACAO);
const P_PAUSA = padraoPalavras(PAUSAS);
const FEITO_SET = new Set(INTENCAO_FEITO);

/** Divide o texto original em frases (pontuação ou quebra de linha). */
export function dividirFrases(texto: string): string[] {
  return texto
    .replace(/\r/g, '')
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.replace(/[^\p{L}\p{N}]/gu, '').length > 0);
}

/** Normaliza uma frase: abreviações de faces, "3.6" → 36, sem acento, minúsculas. */
export function normalizarFrase(frase: string): string {
  let s = frase;
  // M.O.D. → MOD
  s = s.replace(/\b((?:[MODVLPI]\.){2,5})/g, (m) => m.replace(/\./g, ''));
  // MOD / OD / MO (maiúsculas) → marcador de faces. Ignora textos todos em maiúsculas.
  const temMinusculas = /[a-zà-ú]{3,}/.test(s);
  if (temMinusculas) {
    s = s.replace(/\b([MODVLPI]{2,5})\b/g, (m) => ` __f${m.toLowerCase()}__ `);
  }
  // 3.6 / 3-6 → 36 (só se virar um dente válido)
  s = s.replace(/\b(\d)\s?[.\-]\s?(\d)\b/g, (m, a: string, b: string) => (ehFDIValido(parseInt(a + b, 10)) ? a + b : m));
  s = semAcento(s);
  s = s.replace(/([a-z])-([a-z])/g, '$1 $2'); // mesio-oclusal, trinta-e-seis
  s = s.replace(/[^a-z0-9_,\s]/g, ' ');
  s = s.replace(/,/g, ' , ');
  return s.replace(/\s+/g, ' ').trim();
}

function tokenizar(fraseNorm: string): Tok[] {
  const brutos = fraseNorm.split(' ').filter(Boolean);
  const conv = converterNumeros(brutos);
  // junta algarismos ditos separados: "três seis" → 36 ; "1 1" → 11
  const junt: typeof conv = [];
  for (let i = 0; i < conv.length; i++) {
    const a = conv[i];
    const b = conv[i + 1];
    if (a.algarismo && b?.algarismo && a.valor !== undefined && b.valor !== undefined) {
      const v = a.valor * 10 + b.valor;
      if (ehFDIValido(v)) {
        junt.push({ texto: `${a.texto} ${b.texto}`, valor: v });
        i++;
        continue;
      }
    }
    junt.push(a);
  }
  return junt.map((t) => {
    if (t.texto === ',') return { txt: ',', tipo: 'virgula' as const };
    if (t.valor !== undefined) return { txt: t.texto, tipo: 'num' as const, valor: t.valor };
    return { txt: t.texto, tipo: 'palavra' as const };
  });
}

function casa(toks: Tok[], i: number, padrao: string[], permitirUsado = false): boolean {
  for (let k = 0; k < padrao.length; k++) {
    const t = toks[i + k];
    if (!t || t.tipo !== 'palavra' || t.txt !== padrao[k]) return false;
    if (t.usado && !permitirUsado) return false;
  }
  return true;
}

function contemFrase(norm: string, marcas: string[]): boolean {
  const s = ` ${norm.replace(/ , /g, ' ')} `;
  return marcas.some((m) => s.includes(` ${m} `));
}

function corrigirFace(f: Face, dente?: number): Face {
  if (!dente) return f;
  const sup = ARCADA_SUPERIOR.has(Math.floor(dente / 10));
  if (sup && f === 'L') return 'P';
  if (!sup && f === 'P') return 'L';
  const u = dente % 10;
  const anterior = ehDenteDeciduo(dente) ? u <= 3 : u <= 3;
  if (anterior && f === 'O') return 'I';
  if (!anterior && f === 'I') return 'O';
  return f;
}

function ordenarFaces(fs: Iterable<Face>): Face[] {
  const ordem: Face[] = ['M', 'O', 'I', 'D', 'V', 'L', 'P'];
  return [...new Set(fs)].sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b));
}

function prioridadePara(proc: string, urgente: boolean): Prioridade {
  if (urgente) return 'alta';
  if (/^(endo_|retratamento|exodontia|pulpotomia|urgencia)/.test(proc)) return 'alta';
  if (/^(profilaxia|aplicacao_fluor|selante|clareamento|faceta|ortodontia|avaliacao|radiografia|ajuste_oclusal)/.test(proc)) return 'baixa';
  return 'media';
}

interface Resolvido {
  procedimento: string;
  incerto?: string;
}

function janela(toks: Tok[], ini: number, fim: number, raio = 5): Set<string> {
  const s = new Set<string>();
  for (let i = Math.max(0, ini - raio); i < Math.min(toks.length, fim + raio); i++) s.add(toks[i].txt);
  return s;
}

function resolverProcedimento(ev: Evento, dente: number | undefined, nFaces: number, toks: Tok[]): Resolvido {
  const w = janela(toks, ev.ini, ev.fim);
  const g = ev.entrada.procedimento!;
  switch (g) {
    case 'restauracao': {
      let mat: Material | undefined;
      for (const t of w) if (MATERIAIS[t] && MATERIAIS[t] !== 'porcelana') mat = MATERIAIS[t];
      if (mat === 'amalgama') return { procedimento: 'restauracao_amalgama' };
      if (mat === 'ionomero') return { procedimento: 'restauracao_ionomero' };
      if (nFaces === 0) return { procedimento: 'restauracao_resina_1f', incerto: 'faces não informadas (o valor pode mudar)' };
      if (nFaces === 1) return { procedimento: 'restauracao_resina_1f' };
      if (nFaces === 2) return { procedimento: 'restauracao_resina_2f' };
      return { procedimento: 'restauracao_resina_3f' };
    }
    case 'endo': {
      if (!dente) return { procedimento: 'endo_molar', incerto: 'dente não informado' };
      const gr = grupoDente(dente);
      const proc = gr === 'anterior' ? 'endo_anterior' : gr === 'premolar' ? 'endo_premolar' : 'endo_molar';
      if (ehDenteDeciduo(dente)) return { procedimento: proc, incerto: 'dente de leite: confira se é pulpotomia ou pulpectomia' };
      return { procedimento: proc };
    }
    case 'extracao':
      if (dente && ehDenteDeciduo(dente)) return { procedimento: 'exodontia_deciduo' };
      if ((dente && ehTerceiroMolar(dente)) || w.has('siso')) return { procedimento: 'exodontia_terceiro_molar' };
      return { procedimento: 'exodontia_simples' };
    case 'coroa':
      if (w.has('provisoria') || w.has('provisorio')) return { procedimento: 'coroa_provisoria' };
      if (w.has('implante')) return { procedimento: 'coroa_implante' };
      if (w.has('ceramica') || w.has('porcelana') || w.has('zirconia')) return { procedimento: 'coroa_ceramica' };
      return { procedimento: 'coroa_ceramica', incerto: 'material da coroa não informado' };
    case 'radiografia':
      return { procedimento: w.has('panoramica') ? 'radiografia_panoramica' : 'radiografia_periapical' };
    case 'clareamento':
      if (w.has('caseiro') || w.has('casa') || w.has('moldeira')) return { procedimento: 'clareamento_caseiro' };
      if (w.has('consultorio')) return { procedimento: 'clareamento_consultorio' };
      return { procedimento: 'clareamento_consultorio', incerto: 'tipo de clareamento não informado (caseiro ou no consultório)' };
    case 'faceta':
      if (w.has('porcelana') || w.has('ceramica') || w.has('lente') || w.has('lentes')) return { procedimento: 'faceta_porcelana' };
      if (w.has('resina')) return { procedimento: 'faceta_resina' };
      return { procedimento: 'faceta_resina', incerto: 'material da faceta não informado' };
    case 'fluor':
      return { procedimento: 'aplicacao_fluor' };
    case 'pino':
      return { procedimento: 'nucleo_pino' };
    case 'ortodontia':
      return { procedimento: w.has('instalar') || w.has('instalacao') || w.has('colocar') ? 'ortodontia_instalacao' : 'ortodontia_avaliacao' };
    default:
      return { procedimento: g };
  }
}

export function parsearTranscricao(texto: string, opcoes: OpcoesParser = {}): ResultadoParser {
  const dic = montarDicionario(opcoes.sinonimos);
  const novoId = opcoes.gerarId ?? (() => crypto.randomUUID());
  const padroesEventos = dic
    .flatMap((e) => e.frases.map((f) => ({ e, frase: f, p: f.split(' ').filter(Boolean) })))
    .sort((a, b) => b.p.length - a.p.length);

  const res: ResultadoParser = { queixa: '', anamnese: [], achados: [], plano: [], feitoHoje: [], ignorados: [], avisos: [] };
  let contexto: { dentes: number[]; soDente: boolean } | undefined;

  for (const original of dividirFrases(texto)) {
    const norm = normalizarFrase(original);
    const toks = tokenizar(norm);
    const trecho = original.length > 160 ? original.slice(0, 157) + '…' : original;

    // 1) eventos (frases do dicionário), da mais longa para a mais curta
    const eventos: Evento[] = [];
    for (let i = 0; i < toks.length; i++) {
      if (toks[i].usado) continue;
      for (const pe of padroesEventos) {
        if (casa(toks, i, pe.p)) {
          for (let k = 0; k < pe.p.length; k++) toks[i + k].usado = true;
          eventos.push({ entrada: pe.e, frase: pe.frase, ini: i, fim: i + pe.p.length, dentes: [], faces: new Set(), intencao: 'achado', negado: false });
          break;
        }
      }
    }
    eventos.sort((a, b) => a.ini - b.ini);

    // 2) marcas (intenção, negação, pausas, existência) nos tokens livres
    const marcar = (padroes: string[][], marca: Tok['marca']) => {
      for (let i = 0; i < toks.length; i++) {
        if (toks[i].usado) continue;
        for (const p of padroes) {
          if (casa(toks, i, p)) {
            for (let k = 0; k < p.length; k++) {
              toks[i + k].marca = marca;
              toks[i + k].usado = true;
            }
            break;
          }
        }
      }
    };
    marcar(P_FEITO, 'feito');
    marcar(P_PLANO, 'plano');
    marcar(P_NEG, 'neg');
    marcar(P_PAUSA, 'pausa');
    marcar(P_EXISTE, 'existe');

    // 3) dentes e faces
    const posDentes: number[] = [];
    const posFaces: number[] = [];
    toks.forEach((t, i) => {
      if (t.tipo === 'num' && t.valor !== undefined) {
        const prox = toks[i + 1]?.txt;
        const ant = toks[i - 1]?.txt;
        const excluido = (prox && NAO_DENTE_DEPOIS.has(prox)) || (ant && NAO_DENTE_ANTES.has(ant));
        if (ehFDIValido(t.valor) && !excluido) {
          t.dente = t.valor;
          posDentes.push(i);
        } else if (ant === 'dente' || ant === 'elemento') {
          res.avisos.push(`Número de dente não reconhecido: "${t.txt}" em "${trecho}"`);
        }
      } else if (t.tipo === 'palavra' && !t.usado) {
        let fs: Face[] | undefined;
        const m = /^__f([modvlpi]+)__$/.exec(t.txt);
        if (m) fs = m[1].toUpperCase().split('') as Face[];
        else if (FACES_ABREV_MINUSCULAS.has(t.txt)) fs = t.txt.toUpperCase().split('') as Face[];
        else if (FACES_PALAVRAS[t.txt]) fs = [FACES_PALAVRAS[t.txt] as Face];
        if (fs) {
          t.faces = fs;
          posFaces.push(i);
        }
      }
    });

    // 4) junta eventos iguais vizinhos ("restauração de resina") e descarta material solto ("faceta de resina")
    const evs: Evento[] = [];
    for (const ev of eventos) {
      const ant = evs[evs.length - 1];
      const entre = ant ? toks.slice(ant.fim, ev.ini) : [];
      const semDenteEntre = entre.every((t) => t.dente === undefined && t.tipo !== 'virgula');
      if (ant && semDenteEntre && entre.length <= 3) {
        if (ant.entrada.chave === ev.entrada.chave) {
          ant.fim = ev.fim;
          continue;
        }
        const qualificavel = ['faceta', 'coroa', 'selante', 'pino', 'troca_restauracao', 'coroa_implante'].includes(ant.entrada.chave);
        const semIntencaoEntre = entre.every((t) => !t.marca || t.marca === 'existe');
        if (ev.entrada.chave === 'restauracao' && SO_MATERIAL.has(ev.frase) && qualificavel && semIntencaoEntre) continue;
      }
      evs.push(ev);
    }

    // 5) negação e intenção
    for (const ev of evs) {
      for (let k = ev.ini - 1; k >= Math.max(0, ev.ini - 3); k--) {
        const t = toks[k];
        if (t.tipo === 'virgula' || t.marca === 'pausa') break;
        if (t.marca === 'neg') ev.negado = true;
      }
      const e = ev.entrada;
      if (!e.procedimento) {
        ev.intencao = 'achado';
        continue;
      }
      if (!e.condicao) ev.intencao = 'plano';
      if (FEITO_SET.has(ev.frase)) {
        ev.intencao = 'feito';
        continue;
      }
      let achou: Intencao | undefined;
      // olhar para trás
      for (let k = ev.ini - 1; k >= Math.max(0, ev.ini - 9); k--) {
        const t = toks[k];
        if (t.tipo === 'virgula' || t.marca === 'pausa') break;
        if (t.marca === 'existe') { if (e.condicao) achou = 'achado'; break; }
        if (t.marca === 'feito') { achou = 'feito'; break; }
        if (t.marca === 'plano') { achou = 'plano'; break; }
      }
      // olhar para frente ("extração indicada", "resina a fazer")
      if (!achou) {
        for (let k = ev.fim; k < Math.min(toks.length, ev.fim + 3); k++) {
          const t = toks[k];
          if (t.tipo === 'virgula' || t.marca === 'pausa' || t.txt === 'e' || t.marca === 'existe') break;
          if (t.marca === 'feito') { achou = 'feito'; break; }
          if (t.marca === 'plano') { achou = 'plano'; break; }
          if (t.dente !== undefined) continue;
        }
      }
      const depois = toks[ev.fim]?.txt;
      if (depois && DEPOIS_EXISTE.has(depois) && e.condicao) achou = 'achado';
      if (!achou && PARTICIPIOS_ACHADO.has(ev.frase)) achou = 'achado';
      if (!achou && INFINITIVOS_PLANO.has(ev.frase)) achou = 'plano';
      if (!achou) achou = e.sempreIntencao || !e.condicao ? 'plano' : 'achado';
      ev.intencao = achou;
    }

    // 6) liga cada dente ao evento mais próximo (vírgulas e pausas "afastam")
    const precisaDente = (ev: Evento) => !ev.entrada.global;
    const distancia = (a: number, ev: Evento) => {
      const [x, y] = a < ev.ini ? [a, ev.ini] : [ev.fim - 1, a];
      let d = a < ev.ini ? ev.ini - a : a - (ev.fim - 1);
      for (let k = x + 1; k < y; k++) if (toks[k].tipo === 'virgula' || toks[k].marca === 'pausa') d += 4;
      return d;
    };
    const comDente = evs.filter(precisaDente);
    for (const p of posDentes) {
      let melhor: Evento | undefined;
      let md = Infinity;
      for (const ev of comDente) {
        const d = distancia(p, ev);
        // empate: prefere o evento que vem antes do dente ("cárie no 36")
        if (d < md || (d === md && melhor && ev.ini < p && melhor.ini > p)) {
          md = d;
          melhor = ev;
        }
      }
      if (melhor) melhor.dentes.push(toks[p].dente!);
    }
    const comFace = evs.filter((ev) => ev.entrada.usaFace);
    for (const p of posFaces) {
      let melhor: Evento | undefined;
      let md = Infinity;
      for (const ev of comFace) {
        const d = distancia(p, ev);
        if (d < md) {
          md = d;
          melhor = ev;
        }
      }
      if (melhor) toks[p].faces!.forEach((f) => melhor!.faces.add(f));
    }

    // 7) eventos sem dente: pega do vizinho ligado por "e" / "," ou do contexto
    const soConectores = (a: number, b: number) =>
      toks.slice(a, b).every((t) => CONECTORES.has(t.txt) || t.marca === 'existe' || t.dente !== undefined || t.faces !== undefined);
    for (let i = 0; i < comDente.length; i++) {
      const ev = comDente[i];
      if (ev.dentes.length) continue;
      const prox = comDente[i + 1];
      const ant = comDente[i - 1];
      if (prox && prox.dentes.length && soConectores(ev.fim, prox.ini)) {
        ev.dentes = [...prox.dentes];
        ev.denteDeduzido = 'irmao';
        if (!ev.faces.size && ev.entrada.usaFace && prox.entrada.usaFace) prox.faces.forEach((f) => ev.faces.add(f));
      } else if (ant && ant.dentes.length && soConectores(ant.fim, ev.ini)) {
        ev.dentes = [...ant.dentes];
        ev.denteDeduzido = 'irmao';
      }
    }
    const dentesDaFrase = [...new Set(posDentes.map((p) => toks[p].dente!))];
    for (const ev of comDente) {
      if (ev.dentes.length || ev.negado) continue;
      if (dentesDaFrase.length) {
        // "o 16 já tem canal e precisa de coroa": usa o dente do evento anterior na mesma frase
        const anteriores = comDente.filter((o) => o !== ev && o.dentes.length && !o.denteDeduzido);
        const ref = [...anteriores].reverse().find((o) => o.ini < ev.ini) ?? anteriores[0];
        if (ref) {
          ev.dentes = [...ref.dentes];
          ev.denteDeduzido = dentesDaFrase.length === 1 ? 'irmao' : 'contexto';
          ev.incertoContexto = dentesDaFrase.length > 1;
        }
        continue;
      }
      if (contexto) {
        ev.dentes = [...contexto.dentes];
        ev.denteDeduzido = 'contexto';
        ev.incertoContexto = !contexto.soDente;
      }
    }

    // 8) gera achados / plano / feito
    const urgente = contemFrase(norm, ['urgente', 'urgencia', 'prioridade', 'com dor', 'dor forte', 'primeiro']);
    let relevante = false;
    for (const ev of evs) {
      relevante = true;
      if (ev.negado) continue;
      const e = ev.entrada;
      const dentes: (number | undefined)[] = ev.dentes.length && !e.global ? [...new Set(ev.dentes)] : [undefined];
      for (const dente of dentes) {
        const faces = ordenarFaces([...ev.faces].map((f) => corrigirFace(f, dente)));
        let motivo: string | undefined;
        if (!e.global && dente === undefined) motivo = 'dente não informado';
        else if (ev.denteDeduzido === 'contexto' && ev.incertoContexto) motivo = 'dente deduzido pela frase anterior';

        if (ev.intencao === 'achado' && e.condicao) {
          res.achados.push({
            id: novoId(),
            dente,
            faces,
            condicao: e.condicao,
            material: materialPerto(toks, ev),
            incerto: !!motivo,
            motivoIncerto: motivo,
            trecho,
            origem: 'parser',
          });
        } else if (e.procedimento) {
          const r = resolverProcedimento(ev, dente, faces.length, toks);
          const m = motivo ?? r.incerto;
          const item: ItemPlano = {
            id: novoId(),
            procedimento: r.procedimento,
            dente: r.procedimento === 'radiografia_panoramica' ? undefined : dente,
            faces,
            prioridade: prioridadePara(r.procedimento, urgente),
            incerto: !!m,
            motivoIncerto: m,
            trecho,
            origem: 'parser',
          };
          if (r.procedimento === 'radiografia_periapical' && dente === undefined) {
            item.incerto = true;
            item.motivoIncerto = 'dente da radiografia não informado';
          }
          (ev.intencao === 'feito' ? res.feitoHoje : res.plano).push(item);
        }
      }
    }

    // contexto para a próxima frase
    const dentesFrase = posDentes.map((p) => toks[p].dente!);
    if (dentesFrase.length) {
      const ultimoComDente = [...comDente].reverse().find((ev) => ev.dentes.length && !ev.denteDeduzido);
      contexto = { dentes: ultimoComDente ? ultimoComDente.dentes : dentesFrase, soDente: evs.length === 0 };
      relevante = true;
    } else if (evs.length === 0) {
      contexto = contexto && contexto.soDente ? undefined : contexto;
    }

    // queixa e anamnese
    if (!res.queixa && contemFrase(norm, MARCAS_QUEIXA)) {
      res.queixa = original.trim();
      relevante = true;
    } else if (contemFrase(norm, MARCAS_ANAMNESE)) {
      res.anamnese.push(original.trim());
      relevante = true;
    }
    if (!relevante) res.ignorados.push(original.trim());
  }

  res.achados = mesclarAchados(res.achados);
  // restauração planejada sem faces: usa as faces do achado do mesmo dente ("cárie MOD… restaurar")
  for (const lista of [res.plano, res.feitoHoje]) {
    for (const it of lista) {
      if (it.faces.length || it.dente === undefined || !/^(restauracao|troca_restauracao|selante)/.test(it.procedimento)) continue;
      const a = res.achados.find((x) => x.dente === it.dente && x.faces.length && ['carie', 'fratura', 'restauracao', 'mancha_branca'].includes(x.condicao));
      if (a) it.faces = [...a.faces];
    }
  }
  res.plano = mesclarItens(res.plano);
  res.feitoHoje = mesclarItens(res.feitoHoje);
  return res;
}

function materialPerto(toks: Tok[], ev: Evento): Material | undefined {
  if (ev.entrada.condicao !== 'restauracao') return undefined;
  for (const t of janela(toks, ev.ini, ev.fim, 4)) if (MATERIAIS[t]) return MATERIAIS[t];
  return undefined;
}

function mesclarAchados(lista: Achado[]): Achado[] {
  const out: Achado[] = [];
  for (const a of lista) {
    const igual = out.find((o) => o.dente === a.dente && o.condicao === a.condicao && a.dente !== undefined);
    const igualGlobal = out.find((o) => o.dente === undefined && a.dente === undefined && o.condicao === a.condicao);
    const alvo = igual ?? igualGlobal;
    if (alvo) {
      alvo.faces = ordenarFaces([...alvo.faces, ...a.faces]);
      alvo.incerto = alvo.incerto && a.incerto;
      if (!alvo.incerto) alvo.motivoIncerto = undefined;
      alvo.material ??= a.material;
    } else out.push(a);
  }
  return out;
}

function mesclarItens(lista: ItemPlano[]): ItemPlano[] {
  const out: ItemPlano[] = [];
  for (const it of lista) {
    const alvo = out.find((o) => o.procedimento === it.procedimento && o.dente === it.dente);
    if (alvo) {
      alvo.faces = ordenarFaces([...alvo.faces, ...it.faces]);
      alvo.incerto = alvo.incerto && it.incerto;
      if (!alvo.incerto) alvo.motivoIncerto = undefined;
      if (it.prioridade === 'alta') alvo.prioridade = 'alta';
    } else out.push(it);
  }
  // se a restauração ganhou faces na mesclagem, ajusta a variante
  for (const it of out) {
    if (/^restauracao_resina_\df$/.test(it.procedimento) && it.faces.length > 0) {
      const n = it.faces.length;
      it.procedimento = n >= 3 ? 'restauracao_resina_3f' : n === 2 ? 'restauracao_resina_2f' : 'restauracao_resina_1f';
      if (it.motivoIncerto?.startsWith('faces')) {
        it.incerto = false;
        it.motivoIncerto = undefined;
      }
    }
  }
  return out;
}
