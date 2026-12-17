/**
 * Taxas de juros do Banco Central, com cópia no nosso banco.
 *
 * - SGS: média do mercado por modalidade, em % ao mês. Tem CDC e leasing para empresas.
 * - Olinda (taxaJuros): média por banco. Para empresas, só publica capital de giro e
 *   similares; não há CDC de bens nem leasing por banco. As taxas já incluem encargos
 *   fiscais e operacionais.
 */
import type { BancoBc, TaxaBanco, TaxaMercado, TaxasBc } from '../motor/taxas.js';
import { sql } from './db.js';

const HORAS_VALIDADE = 12;
const MINUTOS_ENTRE_TENTATIVAS = 15;
const LIMITE_MS = 12_000;
/** Um banco pode não operar toda semana: vale a última taxa dentro desta janela. */
const DIAS_JANELA = 45;

const SERIES = {
  cdcVeiculo: 25447,
  cdcOutro: 25448,
  leasingVeiculo: 25450,
  leasingOutro: 25451,
} as const;
const GIRO_CURTO = '210101';
const GIRO_LONGO = '211101';

/** Nomes conhecidos no lugar da razão social, e primeiro na lista. */
const CONHECIDOS = new Map([
  ['60701190', 'Itaú'],
  ['60746948', 'Bradesco'],
  ['00000000', 'Banco do Brasil'],
  ['00360305', 'Caixa'],
  ['90400888', 'Santander'],
  ['58160789', 'Safra'],
  ['30306294', 'BTG Pactual'],
  ['59588111', 'Banco BV'],
  ['02038232', 'Sicoob'],
  ['62232889', 'Daycoval'],
]);

async function buscar(url: string): Promise<unknown> {
  const r = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(LIMITE_MS),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function taxaValida(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 20;
}

async function buscarSerie(codigo: number): Promise<TaxaMercado> {
  const dados = (await buscar(
    `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados/ultimos/1?formato=json`,
  )) as { data: string; valor: string }[];
  const ultimo = dados.at(-1);
  const taxa = Number(ultimo?.valor);
  if (!ultimo || !taxaValida(taxa)) throw new Error('série sem valor');
  return { taxa, mes: ultimo.data.split('/').reverse().join('-') };
}

interface LinhaOlinda {
  InicioPeriodo: string;
  FimPeriodo: string;
  InstituicaoFinanceira: string;
  TaxaJurosAoMes: number;
  cnpj8: string;
}

type BancoTaxa = TaxaBanco & { id: string; nome: string };

/** A última taxa de cada banco. Sem o filtro de data, a API leva mais de 10 segundos. */
async function buscarBancos(modalidade: string): Promise<BancoTaxa[]> {
  const desde = new Date(Date.now() - DIAS_JANELA * 86_400_000).toISOString().slice(0, 10);
  const filtro = encodeURIComponent(
    `codigoModalidade eq '${modalidade}' and InicioPeriodo ge '${desde}'`,
  );
  const campos = 'InicioPeriodo,FimPeriodo,InstituicaoFinanceira,TaxaJurosAoMes,cnpj8';
  const { value } = (await buscar(
    'https://olinda.bcb.gov.br/olinda/servico/taxaJuros/versao/v2/odata/ConsultaUnificada' +
      `?$format=json&$top=10000&$select=${campos}&$filter=${filtro}`,
  )) as { value: LinhaOlinda[] };

  const porBanco = new Map<string, BancoTaxa>();
  for (const l of value) {
    if (!l.cnpj8 || !taxaValida(l.TaxaJurosAoMes)) continue;
    const atual = porBanco.get(l.cnpj8);
    if (atual && atual.inicio >= l.InicioPeriodo) continue;
    porBanco.set(l.cnpj8, {
      id: l.cnpj8,
      nome: (CONHECIDOS.get(l.cnpj8) ?? l.InstituicaoFinanceira.trim()).slice(0, 60),
      taxa: l.TaxaJurosAoMes,
      inicio: l.InicioPeriodo,
      fim: l.FimPeriodo,
    });
  }
  if (!porBanco.size) throw new Error('nenhum banco na resposta');
  return [...porBanco.values()];
}

/** Devolve a cópia enquanto ela é recente. Se a API falhar, vale a última que funcionou. */
async function comCopia<T>(
  chave: string,
  consultar: () => Promise<T>,
): Promise<{ dados: T | null; antigo: boolean }> {
  const [copia] = await sql<{ dados: T; recente: boolean; aguardar: boolean }>(
    `SELECT dados, atualizado_em > NOW() - make_interval(hours => $2) AS recente,
            tentado_em > NOW() - make_interval(mins => $3) AS aguardar
       FROM calculadora.taxa_bc WHERE chave = $1`,
    [chave, HORAS_VALIDADE, MINUTOS_ENTRE_TENTATIVAS],
  );
  if (copia?.recente) return { dados: copia.dados, antigo: false };
  if (copia?.aguardar) return { dados: copia.dados, antigo: true };

  try {
    const dados = await consultar();
    await sql(
      `INSERT INTO calculadora.taxa_bc (chave, dados) VALUES ($1, $2)
       ON CONFLICT (chave) DO UPDATE SET dados = $2, atualizado_em = NOW(), tentado_em = NOW()`,
      [chave, JSON.stringify(dados)],
    );
    return { dados, antigo: false };
  } catch (e) {
    console.error('[calculadora] Banco Central falhou em', chave, e);
    await sql('UPDATE calculadora.taxa_bc SET tentado_em = NOW() WHERE chave = $1', [chave]);
    return { dados: copia?.dados ?? null, antigo: true };
  }
}

export async function lerTaxas(): Promise<TaxasBc> {
  const serie = (codigo: number) => comCopia(`SGS_${codigo}`, () => buscarSerie(codigo));
  const giro = (codigo: string) => comCopia(`GIRO_${codigo}`, () => buscarBancos(codigo));
  const [cdcV, cdcO, leasingV, leasingO, curto, longo] = await Promise.all([
    serie(SERIES.cdcVeiculo),
    serie(SERIES.cdcOutro),
    serie(SERIES.leasingVeiculo),
    serie(SERIES.leasingOutro),
    giro(GIRO_CURTO),
    giro(GIRO_LONGO),
  ]);

  const bancos = new Map<string, BancoBc>();
  for (const [prazo, lista] of [
    ['longo', longo.dados],
    ['curto', curto.dados],
  ] as const) {
    for (const { id, nome, taxa, inicio, fim } of lista ?? []) {
      const b = bancos.get(id) ?? { id, nome };
      bancos.set(id, { ...b, [prazo]: { taxa, inicio, fim } });
    }
  }
  const ordem = [...CONHECIDOS.keys()];
  const posicao = (b: BancoBc) => (CONHECIDOS.has(b.id) ? ordem.indexOf(b.id) : ordem.length);

  return {
    cdc: { VEICULO: cdcV.dados ?? undefined, OUTRO: cdcO.dados ?? undefined },
    leasing: { VEICULO: leasingV.dados ?? undefined, OUTRO: leasingO.dados ?? undefined },
    bancos: [...bancos.values()].sort(
      (a, b) => posicao(a) - posicao(b) || a.nome.localeCompare(b.nome, 'pt-BR'),
    ),
    incompleto: [cdcV, cdcO, leasingV, leasingO, curto, longo].some((c) => c.antigo),
  };
}
