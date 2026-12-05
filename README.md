# Oclusia

**O dentista fala, o app organiza o prontuário e prepara o orçamento para o WhatsApp.**
Sem servidor, sem mensalidade de IA: tudo roda no navegador, e **os dados dos pacientes ficam só no aparelho do dentista**.

> ⚠️ A IA **não faz diagnóstico**. Ela só organiza o que o dentista falou. Tudo é rascunho até o dentista revisar e aprovar.

Página de venda: **https://guilhermemarques22.github.io/Odontovoz/**
App: **https://guilhermemarques22.github.io/Odontovoz/app/** (os dados de quem já usava continuam: o endereço é o mesmo site)

---

## O que já funciona (Fase 1, Modelo 1: voz → prontuário → orçamento)

| Etapa | O que faz |
|---|---|
| Primeiro acesso | Dados da clínica (nome, dentista, CRO/UF, WhatsApp, logo) e um PIN que protege os dados |
| Pacientes | Cadastro, busca, responsável (menores) e exclusão a pedido do paciente (LGPD) |
| Gravação | Autorização do paciente obrigatória (com data e hora), botão gigante, cronômetro e onda de áudio |
| Transcrição | **Privado** (Whisper no aparelho), **Rápido** (reconhecimento do navegador) ou **Digitar/colar** |
| Organização | Leitor de fala odontológica **sem IA**, com dicionário editável. **IA local** opcional (WebLLM) em aparelhos com WebGPU |
| Revisão | Queixa, anamnese, achados por dente, odontograma (com dentes de leite para crianças), feito hoje e plano. Itens incertos em amarelo precisam ser conferidos antes de aprovar |
| Orçamento | Tabela de preços da clínica (~40 procedimentos), descontos, Pix, à vista, cartão parcelado, boleto, validade e PDF |
| WhatsApp | Mensagem acolhedora (modelo editável) com link, abrindo `wa.me` no WhatsApp do próprio dentista |
| Página do paciente | `/o/#…`: o orçamento vai compactado dentro do link, explicado em linguagem simples, com botões "Quero agendar", "Tenho uma dúvida" e "Não tenho interesse" |
| Backup | Arquivo criptografado com senha própria, para exportar e importar |
| Demonstração | 5 pacientes e orçamentos em todas as etapas (Ajustes → Segurança e backup) |

## Modelo 2: fechamento de orçamentos

| Tela | O que faz |
|---|---|
| **Hoje** | Lista quem acompanhar no dia (1, 3, 7, 14 e 60 dias depois do envio), com mensagem pronta, "Pular", "Já respondeu" e "Não quer contato" |
| **Funil** | Orçamentos em colunas (Rascunho → Enviado → Em conversa → Aceito → Em tratamento, Recusado, Expirado). Arraste o cartão ou use "Mover para" |
| **Mensagens** | Por etapa, tom (acolhedor, formal, descontraído) e objeção (achou caro, medo, sem tempo, vai pensar, convênio). Variáveis: `{primeiro_nome}`, `{procedimento_simples}`, `{valor}`, `{parcelas}`, `{clinica}`, `{dentista}`, `{link}`. Opcional: reescrever com a IA local, que é conferida antes de aceitar |
| **Prévia do sorriso** | Foto do sorriso (com autorização do paciente), clareamento ilustrativo e comparador antes/depois. O aviso "Simulação ilustrativa, não representa garantia de resultado" aparece na tela e fica gravado na imagem |
| **Página do paciente v2** | "Por que fazer agora" (frases gerais, sem assustar), formas de pagamento lado a lado e perguntas frequentes editáveis |
| **Resultados** | Taxa de aceite, valor aceito, valor em aberto, ticket médio, dias até aceitar, motivos de recusa, gráfico por mês e exportação CSV |
| **Reativação** | Orçamentos parados há 60 dias ou mais e pacientes sem consulta há mais de 6 meses |

**Regras de respeito ao paciente (fixas):**
- No máximo **1 mensagem por dia** para cada paciente, contando o envio do orçamento.
- Quem pede para parar ("Não quer contato") **sai de todas as listas** e o botão do WhatsApp fica bloqueado para ele.
- A partir do 7º dia, toda mensagem oferece a saída: "é só responder parar".
- Nenhuma mensagem usa pressão ("última chance", "só hoje", "não perca"…). Há um teste automático que confere isso.
- Quem recusou dizendo que foi para outro dentista não recebe reativação.
- Nada é enviado sozinho: o WhatsApp abre com o texto pronto e o dentista toca em enviar.

## Como usar no dia a dia

1. Abra o link no celular ou tablet e toque em **"Adicionar à tela inicial"**. Ele vira um app e funciona sem internet.
2. Em **Ajustes → Transcrição e IA**, toque em **"Baixar agora"** usando o Wi-Fi, para o modo Privado ficar pronto.
3. Em **Ajustes → Tabela de preços**, preencha os seus valores.
4. **Faça backup** com frequência (Ajustes → Segurança e backup).

## Como rodar no computador (para desenvolvedores)

Precisa do Node.js 22 ou mais novo.

```bash
npm install
npm run dev        # abre o app em http://localhost:5173/odontovoz/app/
npm test           # testes automáticos (leitor de fala, orçamento, criptografia, backup)
npm run e2e        # testes de ponta a ponta no Playwright (celular e computador)
npm run build      # gera o site estático em dist/ (página de venda na raiz, app em dist/app/)
node scripts/servir.mjs  # serve dist/ como no GitHub Pages, em http://localhost:4173/odontovoz/
```

## Como publicar

- **GitHub Pages (automático):** todo push na branch `main` roda os testes e publica o site (`.github/workflows/publicar.yml`). Em *Settings → Pages*, a origem deve estar como **GitHub Actions**.
- **Outra hospedagem estática** (Cloudflare Pages, Netlify etc.): rode `BASE=/ npm run build` e publique a pasta `dist/`.
- **Página de venda**: fica em `landing/` (HTML puro, sem o app). Os números da turma (vagas, data, WhatsApp, endereço do formulário) ficam em constantes no começo do `<script>` de `landing/index.html`.

## Como funciona a privacidade

- **Banco local:** IndexedDB (Dexie). Nome, telefone, prontuário, orçamentos e fotos ficam **criptografados** (AES-GCM 256, chave derivada do PIN com PBKDF2-SHA256, 600 mil iterações). Ficam em claro só ids, datas e a etapa do funil, que servem para listar e ordenar, e os dados públicos da clínica.
- **Bloqueio:** o app bloqueia sozinho após 15 minutos sem uso. Depois de 5 PINs errados, a espera entre tentativas vai aumentando.
- **Áudio:** no modo Privado, o áudio é transcrito no aparelho e **descartado**, nunca é gravado no banco. No modo Rápido, o navegador envia o áudio ao serviço de voz dele (Google ou Apple), e o app avisa antes.
- **Link do paciente:** leva só o primeiro nome, os procedimentos, os valores e os dados públicos da clínica. Não leva CPF, telefone do paciente, nascimento, anamnese nem achados. O que vem depois do `#` não é enviado a nenhum servidor.
- **O que é baixado da internet:** só os modelos de IA, e só quando o dentista pede. O Whisper vem de `huggingface.co`; a IA local (WebLLM) vem de `huggingface.co` e `raw.githubusercontent.com`. O motor que roda o Whisper já vem dentro do app. Nenhum dado de paciente é enviado.
- **Armazenamento:** o app pede ao navegador para não apagar os dados sozinho. Se o navegador recusar, aparece um aviso em Ajustes → Segurança e backup.
- **"Não contatar":** quando o paciente pede para não receber mais mensagens, o dentista marca isso (na recusa ou na ficha do paciente) e o botão de WhatsApp fica bloqueado para ele.

## Limites atuais (honestos)

- **Não dá para saber se o paciente abriu o link.** Sem servidor não existe "visto". O dentista atualiza o status com um toque (Respondeu / Aceitou / Recusou).
- **Os dados ficam num aparelho só.** Não há sincronização entre celular e computador. Para passar de um aparelho para outro, use o backup.
- **Limpar os dados do navegador apaga tudo.** Sem backup, não há como recuperar. Esquecer o PIN também: ninguém consegue abrir os dados sem ele.
- **PIN de 4 a 6 números** protege contra curiosos, mas não contra um ataque técnico com o aparelho em mãos (tentativas offline). Quem quiser mais proteção deve usar uma senha com 8 ou mais caracteres.
- **Transcrição:**
  - **Privado (Whisper base):** download de ~80 a 150 MB uma única vez. Funciona bem em computador e em celulares intermediários ou top de linha recentes. Em celular simples pode levar alguns minutos por consulta.
  - **Privado (Whisper small):** ~250 a 350 MB, mais preciso e bem mais lento. Indicado para computador.
  - **Rápido (navegador):** quase instantâneo e precisa de internet. A qualidade é boa no Chrome Android e no Safari. A pontuação costuma faltar, mas o leitor foi feito para lidar com isso.
- **IA local (WebLLM):** download de ~1 GB e ~1,6 a 1,9 GB de memória de vídeo. Exige WebGPU: Chrome ou Edge recentes no computador, Chrome Android em aparelhos mais novos, Safari no iOS 26 ou mais novo. É opcional: sem ela, o leitor automático continua valendo.
- **Leitor de fala:** entende o jeito mais comum de ditar ("o 36 tem cárie na oclusal, vamos fazer resina"). Frases ambíguas saem marcadas como incertas para o dentista conferir. Ele não deduz procedimentos que não foram falados.
- **Avisos (notificações):** sem servidor não existe aviso "agendado". O app avisa quando é aberto (ou volta para a tela) e há pacientes para acompanhar, e mostra o número no ícone quando o celular permite. No iPhone, só funciona com o app instalado na tela inicial.
- **Funil:** o app não sabe sozinho se o paciente leu, respondeu ou pagou. As etapas e os números do painel dependem do dentista tocar em "Respondeu", "Aceitou" ou "Recusou".
- **Prévia do sorriso:** é uma ilustração. O app acha a boca na foto e clareia a cor dos pixels claros dentro dela. Não mede a cor real dos dentes, não corrige dente torto, quebrado ou faltando, e não prevê o resultado do clareamento. Funciona melhor com foto de frente, boa luz e sorriso mostrando os dentes. Na primeira vez carrega ~15 MB (motor) + ~3,6 MB (modelo do rosto), que já vêm no app; não usa internet de terceiros. A biblioteca original do Google (MediaPipe) manda estatísticas de uso a cada minuto; a Oclusia desliga esse envio no build (`vite.config.ts`) e a política de segurança da página (`connect-src`) só deixa o app falar com o próprio site e com os repositórios públicos dos modelos de IA (Hugging Face e GitHub).
- **Imagem para o paciente:** vai pelo menu de compartilhar do celular (WhatsApp), não pelo link, porque uma foto não cabe no link sem servidor. No computador, a imagem é baixada para o dentista enviar.
- **Normas do CFO:** o prontuário precisa ser guardado por um tempo mínimo. Por isso, fazer backup é responsabilidade do dentista.

## Bibliotecas usadas (todas com licença permissiva)

| Função | Biblioteca | Licença |
|---|---|---|
| App | React, Vite, TypeScript, Tailwind CSS, componentes no estilo shadcn/ui | MIT / Apache-2.0 |
| Ícones | lucide-react | ISC (equivalente ao MIT) |
| PWA/offline | vite-plugin-pwa (Workbox) | MIT |
| Banco local | Dexie.js | Apache-2.0 |
| Transcrição privada | @huggingface/transformers + Whisper (onnx-community) | Apache-2.0 |
| IA local | @mlc-ai/web-llm + Qwen2.5-1.5B-Instruct | Apache-2.0 |
| PDF | @react-pdf/renderer | MIT |
| Link compactado | lz-string | MIT |
| Validação | zod | MIT |
| Odontograma | **próprio** (SVG, numeração FDI), feito para este projeto | MIT |
| Funil (arrastar e soltar) | @dnd-kit/core | MIT |
| Gráficos | recharts | MIT |
| Leitor de rosto (prévia do sorriso) | @mediapipe/tasks-vision + modelo Face Landmarker (Google, distribuído em `public/modelos/`) | Apache-2.0 |

Não usamos código do DentalPin (licença BSL) nem do Open Dental (GPL). Também não usamos APIs não oficiais de WhatsApp: só links `wa.me`. A pasta `src/lib/whatsapp/` já tem a interface pronta para a API oficial da Meta no futuro.

## Estrutura

```
src/
  app/            rotas e menu
  pages/          telas (Início, Pacientes, Gravação, Revisão, Orçamento, Ajustes…)
  components/     componentes (odontograma, botões, modais)
  lib/
    parser/       leitor de fala odontológica + dicionário + testes
    db/ crypto/   banco local criptografado e sessão (PIN)
    transcricao/  Whisper (Web Worker) e reconhecimento do navegador
    ia-local/     WebLLM (opcional) + validação com zod
    orcamento/    cálculo, PDF e link público
    whatsapp/     links wa.me e interface para a API oficial
    funil/        cadência, mensagens, métricas e ações do Modelo 2
    sorriso/      clareamento ilustrativo e leitor de rosto (MediaPipe)
    demo/         dados de demonstração
  publico/        página do orçamento para o paciente (leve, sem IA)
e2e/              testes de ponta a ponta (Playwright)
```

## Licença

MIT. Veja [LICENSE](LICENSE).
