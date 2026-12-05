import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from './banco';
import { bloquear, criarCofre, desbloquear, estaDesbloqueado, trocarPin } from './sessao';
import { pacientes } from './repositorio';

describe('banco local criptografado', () => {
  it('grava criptografado, exige PIN e troca de PIN', async () => {
    await criarCofre('1234', 1000);
    await pacientes.salvar({ id: 'a', nome: 'João Pereira', whatsapp: '11999990000', criadoEm: 1 });

    // o que está gravado não contém o nome em claro
    const bruto = await db.pacientes.get('a');
    const bytes = new Uint8Array(bruto!.enc.ct);
    expect(new TextDecoder().decode(bytes)).not.toContain('João');
    expect(JSON.stringify(bruto)).not.toContain('Pereira');

    bloquear();
    expect(estaDesbloqueado()).toBe(false);
    await expect(pacientes.obter('a')).rejects.toThrow(/bloqueado/);
    expect(await desbloquear('0000')).toBe(false);
    expect(await desbloquear('1234')).toBe(true);
    expect((await pacientes.obter('a'))?.nome).toBe('João Pereira');

    expect(await trocarPin('1234', '987654')).toBe(true);
    bloquear();
    expect(await desbloquear('1234')).toBe(false);
    expect(await desbloquear('987654')).toBe(true);
    expect((await pacientes.todos())[0].nome).toBe('João Pereira');
  });
});

describe('backup', () => {
  it('exporta e importa com senha própria', async () => {
    const { gerarBackup, restaurarBackup } = await import('../backup');
    const blob = await gerarBackup('senha-do-backup');
    const texto = await blob.text();
    expect(texto).not.toContain('João');
    await pacientes.excluir('a');
    await expect(restaurarBackup(blob, 'errada')).rejects.toThrow(/incorreta/);
    const r = await restaurarBackup(blob, 'senha-do-backup');
    expect(r.pacientes).toBe(1);
    expect((await pacientes.obter('a'))?.nome).toBe('João Pereira');
  }, 30000);
});
