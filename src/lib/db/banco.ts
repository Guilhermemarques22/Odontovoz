import Dexie, { type Table } from 'dexie';
import type { Cifrado } from '../crypto/cofre';

/** Linha gravada: campos de índice em claro + o resto criptografado em `enc`. */
export interface Linha {
  id: string;
  enc: Cifrado;
  [indice: string]: unknown;
}

export interface Meta {
  chave: string;
  valor: unknown;
}

export class BancoOdontoVoz extends Dexie {
  meta!: Table<Meta, string>;
  pacientes!: Table<Linha, string>;
  consultas!: Table<Linha, string>;
  orcamentos!: Table<Linha, string>;
  contatos!: Table<Linha, string>;
  fotos!: Table<Linha, string>;

  constructor(nome = 'odontovoz') {
    super(nome);
    // contatos e fotos são do Modelo 2, mas já ficam no esquema para evitar migração depois.
    this.version(1).stores({
      meta: 'chave',
      pacientes: 'id, criadoEm',
      consultas: 'id, pacienteId, data, status',
      orcamentos: 'id, pacienteId, consultaId, etapa, criadoEm, atualizadoEm',
      contatos: 'id, orcamentoId, pacienteId, quando, feito',
      fotos: 'id, pacienteId',
    });
  }
}

export let db = new BancoOdontoVoz();

/** Usado nos testes para trocar o banco. */
export function usarBanco(novo: BancoOdontoVoz) {
  db = novo;
}
