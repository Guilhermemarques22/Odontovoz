import { useEffect, useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import { Download, Upload } from 'lucide-react';
import { AreaTexto, Aviso, Botao, Cabecalho, Campo, CampoTexto, Cartao, Entrada, Selecao, cn } from '@/components/ui';
import { useCarregar } from '@/hooks/useCarregar';
import { MENSAGEM_ENVIO_PADRAO, clinicaPadrao, config } from '@/lib/db/repositorio';
import { trocarPin } from '@/lib/db/sessao';
import { pinValido } from '@/lib/crypto/cofre';
import { reduzirImagem } from '@/lib/imagem';
import { lerReais } from '@/lib/orcamento/calculo';
import { DICIONARIO_BASE } from '@/lib/parser/dicionario';
import { corrigirTranscricao, juntarCorrecao } from '@/lib/transcricao/correcoes';
import { parsearTranscricao } from '@/lib/parser/parser';
import { CATALOGO_POR_ID, nomeProcedimento } from '@/lib/catalogo';
import { ROTULO_CONDICAO } from '@/lib/rotulos';
import { MODELOS_WHISPER, carregarWhisper, formatarMB, modeloEmCache, temWebGPU, type ModeloWhisper, type Progresso } from '@/lib/transcricao/whisper';
import { reconhecimentoSuportado } from '@/lib/transcricao/navegador';
import { MODELO_LLM, webgpuDisponivel } from '@/lib/ia-local/llm';
import { apagarTudo, baixarArquivo, gerarBackup, pedirArmazenamentoPersistente, restaurarBackup, ultimoBackup } from '@/lib/backup';
import { carregarDemonstracao } from '@/lib/demo/demo';
import { UFS } from './BoasVindas';
import { AbaAcompanhamento, CartaoModelosFollowup } from './ConfigFunil';
import type { Clinica, ProcedimentoPreco } from '@/lib/tipos';

const ABAS = [
  ['clinica', 'Clínica'],
  ['precos', 'Tabela de preços'],
  ['mensagens', 'Mensagens'],
  ['funil', 'Acompanhamento'],
  ['dicionario', 'Dicionário'],
  ['transcricao', 'Transcrição e IA'],
  ['seguranca', 'Segurança e backup'],
] as const;

export function Configuracoes() {
  const aba = useParams()['*'] || 'clinica';
  return (
    <div>
      <Cabecalho titulo="Ajustes" />
      <nav className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Seções dos ajustes">
        {ABAS.map(([k, r]) => (
          <NavLink key={k} to={`/ajustes/${k}`} className={() => cn('min-h-10 shrink-0 rounded-full border px-4 py-2 text-sm font-medium', aba === k ? 'border-petroleo-700 bg-petroleo-700 text-white' : 'border-linha bg-white')}>
            {r}
          </NavLink>
        ))}
      </nav>
      {aba === 'clinica' && <AbaClinica />}
      {aba === 'precos' && <AbaPrecos />}
      {aba === 'mensagens' && <AbaMensagens />}
      {aba === 'funil' && <AbaAcompanhamento />}
      {aba === 'dicionario' && <AbaDicionario />}
      {aba === 'transcricao' && <AbaTranscricao />}
      {aba === 'seguranca' && <AbaSeguranca />}
    </div>
  );
}

function useClinica() {
  const { dados } = useCarregar(() => config.clinica());
  const [c, setC] = useState<Clinica>();
  useEffect(() => {
    if (dados !== undefined) setC({ ...clinicaPadrao(), ...(dados ?? {}) });
  }, [dados]);
  return [c, setC] as const;
}

function Salvo({ quando }: { quando: number }) {
  return quando ? <span className="text-sm text-emerald-700">✓ Salvo</span> : null;
}

function AbaClinica() {
  const [c, setC] = useClinica();
  const [salvo, setSalvo] = useState(0);
  if (!c) return null;
  const m = (x: Partial<Clinica>) => (setC({ ...c, ...x }), setSalvo(0));
  return (
    <Cartao className="flex flex-col gap-4 p-5">
      <CampoTexto rotulo="Nome da clínica" value={c.nome} onChange={(e) => m({ nome: e.target.value })} />
      <CampoTexto rotulo="Dentista" value={c.dentista} onChange={(e) => m({ dentista: e.target.value })} />
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <CampoTexto rotulo="CRO" value={c.cro} onChange={(e) => m({ cro: e.target.value })} />
        <Campo rotulo="UF" id="uf2">
          <Selecao id="uf2" value={c.uf} onChange={(e) => m({ uf: e.target.value })}>
            <option value="">—</option>
            {UFS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </Selecao>
        </Campo>
      </div>
      <CampoTexto rotulo="WhatsApp da clínica" inputMode="tel" value={c.whatsapp} onChange={(e) => m({ whatsapp: e.target.value })} />
      <Campo rotulo="Logo" id="logo2">
        <div className="flex items-center gap-3">
          {c.logo && <img src={c.logo} alt="Logo atual" className="size-14 rounded-xl border border-linha object-contain" />}
          <input id="logo2" type="file" accept="image/*" className="text-sm" onChange={async (e) => e.target.files?.[0] && m({ logo: await reduzirImagem(e.target.files[0]) })} />
          {c.logo && (
            <Botao variante="fantasma" tamanho="sm" onClick={() => m({ logo: undefined })}>
              Remover
            </Botao>
          )}
        </div>
      </Campo>
      <Campo rotulo="Tom das mensagens" id="tom">
        <Selecao id="tom" value={c.tom} onChange={(e) => m({ tom: e.target.value as Clinica['tom'] })}>
          <option value="formal">Formal</option>
          <option value="acolhedor">Acolhedor</option>
          <option value="descontraido">Descontraído</option>
        </Selecao>
      </Campo>
      <CampoTexto rotulo="Validade padrão do orçamento (dias)" type="number" min={1} value={c.validadeDias} onChange={(e) => m({ validadeDias: Math.max(1, +e.target.value || 15) })} />
      <div className="flex items-center gap-3">
        <Botao onClick={async () => (await config.salvarClinica(c), setSalvo(Date.now()))}>Salvar</Botao>
        <Salvo quando={salvo} />
      </div>
    </Cartao>
  );
}

function AbaPrecos() {
  const { dados } = useCarregar(() => config.precos());
  const [ps, setPs] = useState<ProcedimentoPreco[]>();
  const [aberto, setAberto] = useState<string>();
  const [salvo, setSalvo] = useState(0);
  useEffect(() => {
    if (dados) setPs(dados);
  }, [dados]);
  if (!ps) return null;
  const cats = [...new Set(ps.map((p) => p.categoria))];
  const m = (id: string, x: Partial<ProcedimentoPreco>) => (setPs(ps.map((p) => (p.id === id ? { ...p, ...x } : p))), setSalvo(0));
  const faltando = ps.filter((p) => !p.preco).length;
  return (
    <div className="flex flex-col gap-4">
      <Aviso>
        Preencha os valores da sua clínica. Toque no nome para editar a explicação simples que o paciente vê. {faltando > 0 && <strong>{faltando} ainda sem preço.</strong>}
      </Aviso>
      {cats.map((cat) => (
        <Cartao key={cat} className="divide-y divide-linha">
          <h2 className="px-4 py-3 text-sm font-semibold tracking-wide text-suave uppercase">{cat}</h2>
          {ps
            .filter((p) => p.categoria === cat)
            .map((p) => (
              <div key={p.id} className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <button className="min-w-0 flex-1 text-left" onClick={() => setAberto(aberto === p.id ? undefined : p.id)} aria-expanded={aberto === p.id}>
                    <span className="block font-medium">{p.nome}</span>
                    <span className="block truncate text-sm text-suave">{p.nomeSimples}</span>
                  </button>
                  <PrecoInput valor={p.preco} aoMudar={(v) => m(p.id, { preco: v })} rotulo={`Preço de ${p.nome}`} />
                </div>
                {aberto === p.id && (
                  <div className="mt-3 flex flex-col gap-3">
                    <CampoTexto rotulo="Nome para o paciente" value={p.nomeSimples} onChange={(e) => m(p.id, { nomeSimples: e.target.value })} />
                    <Campo rotulo="Explicação simples" id={`exp-${p.id}`}>
                      <AreaTexto id={`exp-${p.id}`} rows={3} value={p.explicacao} onChange={(e) => m(p.id, { explicacao: e.target.value })} />
                    </Campo>
                    {CATALOGO_POR_ID[p.id] && (p.explicacao !== CATALOGO_POR_ID[p.id].explicacao || p.nomeSimples !== CATALOGO_POR_ID[p.id].nomeSimples) && (
                      <Botao variante="fantasma" tamanho="sm" className="self-start" onClick={() => m(p.id, { explicacao: CATALOGO_POR_ID[p.id].explicacao, nomeSimples: CATALOGO_POR_ID[p.id].nomeSimples })}>
                        Voltar ao texto original
                      </Botao>
                    )}
                  </div>
                )}
              </div>
            ))}
        </Cartao>
      ))}
      <div className="sticky bottom-20 flex items-center gap-3 rounded-2xl border border-linha bg-white/95 p-3 shadow-lg md:bottom-4">
        <Botao tamanho="lg" className="flex-1" onClick={async () => (await config.salvarPrecos(ps), setSalvo(Date.now()))}>
          Salvar tabela
        </Botao>
        <Salvo quando={salvo} />
      </div>
    </div>
  );
}

function PrecoInput({ valor, aoMudar, rotulo }: { valor: number; aoMudar: (v: number) => void; rotulo: string }) {
  const [t, setT] = useState(valor ? (valor / 100).toFixed(2).replace('.', ',') : '');
  return (
    <div className="relative shrink-0">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-suave">R$</span>
      <Entrada aria-label={rotulo} inputMode="decimal" className="w-32 pl-9 text-right" placeholder="0,00" value={t} onChange={(e) => setT(e.target.value)} onBlur={() => aoMudar(lerReais(t))} />
    </div>
  );
}

function AbaMensagens() {
  const [c, setC] = useClinica();
  const [salvo, setSalvo] = useState(0);
  if (!c) return null;
  return (
    <div className="flex flex-col gap-4">
    <Cartao className="flex flex-col gap-4 p-5">
      <Campo rotulo="Mensagem de envio do orçamento" id="msg" dica="Mensagem curta, acolhedora e sem termos técnicos. Sempre dê ao paciente uma saída fácil.">
        <AreaTexto id="msg" rows={9} value={c.modeloMensagemEnvio} onChange={(e) => (setC({ ...c, modeloMensagemEnvio: e.target.value }), setSalvo(0))} />
      </Campo>
      <p className="text-sm text-suave">
        Variáveis: <code>{'{primeiro_nome}'}</code> <code>{'{procedimento_simples}'}</code> <code>{'{valor}'}</code> <code>{'{parcelas}'}</code> <code>{'{clinica}'}</code> <code>{'{dentista}'}</code> <code>{'{link}'}</code>
      </p>
      {!c.modeloMensagemEnvio.includes('{link}') && <Aviso tipo="incerto">A mensagem está sem {'{link}'}: o paciente não vai receber o orçamento.</Aviso>}
      <div className="flex flex-wrap items-center gap-3">
        <Botao onClick={async () => (await config.salvarClinica(c), setSalvo(Date.now()))}>Salvar</Botao>
        <Botao variante="fantasma" onClick={() => setC({ ...c, modeloMensagemEnvio: MENSAGEM_ENVIO_PADRAO })}>
          Voltar ao texto padrão
        </Botao>
        <Salvo quando={salvo} />
      </div>
    </Cartao>
    <CartaoModelosFollowup tom={c.tom} />
    </div>
  );
}

function AbaDicionario() {
  const { dados } = useCarregar(() => config.sinonimos());
  const [frase, setFrase] = useState('');
  const [chave, setChave] = useState('carie');
  const [teste, setTeste] = useState('');
  const lista = dados ?? [];
  const r = teste.trim() ? parsearTranscricao(teste, { sinonimos: lista }) : null;
  const rotuloChave = (k: string) => {
    const e = DICIONARIO_BASE.find((d) => d.chave === k);
    return e?.condicao ? ROTULO_CONDICAO[e.condicao] : nomeProcedimento(k);
  };
  return (
    <div className="flex flex-col gap-4">
      <Aviso>Ensine ao app os termos que você usa. Ex.: se você diz “massinha” para restauração ou “profi” para profilaxia.</Aviso>
      <Cartao className="flex flex-col gap-3 p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <CampoTexto rotulo="Quando eu falar…" value={frase} onChange={(e) => setFrase(e.target.value)} placeholder="ex.: onlay" />
          <Campo rotulo="…entenda como" id="chave">
            <Selecao id="chave" value={chave} onChange={(e) => setChave(e.target.value)}>
              {DICIONARIO_BASE.map((d) => (
                <option key={d.chave} value={d.chave}>
                  {rotuloChave(d.chave)}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Botao disabled={!frase.trim()} onClick={async () => (await config.salvarSinonimos([...lista, { frase: frase.trim(), chave }]), setFrase(''))}>
            Adicionar
          </Botao>
        </div>
        {lista.length > 0 && (
          <ul className="divide-y divide-linha rounded-xl border border-linha">
            {lista.map((s, i) => (
              <li key={i} className="flex items-center justify-between px-3 py-2 text-sm">
                <span>
                  “{s.frase}” → {rotuloChave(s.chave)}
                </span>
                <Botao variante="fantasma" tamanho="sm" onClick={() => void config.salvarSinonimos(lista.filter((_, k) => k !== i))}>
                  Remover
                </Botao>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
      <CartaoCorrecoes />
      <Cartao className="flex flex-col gap-3 p-5">
        <Campo rotulo="Teste uma frase" id="teste">
          <Entrada id="teste" value={teste} onChange={(e) => setTeste(e.target.value)} placeholder="o trinta e seis tem cárie na oclusal, vamos fazer resina" />
        </Campo>
        {r && (
          <div className="text-sm">
            <p className="font-semibold">Achados:</p>
            <ul className="mb-2 list-disc pl-5">
              {r.achados.map((a) => (
                <li key={a.id}>
                  {ROTULO_CONDICAO[a.condicao]} {a.dente ? `no ${a.dente}` : ''} {a.faces.join('')} {a.incerto && '(incerto)'}
                </li>
              ))}
            </ul>
            <p className="font-semibold">Plano:</p>
            <ul className="list-disc pl-5">
              {r.plano.map((p) => (
                <li key={p.id}>
                  {nomeProcedimento(p.procedimento)} {p.dente ? `no ${p.dente}` : ''} {p.faces.join('')} {p.incerto && '(incerto)'}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Cartao>
    </div>
  );
}

/** "Minhas correções": palavras que o transcritor erra sempre do mesmo jeito (ex.: nomes de remédio). */
function CartaoCorrecoes() {
  const { dados } = useCarregar(() => config.correcoes());
  const [de, setDe] = useState('');
  const [para, setPara] = useState('');
  const lista = dados ?? [];
  const teste = de.trim() ? corrigirTranscricao(de) : null;
  return (
    <Cartao className="flex flex-col gap-3 p-5">
      <h2 className="font-semibold">Correções da transcrição</h2>
      <p className="text-sm text-suave">
        Quando o app escrever uma palavra errada do mesmo jeito (por exemplo, um remédio), ensine aqui. Nomes comuns de remédios e siglas como TDAH o app já corrige sozinho, e sempre mostra o que trocou para você conferir.
      </p>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <CampoTexto rotulo="Quando sair escrito…" value={de} onChange={(e) => setDe(e.target.value)} placeholder="ex.: irmãos Jaro" />
        <CampoTexto rotulo="…escreva assim" value={para} onChange={(e) => setPara(e.target.value)} placeholder="ex.: Mounjaro" />
        <Botao disabled={!de.trim() || !para.trim()} onClick={async () => (await config.salvarCorrecoes(juntarCorrecao(lista, { de, para })), setDe(''), setPara(''))}>
          Adicionar
        </Botao>
      </div>
      {teste && teste.trocas.length > 0 && !para && <p className="text-xs text-suave">O app já corrige isso sozinho para “{teste.texto}”.</p>}
      {lista.length > 0 && (
        <ul className="divide-y divide-linha rounded-xl border border-linha">
          {lista.map((c, i) => (
            <li key={i} className="flex items-center justify-between px-3 py-2 text-sm">
              <span>
                “{c.de}” → <strong>{c.para}</strong>
              </span>
              <Botao variante="fantasma" tamanho="sm" onClick={() => void config.salvarCorrecoes(lista.filter((_, k) => k !== i))}>
                Remover
              </Botao>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

function AbaTranscricao() {
  const [c, setC] = useClinica();
  const [prog, setProg] = useState<Progresso | null>(null);
  const [msg, setMsg] = useState('');
  const [cache, setCache] = useState<boolean>();
  const [gpu, setGpu] = useState<{ ok: boolean; f16: boolean }>();
  useEffect(() => {
    void webgpuDisponivel().then(setGpu);
  }, []);
  useEffect(() => {
    if (c) void modeloEmCache(c.modeloWhisper).then(setCache);
  }, [c]);
  if (!c) return null;
  const salvar = (x: Partial<Clinica>) => {
    const n = { ...c, ...x };
    setC(n);
    void config.salvarClinica(n);
  };
  return (
    <div className="flex flex-col gap-4">
      <Cartao className="flex flex-col gap-4 p-5">
        <Campo rotulo="Modo padrão de transcrição" id="motor">
          <Selecao id="motor" value={c.motorTranscricao} onChange={(e) => salvar({ motorTranscricao: e.target.value as Clinica['motorTranscricao'] })}>
            <option value="whisper">Privado: no aparelho (Whisper)</option>
            <option value="navegador" disabled={!reconhecimentoSuportado()}>
              Rápido: reconhecimento do navegador
            </option>
          </Selecao>
        </Campo>
        <Campo rotulo="Modelo do modo Privado" id="modelo">
          <Selecao id="modelo" value={c.modeloWhisper} onChange={(e) => salvar({ modeloWhisper: e.target.value as ModeloWhisper })}>
            {Object.entries(MODELOS_WHISPER).map(([k, v]) => (
              <option key={k} value={k}>
                {v.rotulo} — {v.tamanho}
              </option>
            ))}
          </Selecao>
        </Campo>
        <p className="text-sm text-suave">
          {MODELOS_WHISPER[c.modeloWhisper].nota}. Este aparelho {temWebGPU() ? 'tem WebGPU (mais rápido)' : 'não tem WebGPU: vai usar o modo compatível, mais lento'}. {cache ? '✓ Modelo já baixado.' : 'Ainda não baixado.'}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Botao
            variante="secundario"
            disabled={!!prog}
            onClick={async () => {
              setMsg('');
              setProg({ progresso: 0, baixado: 0, total: 0 });
              try {
                await carregarWhisper(c.modeloWhisper, setProg, setMsg);
                setMsg('Modelo pronto para usar, inclusive sem internet.');
                setCache(true);
              } catch (e) {
                setMsg(`Não foi possível baixar: ${e instanceof Error ? e.message : e}`);
              } finally {
                setProg(null);
              }
            }}
          >
            <Download className="size-4" /> Baixar agora (use o Wi-Fi)
          </Botao>
          {prog && prog.total > 0 && (
            <span className="text-sm text-suave">
              {Math.round(prog.progresso)}% · {formatarMB(prog.baixado)} de {formatarMB(prog.total)}
            </span>
          )}
        </div>
        {msg && <p className="text-sm">{msg}</p>}
        <Aviso tipo="incerto">No modo Rápido, o áudio passa pelo serviço de voz do navegador (Google/Apple). No modo Privado, o áudio nunca sai do aparelho e é descartado depois da transcrição.</Aviso>
      </Cartao>
      <Cartao className="flex flex-col gap-2 p-5">
        <h2 className="font-semibold">IA local (opcional)</h2>
        <p className="text-sm text-suave">
          Usada em “Melhorar com IA local” na revisão. Modelo Qwen2.5 1.5B (licença Apache-2.0), {MODELO_LLM.tamanho} de download, {MODELO_LLM.memoria}.
        </p>
        <p className="text-sm">{gpu === undefined ? 'Verificando…' : gpu.ok ? '✓ Este aparelho tem WebGPU e pode usar a IA local.' : '✗ Este aparelho não tem WebGPU. O leitor automático (sem IA) continua funcionando normalmente.'}</p>
      </Cartao>
    </div>
  );
}

function AbaSeguranca() {
  const { dados: ultimo } = useCarregar(() => ultimoBackup());
  const { dados: persistente } = useCarregar(() => pedirArmazenamentoPersistente());
  const [senha, setSenha] = useState('');
  const [senhaImp, setSenhaImp] = useState('');
  const [arquivo, setArquivo] = useState<File>();
  const [msg, setMsg] = useState('');
  const [pinA, setPinA] = useState('');
  const [pinN, setPinN] = useState('');
  const [msgPin, setMsgPin] = useState('');
  const [ocupado, setOcupado] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <Aviso tipo="alerta" titulo="Importante">
        Os dados ficam só neste aparelho. Se você limpar os dados do navegador, desinstalar o app ou perder o aparelho, <strong>tudo é apagado</strong> — a não ser que você tenha um backup.
      </Aviso>
      {persistente === false && (
        <Aviso tipo="incerto" titulo="O navegador pode apagar os dados sozinho">
          Este navegador não garantiu guardar os dados para sempre (alguns apagam após dias sem uso ou quando falta espaço). Instale o app na tela inicial e faça backup com frequência.
        </Aviso>
      )}
      <Cartao className="flex flex-col gap-3 p-5">
        <h2 className="font-semibold">Fazer backup</h2>
        <p className="text-sm text-suave">Gera um arquivo criptografado. Guarde onde quiser (pendrive, e-mail, nuvem): sem a senha do backup, ninguém consegue abrir. {ultimo ? `Último backup: ${new Date(ultimo).toLocaleString('pt-BR')}.` : 'Você ainda não fez nenhum backup.'}</p>
        <CampoTexto rotulo="Senha do backup (mínimo 8 caracteres)" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
        <Botao
          disabled={senha.length < 8 || ocupado}
          onClick={async () => {
            setOcupado(true);
            const b = await gerarBackup(senha);
            baixarArquivo(b, `odontovoz-backup-${new Date().toISOString().slice(0, 10)}.odontovoz`);
            setOcupado(false);
            setMsg('Backup gerado. Guarde o arquivo e a senha em lugares diferentes.');
          }}
        >
          <Download className="size-4" /> Baixar backup
        </Botao>
      </Cartao>
      <Cartao className="flex flex-col gap-3 p-5">
        <h2 className="font-semibold">Restaurar backup</h2>
        <input type="file" accept=".odontovoz,application/json" onChange={(e) => setArquivo(e.target.files?.[0])} className="text-sm" aria-label="Arquivo de backup" />
        <CampoTexto rotulo="Senha do backup" type="password" value={senhaImp} onChange={(e) => setSenhaImp(e.target.value)} />
        <Botao
          variante="secundario"
          disabled={!arquivo || !senhaImp || ocupado}
          onClick={async () => {
            setOcupado(true);
            try {
              const r = await restaurarBackup(arquivo!, senhaImp);
              setMsg(`Backup restaurado: ${r.pacientes} paciente(s) e ${r.orcamentos} orçamento(s).`);
            } catch (e) {
              setMsg(e instanceof Error ? e.message : String(e));
            } finally {
              setOcupado(false);
            }
          }}
        >
          <Upload className="size-4" /> Restaurar
        </Botao>
      </Cartao>
      {msg && <Aviso>{msg}</Aviso>}
      <Cartao className="flex flex-col gap-3 p-5">
        <h2 className="font-semibold">Trocar PIN</h2>
        <CampoTexto rotulo="PIN atual" type="password" inputMode="numeric" value={pinA} onChange={(e) => setPinA(e.target.value)} />
        <CampoTexto rotulo="Novo PIN (4 a 6 números ou senha de 8+)" type="password" autoComplete="new-password" value={pinN} onChange={(e) => setPinN(e.target.value)} />
        <Botao
          variante="secundario"
          disabled={!pinA || !pinValido(pinN) || ocupado}
          onClick={async () => {
            setOcupado(true);
            const ok = await trocarPin(pinA, pinN);
            setOcupado(false);
            setMsgPin(ok ? 'PIN trocado.' : 'PIN atual incorreto.');
            setPinA('');
            setPinN('');
          }}
        >
          Trocar PIN
        </Botao>
        {msgPin && <p className="text-sm">{msgPin}</p>}
      </Cartao>
      <Cartao className="flex flex-col gap-3 p-5">
        <h2 className="font-semibold">Demonstração</h2>
        <p className="text-sm text-suave">Carrega 5 pacientes de exemplo com orçamentos em todas as etapas, para mostrar o app a colegas.</p>
        <Botao variante="secundario" disabled={ocupado} onClick={async () => (setOcupado(true), await carregarDemonstracao(), setOcupado(false), setMsg('Demonstração carregada.'))}>
          Carregar demonstração
        </Botao>
      </Cartao>
      <Cartao className="flex flex-col gap-3 p-5">
        <h2 className="font-semibold text-red-800">Apagar tudo deste aparelho</h2>
        <Botao variante="perigo" onClick={async () => confirm('Apagar TODOS os dados deste aparelho? Sem backup não há volta.') && (await apagarTudo(), location.reload())}>
          Apagar tudo
        </Botao>
      </Cartao>
      <p className="text-center text-xs text-suave">OdontoVoz · código aberto (licença MIT) · sem servidor, sem mensalidade de IA</p>
    </div>
  );
}
