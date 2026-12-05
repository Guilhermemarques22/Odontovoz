import { expect, type Page } from '@playwright/test';

export const CLINICA = { nome: 'Clínica Sorriso Teste', dentista: 'Dra. Ana Lima', whatsapp: '(11) 98888-7777' };
export const PIN = '4821';

/** Falha o teste se a página lançar algum erro JS não tratado. */
export function vigiarErros(page: Page): string[] {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  return erros;
}

export async function onboarding(page: Page, opts: { demo?: boolean } = {}) {
  await page.goto('./');
  await page.getByLabel('Nome da clínica').fill(CLINICA.nome);
  await page.getByLabel('Nome do(a) dentista').fill(CLINICA.dentista);
  await page.getByLabel('WhatsApp da clínica (com DDD)').fill(CLINICA.whatsapp);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('PIN (4 a 6 números)').fill(PIN);
  await page.getByLabel('Repita o PIN').fill(PIN);
  if (opts.demo) await page.getByLabel(/Carregar pacientes de demonstração/).check();
  await page.getByRole('button', { name: 'Começar a usar' }).click();
  await expect(page.getByText('Este mês')).toBeVisible({ timeout: 30_000 });
}

export async function novaConsulta(page: Page) {
  const home = page.getByRole('link', { name: /Nova consulta Grave/ }).or(page.getByRole('button', { name: /Nova consulta Grave/ }));
  if (await home.first().isVisible()) await home.first().click();
  else await page.getByRole('button', { name: 'Nova consulta', exact: true }).click();
  await expect(page).toHaveURL(/consulta\/nova/);
}

export async function bloquear(page: Page) {
  const b = page.getByRole('button', { name: 'Bloquear o app' }).or(page.getByRole('button', { name: 'Bloquear agora' }));
  await b.filter({ visible: true }).first().click();
}

export async function digitarPin(page: Page, pin: string) {
  for (const d of pin) await page.getByRole('button', { name: d, exact: true }).click();
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function semOverflowHorizontal(page: Page) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(r.sw).toBeLessThanOrEqual(r.iw + 1);
}

export const PACIENTE = { nome: 'Joana Silveira Matos', tel: '(21) 99876-5432', telDigitos: '21998765432', nascimento: '1990-06-15' };

export const TEXTO_CONSULTA =
  'Paciente veio com dor ao mastigar do lado esquerdo. Nega alergia. O trinta e seis tem cárie profunda na oclusal e distal. ' +
  'Vamos fazer tratamento de canal no trinta e seis e depois coroa. O quarenta e seis com cárie na oclusal, fazer resina no quarenta e seis. Profilaxia.';

/** Cadastra o paciente e digita a consulta; termina na tela de revisão. */
export async function consultaDigitada(page: Page, texto = TEXTO_CONSULTA, pac: { nome: string; tel: string; nascimento: string } = PACIENTE) {
  await novaConsulta(page);
  await page.getByRole('button', { name: 'Cadastrar novo paciente' }).click();
  await page.getByLabel('Nome completo').fill(pac.nome);
  await page.getByLabel('WhatsApp (com DDD)').fill(pac.tel);
  await page.getByLabel('Data de nascimento').fill(pac.nascimento);
  await page.getByRole('button', { name: 'Salvar paciente' }).click();
  await page.getByText('O paciente (ou responsável) autorizou a gravação').click();
  await page.getByRole('button', { name: /Digitar ou colar/ }).click();
  await page.getByLabel('Texto da consulta').fill(texto);
  await page.getByRole('button', { name: 'Organizar prontuário' }).click();
  await expect(page.getByRole('heading', { name: 'Revisão do prontuário' })).toBeVisible();
}

export async function confirmarIncertos(page: Page) {
  const b = page.getByRole('button', { name: 'Está certo' });
  while ((await b.count()) > 0) await b.first().click();
}
