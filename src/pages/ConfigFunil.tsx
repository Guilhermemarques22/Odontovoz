/** Ajustes do Modelo 2: cadência de acompanhamento, mensagens de follow-up e página do paciente. */
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AreaTexto, Aviso, Botao, Caixa, Campo, Cartao, Entrada, Selecao } from '@/components/ui';
import { useCarregar } from '@/hooks/useCarregar';
import { CADENCIA_PADRAO, PAGINA_PACIENTE_PADRAO, config } from '@/lib/db/repositorio';
import { ROTULO_ESTAGIO, ROTULO_OBJECAO, VARIAVEIS, temPressao, textoPadrao, type Objecao } from '@/lib/funil/mensagens';
import type { Estagio } from '@/lib/funil/cadencia';
import type { Cadencia, PaginaPaciente, Tom } from '@/lib/tipos';

const DIAS_POSSIVEIS = [1, 2, 3, 5, 7, 10, 14, 21, 30, 45, 60, 90];

function Salvo({ quando }: { quando: number }) {
  return quando ? <span className="text-sm text-emerald-700">✓ Salvo</span> : null;
}

export function AbaAcompanhamento() {
  const { dados } = useCarregar(async () => ({ cad: await config.cadencia(), pag: await config.paginaPaciente() }));
  const [cad, setCad] = useState<Cadencia>();
  const [pag, setPag] = useState<PaginaPaciente>();
  const [salvo, setSalvo] = useState(0);
  useEffect(() => {
    if (dados && !cad) setCad(dados.cad);
    if (dados && !pag) setPag(dados.pag);
  }, [dados, cad, pag]);
  if (!cad || !pag) return null;

  const mudarCad = (c: Cadencia) => (setCad(c), setSalvo(0));
  const mudarPag = (p: PaginaPaciente) => (setPag(p), setSalvo(0));
  const alternarDia = (d: number) => mudarCad({ ...cad, dias: cad.dias.includes(d) ? cad.dias.filter((x) => x !== d) : [...cad.dias, d].sort((a, b) => a - b) });

  return (
    <div className="flex flex-col gap-4">
      <Cartao className="flex flex-col gap-4 p-5">
        <h2 className="font-semibold">Acompanhamento dos orçamentos</h2>
        <Caixa marcado={cad.ativa} aoMudar={(v) => mudarCad({ ...cad, ativa: v })}>
          <strong>Sugerir acompanhamento</strong> na tela Hoje, nos dias abaixo depois do envio do orçamento.
        </Caixa>
        <fieldset disabled={!cad.ativa}>
          <legend className="mb-2 text-sm font-semibold">Dias depois do envio</legend>
          <div className="flex flex-wrap gap-2">
            {DIAS_POSSIVEIS.map((d) => (
              <label key={d} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-linha bg-white px-3.5 text-sm has-checked:border-petroleo-600 has-checked:bg-petroleo-50">
                <input type="checkbox" className="size-4 accent-petroleo-700" checked={cad.dias.includes(d)} onChange={() => alternarDia(d)} />
                {d} {d === 1 ? 'dia' : 'dias'}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-suave">
          Regras fixas, para não incomodar: no máximo 1 mensagem por dia para cada paciente; quem pede para parar sai da lista; orçamento aceito ou recusado por ter ido a outro dentista não recebe acompanhamento.
        </p>
        <Botao variante="fantasma" className="self-start" onClick={() => mudarCad(CADENCIA_PADRAO)}>
          Voltar ao padrão (1, 3, 7, 14 e 60 dias)
        </Botao>
      </Cartao>

      <Cartao className="flex flex-col gap-4 p-5">
        <h2 className="font-semibold">Página do paciente</h2>
        <Caixa marcado={pag.porQueAgora} aoMudar={(v) => mudarPag({ ...pag, porQueAgora: v })}>
          Mostrar <strong>“Por que fazer agora”</strong>: frases gerais e tranquilas sobre cada tipo de tratamento, sem assustar e sem pressa.
        </Caixa>
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold">Perguntas frequentes (até 8)</p>
          {pag.faq.map((f, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-xl border border-linha p-3">
              <div className="flex gap-2">
                <Entrada aria-label={`Pergunta ${i + 1}`} maxLength={120} value={f.p} onChange={(e) => mudarPag({ ...pag, faq: pag.faq.map((x, k) => (k === i ? { ...x, p: e.target.value } : x)) })} />
                <Botao variante="fantasma" aria-label={`Remover pergunta ${i + 1}`} onClick={() => mudarPag({ ...pag, faq: pag.faq.filter((_, k) => k !== i) })}>
                  <Trash2 className="size-4" />
                </Botao>
              </div>
              <AreaTexto aria-label={`Resposta ${i + 1}`} maxLength={400} rows={3} value={f.r} onChange={(e) => mudarPag({ ...pag, faq: pag.faq.map((x, k) => (k === i ? { ...x, r: e.target.value } : x)) })} />
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Botao variante="secundario" tamanho="sm" disabled={pag.faq.length >= 8} onClick={() => mudarPag({ ...pag, faq: [...pag.faq, { p: '', r: '' }] })}>
              <Plus className="size-4" /> Adicionar pergunta
            </Botao>
            <Botao variante="fantasma" tamanho="sm" onClick={() => mudarPag(PAGINA_PACIENTE_PADRAO)}>
              Voltar às perguntas padrão
            </Botao>
          </div>
          <p className="text-xs text-suave">As perguntas vão dentro do link do orçamento. Não coloque dados de pacientes aqui.</p>
        </div>
      </Cartao>

      <div className="sticky bottom-20 flex items-center gap-3 rounded-2xl border border-linha bg-white/95 p-3 shadow-lg md:bottom-4">
        <Botao
          onClick={async () => {
            await config.salvarCadencia(cad);
            await config.salvarPaginaPaciente({ ...pag, faq: pag.faq.filter((f) => f.p.trim() && f.r.trim()) });
            setSalvo(Date.now());
          }}
        >
          Salvar
        </Botao>
        <Salvo quando={salvo} />
      </div>
    </div>
  );
}

type Alvo = Estagio | `objecao_${Objecao}`;
const ALVOS: { chave: Alvo; rotulo: string }[] = [
  ...(['d1', 'd3', 'd7', 'd14', 'd60', 'expirado', 'reativacao', 'revisao', 'aceito'] as Estagio[]).map((e) => ({ chave: e as Alvo, rotulo: ROTULO_ESTAGIO[e] })),
  ...(Object.keys(ROTULO_OBJECAO) as Objecao[]).map((o) => ({ chave: `objecao_${o}` as Alvo, rotulo: `Resposta: ${ROTULO_OBJECAO[o]}` })),
];
const PRECISA_SAIDA = new Set<Alvo>(['d1', 'd3', 'd7', 'd14', 'd60', 'expirado', 'reativacao', 'revisao']);

/** Edição das mensagens de acompanhamento (o texto padrão muda com o tom da clínica). */
export function CartaoModelosFollowup({ tom }: { tom: Tom }) {
  const { dados } = useCarregar(() => config.modelos());
  const [alvo, setAlvo] = useState<Alvo>('d1');
  const [texto, setTexto] = useState('');
  const [salvo, setSalvo] = useState(0);
  const padrao = alvo.startsWith('objecao_') ? textoPadrao({ objecao: alvo.slice(8) as Objecao }, tom) : textoPadrao({ estagio: alvo as Estagio }, tom);
  // recarrega o texto só ao trocar de mensagem/tom ou na primeira carga; qualquer outra
  // gravação no banco (que recarrega `dados`) não pode apagar o que a pessoa está digitando
  const carregou = !!dados;
  useEffect(() => {
    if (dados) setTexto(dados[alvo] ?? padrao);
    setSalvo(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alvo, carregou, tom]);
  if (!dados) return null;
  const pressao = temPressao(texto);
  const personalizado = !!dados[alvo];
  const semSaida = PRECISA_SAIDA.has(alvo) && !/(?<!\p{L})parar(?!\p{L})/iu.test(texto);

  return (
    <Cartao className="flex flex-col gap-4 p-5">
      <h2 className="font-semibold">Mensagens de acompanhamento</h2>
      <Campo rotulo="Qual mensagem" id="alvo">
        <Selecao id="alvo" value={alvo} onChange={(e) => setAlvo(e.target.value as Alvo)}>
          {ALVOS.map((a) => (
            <option key={a.chave} value={a.chave}>
              {a.rotulo}
              {dados[a.chave] ? ' (personalizada)' : ''}
            </option>
          ))}
        </Selecao>
      </Campo>
      <Campo rotulo="Texto" id="txt-fu" dica={personalizado ? 'Você personalizou esta mensagem.' : 'Texto padrão, no tom escolhido na aba Clínica.'}>
        <AreaTexto id="txt-fu" rows={9} value={texto} onChange={(e) => (setTexto(e.target.value), setSalvo(0))} />
      </Campo>
      <p className="text-sm text-suave">
        Variáveis:{' '}
        {VARIAVEIS.map((v) => (
          <code key={v.chave} title={v.descricao} className="mr-1">
            {`{${v.chave}}`}
          </code>
        ))}
      </p>
      {pressao && <Aviso tipo="alerta">O texto tem “{pressao}”, que soa como pressão. Tire essa expressão para poder salvar.</Aviso>}
      {semSaida && <Aviso tipo="alerta">Falta a saída fácil. Inclua, por exemplo: “Se preferir não receber mais mensagens, é só responder parar”.</Aviso>}
      <div className="flex flex-wrap items-center gap-3">
        <Botao
          disabled={!!pressao || semSaida}
          onClick={async () => {
            const novo = { ...dados };
            if (texto.trim() && texto.trim() !== padrao.trim()) novo[alvo] = texto;
            else delete novo[alvo];
            await config.salvarModelos(novo);
            setSalvo(Date.now());
          }}
        >
          Salvar
        </Botao>
        <Botao
          variante="fantasma"
          onClick={async () => {
            const novo = { ...dados };
            delete novo[alvo];
            await config.salvarModelos(novo);
            setTexto(padrao);
          }}
        >
          Voltar ao texto padrão
        </Botao>
        <Salvo quando={salvo} />
      </div>
    </Cartao>
  );
}
