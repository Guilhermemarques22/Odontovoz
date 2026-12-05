import { expect, test } from '@playwright/test';
import { consultaDigitada, onboarding, vigiarErros } from './ajuda';

let erros: string[];
test.beforeEach(({ page }) => {
  erros = vigiarErros(page);
});
test.afterEach(() => {
  expect(erros, 'erros JS na página').toEqual([]);
});

test('ensinar uma correção corrige a consulta e fica guardada em Ajustes', async ({ page }) => {
  await onboarding(page);
  await consultaDigitada(page, 'Paciente faz uso de irmãos Jaro toda semana. O 36 tem cárie na oclusal, vamos fazer resina no 36.');

  await page.getByLabel('Como o app escreveu').fill('irmãos Jaro');
  await page.getByLabel('Como é o certo').fill('Mounjaro');
  await page.getByRole('button', { name: 'Corrigir e lembrar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'vai lembrar' })).toBeVisible();

  // a transcrição e a lista de conferência mostram a troca
  await page.getByText('Transcrição da consulta').click();
  await expect(page.getByLabel('Transcrição')).toHaveValue(/faz uso de Mounjaro toda semana/);
  await expect(page.getByText('O app corrigiu estas palavras do áudio. Confira:')).toBeVisible();

  // a correção fica guardada para as próximas consultas
  await page.goto('./#/ajustes/dicionario');
  await expect(page.getByRole('heading', { name: 'Correções da transcrição' })).toBeVisible();
  await expect(page.getByText('“irmãos Jaro” →')).toBeVisible();
});
