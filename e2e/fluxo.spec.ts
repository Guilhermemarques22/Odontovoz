import { expect, test, type Page } from '@playwright/test';
import { CLINICA, PACIENTE, PIN, bloquear, confirmarIncertos, consultaDigitada, digitarPin, novaConsulta, onboarding, semOverflowHorizontal, vigiarErros } from './ajuda';

let erros: string[];
test.beforeEach(async ({ page, context }) => {
  // sem internet nos testes: o wa.me é interceptado
  await context.route('https://wa.me/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>wa.me</title>' }));
  erros = vigiarErros(page);
});
test.afterEach(() => {
  expect(erros, 'erros JS na página').toEqual([]);
});

async function ateOrcamento(page: Page) {
  await onboarding(page);
  await consultaDigitada(page);
  await confirmarIncertos(page);
  await page.getByRole('button', { name: 'Aprovar prontuário' }).click();
  await page.getByRole('button', { name: 'Gerar orçamento' }).click();
  await expect(page.getByRole('heading', { name: 'Orçamento', exact: true })).toBeVisible();
}

async function preencherPrecos(page: Page) {
  const valores = page.getByLabel('Valor');
  const n = await valores.count();
  for (let i = 0; i < n; i++) {
    await valores.nth(i).fill('250,00');
    await valores.nth(i).blur();
  }
}

test('fluxo completo: onboarding → consulta → revisão → orçamento → WhatsApp → aceito', async ({ page, context }) => {
  await onboarding(page);
  await consultaDigitada(page);

  // achado e plano apareceram
  await expect(page.getByRole('heading', { name: 'Achados por dente' })).toBeVisible();
  await expect(page.getByLabel('Dente').first()).toHaveValue(/36|46/);
  await expect(page.getByRole('heading', { name: 'Plano de tratamento' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remover item' }).first()).toBeVisible();
  await expect(page.getByLabel('Procedimento').first()).toBeVisible();

  // aprovar fica bloqueado enquanto houver itens incertos
  const aprovar = page.getByRole('button', { name: 'Aprovar prontuário' });
  if ((await page.getByRole('button', { name: 'Está certo' }).count()) > 0) await expect(aprovar).toBeDisabled();
  await confirmarIncertos(page);
  await expect(aprovar).toBeEnabled();
  await aprovar.click();
  await page.getByRole('button', { name: 'Gerar orçamento' }).click();

  // orçamento
  await expect(page.getByRole('heading', { name: 'Orçamento', exact: true })).toBeVisible();
  await expect(page.getByText('Rascunho', { exact: true })).toBeVisible();
  await preencherPrecos(page);

  await page.getByRole('button', { name: 'Enviar no WhatsApp' }).click();
  const dialogo = page.getByRole('dialog');
  const abrir = dialogo.getByRole('link', { name: 'Abrir WhatsApp' });
  const href = (await abrir.getAttribute('href'))!;
  expect(href).toMatch(/^https:\/\/wa\.me\/55\d+\?text=/);
  expect(href).toContain(`wa.me/55${PACIENTE.telDigitos}?text=`);
  const texto = decodeURIComponent(href.split('?text=')[1]);
  expect(texto).toContain('Joana');
  expect(texto).not.toContain('Silveira');
  expect(texto).toContain('http');

  const popup = context.waitForEvent('page');
  await abrir.click();
  const nova = await popup;
  await nova.waitForLoadState('domcontentloaded').catch(() => {});
  expect(nova.url()).toContain('wa.me');
  await nova.close().catch(() => {});

  await expect(page.getByText('Enviado', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Respondeu' }).click();
  await expect(page.getByRole('button', { name: 'Respondeu' })).toBeDisabled();
  await page.getByRole('button', { name: 'Aceitou' }).click();
  await expect(page.getByRole('button', { name: 'Aceitou' })).toBeDisabled();
  await expect(page.getByText('Aceito', { exact: true }).first()).toBeVisible();
});

test('página pública: só o primeiro nome, procedimentos e link de agendamento', async ({ page, context }) => {
  await ateOrcamento(page);
  await preencherPrecos(page);
  await page.getByRole('button', { name: 'Enviar no WhatsApp' }).click();
  const ver = page.getByRole('dialog').getByRole('link', { name: 'Ver como o paciente vê' });
  const url = (await ver.getAttribute('href'))!;

  const pub = await context.newPage();
  const errosPub = vigiarErros(pub);
  await pub.goto(url);
  await expect(pub.getByRole('link', { name: /Quero agendar/ })).toBeVisible();
  const corpo = await pub.locator('body').innerText();
  expect(corpo).toContain('Joana');
  expect(corpo).not.toContain('Silveira');
  expect(corpo).not.toContain('Matos');
  expect(corpo).not.toContain(PACIENTE.telDigitos);
  expect(corpo).not.toContain('99876');
  expect(corpo).toContain(CLINICA.nome);
  expect(corpo).toMatch(/R\$/);
  const agendar = await pub.getByRole('link', { name: /Quero agendar/ }).getAttribute('href');
  expect(agendar).toMatch(/^https:\/\/wa\.me\/5511988887777\?text=/);
  expect(agendar).not.toContain('99876');
  // a URL carrega o orçamento comprimido, sem o telefone/sobrenome em claro
  const hash = decodeURIComponent(new URL(url).hash);
  expect(hash).not.toContain(PACIENTE.telDigitos);
  expect(hash).not.toContain('Silveira');
  expect(errosPub).toEqual([]);
});

test('recusa exige um motivo', async ({ page, context }) => {
  await ateOrcamento(page);
  await preencherPrecos(page);
  await page.getByRole('button', { name: 'Enviar no WhatsApp' }).click();
  const popup = context.waitForEvent('page');
  await page.getByRole('dialog').getByRole('link', { name: 'Abrir WhatsApp' }).click();
  await (await popup).close().catch(() => {});
  await page.getByRole('button', { name: 'Recusou' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByRole('heading', { name: 'Por que o paciente recusou?' })).toBeVisible();
  const marcar = dlg.getByRole('button', { name: 'Marcar como recusado' });
  await expect(marcar).toBeDisabled();
  await dlg.getByRole('button', { name: 'Preço' }).click();
  await expect(marcar).toBeEnabled();
  await marcar.click();
  await expect(page.getByText('Recusado', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Motivo da recusa/)).toBeVisible();
});

test('PIN errado mostra erro e o PIN certo desbloqueia', async ({ page }) => {
  await onboarding(page);
  await bloquear(page);
  await expect(page.getByRole('heading', { name: 'Digite seu PIN' })).toBeVisible();
  await digitarPin(page, '9999');
  await expect(page.getByText('PIN incorreto')).toBeVisible();
  await digitarPin(page, PIN);
  await expect(page.getByText('Este mês')).toBeVisible({ timeout: 30_000 });
});

test('dados de demonstração carregam e a lista de orçamentos mostra várias etapas', async ({ page }) => {
  await onboarding(page, { demo: true });
  await page.goto('./#/orcamentos');
  await expect(page.getByRole('heading', { name: 'Orçamentos' })).toBeVisible();
  const abas = page.getByRole('tablist', { name: 'Filtrar por etapa' }).getByRole('tab');
  await expect(abas.filter({ hasText: /\(\d+\)/ }).first()).toBeVisible();
  // "Todos" + ao menos 3 etapas diferentes com orçamentos
  await expect.poll(() => abas.filter({ hasText: /\(\d+\)/ }).count()).toBeGreaterThanOrEqual(4);
  await expect(page.getByRole('link', { name: /Mariana Costa Albuquerque/ }).first()).toBeVisible();
});

test('gravação: botão de gravar fica desabilitado até ter paciente e autorização', async ({ page }) => {
  await onboarding(page, { demo: true });
  await novaConsulta(page);
  await expect(page.getByRole('button', { name: /Rafael Nunes/ })).toBeVisible();
  await page.getByRole('button', { name: /Digitar ou colar/ }).click();
  await page.getByLabel('Texto da consulta').fill('O 36 tem cárie na oclusal.');
  const organizar = page.getByRole('button', { name: 'Organizar prontuário' });
  await expect(organizar).toBeDisabled();
  await page.getByRole('button', { name: /Rafael Nunes/ }).click();
  await expect(organizar).toBeDisabled();
  await page.getByText('O paciente (ou responsável) autorizou a gravação').click();
  await expect(organizar).toBeEnabled();
});

test('criança: dentes de leite no texto geram achado e plano', async ({ page }) => {
  await onboarding(page);
  await consultaDigitada(
    page,
    'Criança de seis anos, veio para revisão. O cinquenta e cinco tem cárie na oclusal, vamos fazer ionômero no cinquenta e cinco. Aplicação de flúor.',
    { nome: 'Pedro Henrique Alves', tel: '(21) 98111-2222', nascimento: '2019-03-20' },
  );
  await expect(page.getByLabel('Dente').first()).toHaveValue('55');
  await expect(page.getByRole('heading', { name: 'Plano de tratamento' })).toBeVisible();
});

test.describe('sem rolagem horizontal', () => {
  test('revisão e orçamento', async ({ page }) => {
    await onboarding(page);
    await consultaDigitada(page);
    await semOverflowHorizontal(page);
    await confirmarIncertos(page);
    await page.getByRole('button', { name: 'Aprovar prontuário' }).click();
    await page.getByRole('button', { name: 'Gerar orçamento' }).click();
    await expect(page.getByRole('heading', { name: 'Orçamento', exact: true })).toBeVisible();
    await semOverflowHorizontal(page);
    await page.getByRole('button', { name: 'Enviar no WhatsApp' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await semOverflowHorizontal(page);
  });
});

test.describe('celular: barras e odontograma', () => {
  /** A barra de ação fica inteira acima do botão redondo do microfone. */
  async function barraAcimaDoMenu(page: Page) {
    if ((page.viewportSize()?.width ?? 1000) >= 768) return;
    const barra = page.locator('.barra-acao').filter({ visible: true }).first();
    const mic = page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Nova consulta' });
    const b = (await barra.boundingBox())!;
    const m = (await mic.boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(m.y + 1);
  }

  test('barras acima do microfone e odontograma sem rolagem lateral', async ({ page }) => {
    await onboarding(page);
    await consultaDigitada(page);
    await confirmarIncertos(page);
    await page.getByRole('button', { name: 'Aprovar prontuário' }).click();
    const od = page.getByRole('group', { name: 'Odontograma' }).filter({ visible: true });
    await expect(od).toHaveCount(1);
    const caixa = (await od.boundingBox())!;
    expect(caixa.x).toBeGreaterThanOrEqual(0);
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await semOverflowHorizontal(page);
    if (process.env.PRINTS) await od.screenshot({ path: `${process.env.PRINTS}/odontograma-${test.info().project.name}.png` });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await barraAcimaDoMenu(page);
    if (process.env.PRINTS) await page.screenshot({ path: `${process.env.PRINTS}/consulta-${test.info().project.name}.png`, fullPage: false });
    await page.getByRole('button', { name: 'Gerar orçamento' }).click();
    await expect(page.getByRole('heading', { name: 'Orçamento', exact: true })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await barraAcimaDoMenu(page);
    if (process.env.PRINTS) await page.screenshot({ path: `${process.env.PRINTS}/orcamento-${test.info().project.name}.png`, fullPage: false });
  });
});
