import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { onboarding, semOverflowHorizontal, vigiarErros } from './ajuda';

// Testes de ponta a ponta do Modelo 2 (Hoje, Funil, Resultados, Reativação, Sorriso, ajustes e página pública v2).
// Todos partem dos dados de demonstração.

let erros: string[];
test.beforeEach(async ({ page, context }) => {
  // sem internet nos testes: o wa.me é interceptado
  await context.route('https://wa.me/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>wa.me</title>' }));
  erros = vigiarErros(page);
});
test.afterEach(() => {
  expect(erros, 'erros JS na página').toEqual([]);
});

const NOMES_HOJE = ['Beatriz Fontes', 'Rafael Nunes', 'Mariana Costa Albuquerque'];
const COLUNAS = ['Rascunho', 'Enviado', 'Em conversa', 'Aceito', 'Em tratamento', 'Recusado', 'Expirado'];

/**
 * Onboarding com a demonstração e espera ela terminar de gravar: a tela inicial aparece
 * antes de a demonstração acabar (ela continua gravando em segundo plano). O último caso
 * gravado é o 8º orçamento, sem contatos.
 */
async function comDemo(page: Page) {
  await onboarding(page, { demo: true });
  await irPara(page, 'orcamentos');
  await expect(page.getByRole('tablist', { name: 'Filtrar por etapa' }).getByRole('tab', { name: 'Todos (8)' })).toBeVisible();
}

async function irPara(page: Page, rota: string) {
  await page.goto(`./#/${rota}`);
}

/** Cartão de um paciente na tela Hoje (ou Reativação). */
function itemDe(page: Page, nome: string) {
  return page.getByRole('listitem').filter({ has: page.getByRole('link', { name: nome, exact: true }) });
}

function coluna(page: Page, rotulo: string) {
  return page.getByRole('region', { name: new RegExp(`^${rotulo}: \\d+ orçamento`) });
}

async function abrirHoje(page: Page) {
  await comDemo(page);
  await irPara(page, 'hoje');
  await expect(page.getByRole('heading', { name: 'Hoje', exact: true })).toBeVisible();
}

test.describe('Hoje', () => {
  test('lista os 3 acompanhamentos da demonstração', async ({ page }) => {
    await abrirHoje(page);
    for (const n of NOMES_HOJE) await expect(page.getByRole('link', { name: n, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Preparar mensagem' })).toHaveCount(3);
    await expect(page.getByText('3 paciente(s) para hoje')).toBeVisible();
    await semOverflowHorizontal(page);
  });

  test('mensagem: primeiro nome, objeção muda o texto, WhatsApp tira o paciente de Hoje', async ({ page, context }) => {
    await abrirHoje(page);
    await itemDe(page, 'Rafael Nunes').getByRole('button', { name: 'Preparar mensagem' }).click();

    const dlg = page.getByRole('dialog');
    await expect(dlg.getByRole('heading', { name: 'Mensagem para Rafael' })).toBeVisible();
    const caixa = dlg.getByRole('textbox', { name: 'Mensagem', exact: true });
    await expect(caixa).toHaveValue(/Rafael/);
    await expect(caixa).not.toHaveValue(/Nunes/);
    const original = await caixa.inputValue();

    // objeção "Achou caro" troca o texto; "Não" volta ao acompanhamento
    await dlg.getByRole('button', { name: 'Achou caro' }).click();
    await expect(dlg.getByRole('button', { name: 'Achou caro' })).toHaveAttribute('aria-pressed', 'true');
    await expect(caixa).not.toHaveValue(original);
    await expect(dlg.getByText('Resposta: Achou caro')).toBeVisible();
    await dlg.getByRole('button', { name: 'Não', exact: true }).click();
    await expect(caixa).toHaveValue(original);

    const abrir = dlg.getByRole('link', { name: 'Abrir WhatsApp' });
    const href = (await abrir.getAttribute('href'))!;
    expect(href).toMatch(/^https:\/\/wa\.me\/55\d+\?text=/);
    expect(href).toContain('wa.me/5511982223344?text=');
    expect(decodeURIComponent(href.split('?text=')[1])).toContain('Rafael');

    const popup = context.waitForEvent('page');
    await abrir.click();
    const nova = await popup;
    await nova.waitForLoadState('domcontentloaded').catch(() => {});
    expect(nova.url()).toContain('wa.me');
    await nova.close().catch(() => {});

    // no máximo 1 mensagem por paciente por dia: Rafael sai de Hoje
    await expect(dlg).toBeHidden();
    await expect(page.getByRole('link', { name: 'Rafael Nunes', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Preparar mensagem' })).toHaveCount(2);
    await expect(page.getByText(/1 já contatado\(s\) hoje/)).toBeVisible();
  });

  test('"Pular" tira o item; "Não quer contato" tira e marca "Não contatar" no paciente', async ({ page }) => {
    await abrirHoje(page);

    await itemDe(page, 'Mariana Costa Albuquerque').getByRole('button', { name: 'Pular' }).click();
    await expect(page.getByRole('link', { name: 'Mariana Costa Albuquerque', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Preparar mensagem' })).toHaveCount(2);

    let pergunta = '';
    page.once('dialog', (d) => {
      pergunta = d.message();
      void d.accept();
    });
    await itemDe(page, 'Beatriz Fontes').getByRole('button', { name: 'Não quer contato' }).click();
    await expect(page.getByRole('link', { name: 'Beatriz Fontes', exact: true })).toHaveCount(0);
    expect(pergunta).toContain('Beatriz Fontes');
    await expect(page.getByRole('button', { name: 'Preparar mensagem' })).toHaveCount(1);

    await irPara(page, 'pacientes');
    await page.getByRole('link', { name: /Beatriz Fontes/ }).first().click();
    await expect(page.getByRole('heading', { name: 'Beatriz Fontes' })).toBeVisible();
    await expect(page.getByText('Não contatar', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ele voltou a ter interesse' })).toBeVisible();
  });
});

test.describe('Funil', () => {
  test('mostra as 7 colunas', async ({ page }) => {
    await comDemo(page);
    await irPara(page, 'funil');
    await expect(page.getByRole('heading', { name: 'Funil', exact: true })).toBeVisible();
    for (const c of COLUNAS) await expect(coluna(page, c)).toHaveCount(1);
    await expect(page.getByRole('region', { name: /: \d+ orçamento\(s\)$/ })).toHaveCount(7);
    await expect(coluna(page, 'Aceito').getByRole('link', { name: /Lucas Pereira/ })).toBeVisible();
  });

  test('"Mover para" muda a coluna e "Recusado" pede o motivo', async ({ page }) => {
    await comDemo(page);
    await irPara(page, 'funil');

    // Aceito → Em tratamento
    const lucas = coluna(page, 'Aceito').getByRole('combobox', { name: /Mover orçamento de Lucas Pereira/ });
    await expect(lucas).toHaveValue('aceito');
    await lucas.selectOption({ label: 'Em tratamento' });
    // só escolher não move: precisa confirmar no botão
    await expect(coluna(page, 'Aceito').getByRole('link', { name: /Lucas Pereira/ })).toBeVisible();
    await lucas.locator('..').getByRole('button', { name: 'Mover' }).click();
    await expect(coluna(page, 'Em tratamento').getByRole('link', { name: /Lucas Pereira/ })).toBeVisible();
    await expect(coluna(page, 'Aceito').getByRole('link', { name: /Lucas Pereira/ })).toHaveCount(0);

    // Em conversa → Recusado abre a janela do motivo
    await coluna(page, 'Em conversa').getByRole('combobox', { name: /Mover orçamento de Rafael Nunes/ }).selectOption({ label: 'Recusado' });
    await coluna(page, 'Em conversa').getByRole('combobox', { name: /Mover orçamento de Rafael Nunes/ }).locator('..').getByRole('button', { name: 'Mover' }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByRole('heading', { name: 'Por que o paciente recusou?' })).toBeVisible();
    const marcar = dlg.getByRole('button', { name: 'Marcar como recusado' });
    await expect(marcar).toBeDisabled();
    // enquanto não confirmar, o cartão continua onde estava
    await expect(coluna(page, 'Em conversa').getByRole('link', { name: 'Rafael Nunes' })).toBeVisible();
    await dlg.getByRole('button', { name: 'Preço' }).click();
    await marcar.click();
    await expect(dlg).toBeHidden();
    await expect(coluna(page, 'Recusado').getByRole('link', { name: 'Rafael Nunes' })).toBeVisible();
    await expect(coluna(page, 'Em conversa').getByRole('link', { name: 'Rafael Nunes' })).toHaveCount(0);
  });

  test('cancelar o motivo da recusa não move o cartão', async ({ page }) => {
    await comDemo(page);
    await irPara(page, 'funil');
    await coluna(page, 'Em conversa').getByRole('combobox', { name: /Mover orçamento de Rafael Nunes/ }).selectOption({ label: 'Recusado' });
    await coluna(page, 'Em conversa').getByRole('combobox', { name: /Mover orçamento de Rafael Nunes/ }).locator('..').getByRole('button', { name: 'Mover' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dlg).toBeHidden();
    await expect(coluna(page, 'Em conversa').getByRole('link', { name: 'Rafael Nunes' })).toBeVisible();
    await expect(coluna(page, 'Em conversa').getByRole('combobox', { name: /Rafael Nunes/ })).toHaveValue('conversa');
  });

  test('arrastar com o mouse muda a coluna', async ({ page }, info) => {
    test.skip(info.project.name !== 'computador', 'arraste com mouse só no computador');
    await comDemo(page);
    await irPara(page, 'funil');
    const origem = coluna(page, 'Rascunho');
    const destino = coluna(page, 'Enviado');
    await expect(origem.getByRole('link', { name: 'Mariana Costa Albuquerque' })).toHaveCount(1);
    await expect(destino.getByRole('link', { name: 'Mariana Costa Albuquerque' })).toHaveCount(1);

    const alca = origem.getByRole('button', { name: 'Arrastar orçamento de Mariana Costa Albuquerque' });
    const a = (await alca.boundingBox())!;
    const d = (await destino.boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    // passa da distância mínima (8px) e vai em passos até o meio da coluna de destino
    await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 + 5, { steps: 5 });
    await page.mouse.move(d.x + d.width / 2, d.y + Math.min(d.height / 2, 150), { steps: 20 });
    await page.mouse.up();

    await expect(origem.getByRole('link', { name: 'Mariana Costa Albuquerque' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Rascunho: 0 orçamento(s)' })).toBeVisible();
    await expect(destino.getByRole('link', { name: 'Mariana Costa Albuquerque' })).toHaveCount(2);
  });

  test('sem rolagem horizontal da página: o quadro rola dentro dele', async ({ page }) => {
    await comDemo(page);
    await irPara(page, 'funil');
    await expect(coluna(page, 'Expirado')).toHaveCount(1);
    await semOverflowHorizontal(page);
    const quadro = coluna(page, 'Rascunho').locator('..');
    const r = await quadro.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, ox: getComputedStyle(el).overflowX }));
    expect(r.ox).toBe('auto');
    expect(r.sw).toBeGreaterThan(r.cw);
  });
});

test('Resultados: taxa de aceite e CSV com BOM UTF-8 e ";"', async ({ page }) => {
  await comDemo(page);
  await irPara(page, 'painel');
  await expect(page.getByRole('heading', { name: 'Resultados' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Taxa de aceite')).toBeVisible();
  await semOverflowHorizontal(page);

  const baixou = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar CSV' }).click();
  const dl = await baixou;
  expect(dl.suggestedFilename()).toMatch(/^odontovoz-orcamentos-\d{4}-\d{2}-\d{2}\.csv$/);
  const bytes = readFileSync((await dl.path())!);
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const texto = bytes.subarray(3).toString('utf-8');
  const linhas = texto.split('\r\n');
  expect(linhas[0]).toBe('Paciente;Etapa;Criado em;Enviado em;Aceito em;Valor total (R$);Motivo da recusa;Procedimentos');
  expect(linhas.length).toBe(1 + 8); // 8 orçamentos na demonstração
  expect(texto).toContain('Antônio Ribeiro;');
  for (const l of linhas.slice(1)) expect(l.split(';').length).toBeGreaterThanOrEqual(8);
});

test('Reativação lista Antônio Ribeiro', async ({ page }) => {
  await comDemo(page);
  await irPara(page, 'reativacao');
  await expect(page.getByRole('heading', { name: 'Reativação' })).toBeVisible();
  const item = itemDe(page, 'Antônio Ribeiro');
  await expect(item).toHaveCount(1);
  await expect(item.getByText('Orçamento parado')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Preparar mensagem' })).toHaveCount(1);
  // quem está em Hoje não aparece também aqui
  for (const n of NOMES_HOJE) await expect(page.getByRole('link', { name: n, exact: true })).toHaveCount(0);
});

test('Sorriso: aviso de simulação e foto só depois da autorização', async ({ page }) => {
  await comDemo(page);
  await irPara(page, 'pacientes');
  await page.getByRole('link', { name: /Antônio Ribeiro/ }).first().click();
  await page.getByRole('button', { name: 'Prévia do clareamento' }).click();
  await expect(page).toHaveURL(/#\/sorriso\/[\w-]+/);
  await expect(page.getByRole('heading', { name: 'Prévia do clareamento' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Simulação ilustrativa, não representa garantia de resultado')).toBeVisible();

  const foto = page.getByLabel('Tirar ou escolher foto do sorriso');
  await expect(foto).toBeDisabled();
  const autorizou = page.getByRole('checkbox', { name: /O paciente autorizou tirar uma foto do sorriso/ });
  await autorizou.check();
  await expect(foto).toBeEnabled();
  await expect(page.getByText(/Registrado em/)).toBeVisible();
  await autorizou.uncheck();
  await expect(foto).toBeDisabled();
  await semOverflowHorizontal(page);
});

test('página pública v2: "Por que fazer agora", perguntas frequentes e comparação de pagamento', async ({ page, context }) => {
  await comDemo(page);
  await irPara(page, 'orcamentos');
  await page.getByRole('tablist', { name: 'Filtrar por etapa' }).getByRole('tab', { name: /Rascunho/ }).click();
  await page.getByRole('link', { name: /Mariana Costa Albuquerque/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Orçamento', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Enviar no WhatsApp' }).click();
  const url = (await page.getByRole('dialog').getByRole('link', { name: 'Ver como o paciente vê' }).getAttribute('href'))!;

  const pub = await context.newPage();
  const errosPub = vigiarErros(pub);
  await pub.goto(url);
  await expect(pub.getByRole('heading', { name: 'Por que fazer agora' })).toBeVisible();
  await expect(pub.getByRole('heading', { name: 'Perguntas frequentes' })).toBeVisible();
  // pergunta abre e mostra a resposta
  const primeira = pub.locator('details').first();
  await primeira.locator('summary').click();
  await expect(primeira).toHaveAttribute('open', '');
  await expect(pub.getByText('Compare as formas de pagar:')).toBeVisible();
  await expect(pub.getByText(/À vista/)).toBeVisible();
  await expect(pub.getByText('No cartão')).toBeVisible();
  const corpo = await pub.locator('body').innerText();
  expect(corpo).toContain('Mariana');
  expect(corpo).not.toContain('Albuquerque');
  await semOverflowHorizontal(pub);
  expect(errosPub).toEqual([]);
});

test.describe('Ajustes do Modelo 2', () => {
  test('desligar o acompanhamento mostra o aviso em Hoje', async ({ page }) => {
    await comDemo(page);
    await irPara(page, 'ajustes/funil');
    const ligar = page.getByRole('checkbox', { name: /Sugerir acompanhamento/ });
    await expect(ligar).toBeChecked();
    await ligar.uncheck();
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('✓ Salvo')).toBeVisible();

    await irPara(page, 'hoje');
    await expect(page.getByText('O acompanhamento automático está desligado')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Preparar mensagem' })).toHaveCount(0);
    await expect(page.getByText('Ninguém para acompanhar hoje')).toBeVisible();
  });

  test('mensagem de acompanhamento com "Última chance!" mostra aviso de pressão', async ({ page }) => {
    await comDemo(page);
    await irPara(page, 'ajustes/mensagens');
    const texto = page.getByRole('textbox', { name: 'Texto', exact: true });
    await expect(texto).toBeVisible();
    await expect(page.getByText(/soa como pressão/)).toHaveCount(0);
    await texto.fill('Oi, {primeiro_nome}! Última chance! Se preferir não receber mais mensagens, é só responder parar.');
    await expect(page.getByText(/soa como pressão/)).toBeVisible();
    await expect(page.getByText(/última chance/i).filter({ hasText: 'soa como pressão' })).toBeVisible();
    // sem a expressão, o aviso some
    await texto.fill('Oi, {primeiro_nome}! Fico à disposição. Se preferir não receber mais mensagens, é só responder parar.');
    await expect(page.getByText(/soa como pressão/)).toHaveCount(0);
  });
});
