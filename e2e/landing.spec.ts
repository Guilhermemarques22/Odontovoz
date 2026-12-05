import { expect, test } from '@playwright/test';
import { semOverflowHorizontal, vigiarErros } from './ajuda';

let erros: string[];
test.beforeEach(async ({ page, context }) => {
  await context.route('https://wa.me/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>wa.me</title>' }));
  erros = vigiarErros(page);
  page.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
});
test.afterEach(() => expect(erros, 'erros no console').toEqual([]));

test('página de venda: textos, calculadora e vagas', async ({ page }) => {
  await page.goto('/odontovoz/');
  await expect(page).toHaveTitle('Oclusia — Feche o orçamento que ia esfriar');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Feche o orçamento que');
  await semOverflowHorizontal(page);
  await expect(page.locator('#calc-mes')).toHaveText('R$ 3.000');
  await page.locator('#calc-ticket').fill('2000');
  await page.locator('#calc-extra').fill('3');
  await expect(page.locator('#calc-mes')).toHaveText('R$ 6.000');
  await expect(page.locator('#calc-ano')).toHaveText('R$ 72.000');
  await expect(page.locator('#calc-vezes')).toHaveText('40');
  await expect(page.getByText('0 de 20')).toBeVisible();
  // botões de compra levam para o formulário
  for (const nome of ['Quero entrar na turma fundadora', 'Escolher anual', 'Garantir esse preço']) await expect(page.getByRole('link', { name: nome })).toHaveAttribute('href', '#lista');
});

test('formulário sem FORM_ENDPOINT abre o WhatsApp com o nome', async ({ page, context }) => {
  await page.goto('/odontovoz/');
  await page.getByLabel('Seu nome').fill('Dra. Ana Souza');
  const nova = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Garantir minha vaga' }).click();
  const wa = await nova;
  expect(decodeURIComponent(wa.url())).toContain('Oi! Quero minha vaga na turma fundadora da Oclusia. Meu nome é Dra. Ana Souza.');
});

test('link antigo de orçamento (/o/) vai para o app', async ({ page }) => {
  await page.goto('/odontovoz/o/#abc');
  await expect(page).toHaveURL(/\/odontovoz\/app\/o\/#abc$/);
});

test('SEO: descrição, prévia de link e app fora do Google', async ({ page, request }) => {
  await page.goto('/odontovoz/');
  const meta = (sel: string) => page.locator(sel).getAttribute('content');
  expect(await meta('meta[name="description"]')).toBe('Prontuário por voz, orçamento em PDF e retorno no WhatsApp no dia certo. Turma fundadora com preço travado e garantia de 60 dias.');
  expect(await meta('meta[property="og:title"]')).toBe('Oclusia — Feche o orçamento que ia esfriar');
  expect(await meta('meta[property="og:image"]')).toMatch(/media\/og-image\.png$/);
  expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  expect((await request.get('/odontovoz/media/og-image.png')).ok()).toBe(true);
  expect((await request.get('/odontovoz/app/apple-touch-icon.png')).ok()).toBe(true);
  const app = await (await request.get('/odontovoz/app/')).text();
  expect(app).toContain('<meta name="robots" content="noindex, nofollow"');
});
