import { Document, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import type { Clinica, Orcamento, Paciente, ProcedimentoPreco } from '../tipos';
import { calcularTotais, descreverDente, formatarData, formatarReais, validadeAte } from './calculo';

const PETROLEO = '#0f5c63';
const s = StyleSheet.create({
  pagina: { padding: 36, fontSize: 10, fontFamily: 'Helvetica', color: '#13282b' },
  topo: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: PETROLEO, paddingBottom: 12, marginBottom: 16 },
  logo: { width: 48, height: 48, marginRight: 12, objectFit: 'contain' },
  clinica: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: PETROLEO },
  sub: { color: '#5b7275', marginTop: 2 },
  titulo: { fontSize: 13, fontFamily: 'Helvetica-Bold', marginBottom: 6 },
  linha: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#dbe6e6', paddingVertical: 6 },
  cab: { flexDirection: 'row', backgroundColor: '#eef8f8', paddingVertical: 6, fontFamily: 'Helvetica-Bold' },
  c1: { flex: 1, paddingHorizontal: 4 },
  c2: { width: 40, textAlign: 'center' },
  c3: { width: 80, textAlign: 'right', paddingRight: 4 },
  totais: { marginTop: 10, alignSelf: 'flex-end', width: 240 },
  tl: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  total: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: PETROLEO },
  caixa: { marginTop: 16, padding: 10, backgroundColor: '#f6f9f9', borderRadius: 4 },
  rodape: { position: 'absolute', bottom: 24, left: 36, right: 36, fontSize: 8, color: '#5b7275', textAlign: 'center' },
});

function DocOrcamento({ o, p, c, precos }: { o: Orcamento; p: Paciente; c: Clinica; precos: ProcedimentoPreco[] }) {
  const t = calcularTotais(o);
  const porId = new Map(precos.map((x) => [x.id, x]));
  const formas = [o.pagamento.pix && 'Pix', o.pagamento.avista && 'à vista', o.pagamento.cartao && `cartão em até ${t.parcelas}x`, o.pagamento.boleto && 'boleto'].filter(Boolean).join(', ');
  return (
    <Document title={`Orçamento - ${p.nome}`} author={c.nome}>
      <Page size="A4" style={s.pagina}>
        <View style={s.topo}>
          {c.logo ? <Image src={c.logo} style={s.logo} /> : null}
          <View>
            <Text style={s.clinica}>{c.nome}</Text>
            <Text style={s.sub}>
              {c.dentista}
              {c.cro ? ` · CRO-${c.uf} ${c.cro}` : ''}
            </Text>
          </View>
        </View>
        <Text style={s.titulo}>Orçamento de tratamento</Text>
        <Text>Paciente: {p.nome}</Text>
        <Text style={s.sub}>
          Emitido em {formatarData(o.enviadoEm ?? o.criadoEm)} · válido até {formatarData(validadeAte(o))}
        </Text>
        <View style={{ marginTop: 14 }}>
          <View style={s.cab}>
            <Text style={s.c1}>Procedimento</Text>
            <Text style={s.c2}>Qtd</Text>
            <Text style={s.c3}>Valor</Text>
          </View>
          {o.itens.map((i) => (
            <View key={i.id} style={s.linha} wrap={false}>
              <View style={s.c1}>
                <Text>{i.nome}</Text>
                <Text style={s.sub}>{[descreverDente(i.dente, i.faces), porId.get(i.procedimento)?.explicacao].filter(Boolean).join(' — ')}</Text>
              </View>
              <Text style={s.c2}>{i.quantidade}</Text>
              <Text style={s.c3}>{formatarReais(i.valorUnit * i.quantidade)}</Text>
            </View>
          ))}
        </View>
        <View style={s.totais}>
          <View style={s.tl}>
            <Text>Subtotal</Text>
            <Text>{formatarReais(t.subtotal)}</Text>
          </View>
          {t.desconto > 0 && (
            <View style={s.tl}>
              <Text>Desconto ({o.descontoPct}%)</Text>
              <Text>- {formatarReais(t.desconto)}</Text>
            </View>
          )}
          <View style={s.tl}>
            <Text style={s.total}>Total</Text>
            <Text style={s.total}>{formatarReais(t.total)}</Text>
          </View>
          {o.pagamento.avista && o.pagamento.descontoAvistaPct > 0 && (
            <View style={s.tl}>
              <Text>À vista / Pix ({o.pagamento.descontoAvistaPct}% off)</Text>
              <Text>{formatarReais(t.avista)}</Text>
            </View>
          )}
          {o.pagamento.cartao && t.parcelas > 1 && (
            <View style={s.tl}>
              <Text>Cartão</Text>
              <Text>
                {t.parcelas}x de {formatarReais(t.parcela)}
              </Text>
            </View>
          )}
        </View>
        <View style={s.caixa}>
          <Text>Formas de pagamento: {formas || 'a combinar'}.</Text>
          {o.observacoes ? <Text style={{ marginTop: 4 }}>{o.observacoes}</Text> : null}
        </View>
        <Text style={s.rodape} fixed>
          {c.nome} · WhatsApp {c.whatsapp} · Orçamento sujeito a reavaliação clínica. Valores válidos até {formatarData(validadeAte(o))}.
        </Text>
      </Page>
    </Document>
  );
}

export async function gerarPdf(o: Orcamento, p: Paciente, c: Clinica, precos: ProcedimentoPreco[]): Promise<Blob> {
  return pdf(<DocOrcamento o={o} p={p} c={c} precos={precos} />).toBlob();
}
