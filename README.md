# OdontoVoz

**O dentista fala, o app organiza o prontuário e prepara o orçamento para o WhatsApp.**
Sem servidor, sem mensalidade de IA: tudo roda no navegador, e **os dados dos pacientes ficam só no aparelho do dentista**.

> ⚠️ A IA **não faz diagnóstico**. Ela só organiza o que o dentista falou. Tudo é rascunho até o dentista revisar e aprovar.

App publicado: **https://guilhermemarques22.github.io/odontovoz/**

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

## Como usar no dia a dia

1. Abra o link no celular ou tablet e toque em **"Adicionar à tela inicial"**. Ele vira um app e funciona sem internet.
2. Em **Ajustes → Transcrição e IA**, toque em **"Baixar agora"** usando o Wi-Fi, para o modo Privado ficar pronto.
3. Em **Ajustes → Tabela de preços**, preencha os seus valores.
4. **Faça backup** com frequência (Ajustes → Segurança e backup).

## Como rodar no computador (para desenvolvedores)

Precisa do Node.js 22 ou mais novo.

```bash
npm install
npm run dev        # abre em http://localhost:5173/odontovoz/
npm test           # testes automáticos (leitor de fala, orçamento, criptografia, backup)
npm run e2e        # testes de ponta a ponta no Playwright (celular e computador)
npm run build      # gera o site estático na pasta dist/
```

## Como publicar

- **GitHub Pages (automático):** todo push na branch `main` roda os testes e publica o site (`.github/workflows/publicar.yml`). Em *Settings → Pages*, a origem deve estar como **GitHub Actions**.
- **Outra hospedagem estática** (Cloudflare Pages, Netlify etc.): rode `BASE=/ npm run build` e publique a pasta `dist/`.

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
    demo/         dados de demonstração
  publico/        página do orçamento para o paciente (leve, sem IA)
e2e/              testes de ponta a ponta (Playwright)
```

## Licença

MIT. Veja [LICENSE](LICENSE).
