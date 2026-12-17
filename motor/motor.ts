/**
 * Motor de cálculo: funções puras, sem Angular e sem banco. O mesmo código roda na
 * tela (resposta imediata) e no backend, que recalcula antes de salvar.
 */
import {
  MAXIMO_BANCOS,
  NOMES_MODALIDADE,
  type CodigoAliquota,
  type Comparacao,
  type Entrada,
  type Modalidade,
  type Parcela,
  type Pendencia,
  type Proposta,
  type Resultado,
  type Taxa,
  type Vigencia,
} from './tipos.js';

/** Decreto 6.306/2007, art. 7º, § 1º: o IOF diário não passa de 365 dias. */
const LIMITE_DIAS_IOF = 365;
const DIA_MS = 86_400_000;
export const PRAZO_MAXIMO = 420;

/** Erro de dado informado: a mensagem vai direto para a tela. */
export class ErroDeCalculo extends Error {}

// ---------------------------------------------------------------------------
// Apoio
// ---------------------------------------------------------------------------

/** Arredonda para centavo; a folga evita que 0,5 vire 0,49999... em ponto flutuante. */
function centavos(x: number): number {
  return Math.round(x + 1e-6);
}

function emMs(data: string): number {
  const [a, m, d] = data.split('-').map(Number);
  return Date.UTC(a, m - 1, d);
}

export function dataValida(data: unknown): data is string {
  if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  return new Date(emMs(data)).toISOString().slice(0, 10) === data;
}

/** Mesmo dia, `meses` depois. Dia 31 cai no último dia dos meses curtos. */
export function somarMeses(data: string, meses: number): string {
  const [a, m, d] = data.split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(a, m + meses, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ultimoDia))).toISOString().slice(0, 10);
}

export function aliquotaEm(vigencias: Vigencia[], codigo: CodigoAliquota, data: string): number {
  let achada: Vigencia | undefined;
  for (const v of vigencias) {
    if (v.codigo === codigo && v.inicio <= data && (!achada || v.inicio > achada.inicio)) {
      achada = v;
    }
  }
  if (!achada) {
    throw new ErroDeCalculo(
      `Não há alíquota cadastrada para ${data.split('-').reverse().join('/')} (${codigo})`,
    );
  }
  return achada.percentual;
}

/** Valor de hoje de uma série: fluxo[0] é a contratação, fluxo[k] é o mês k. */
function valorPresente(fluxo: number[], taxaMes: number): number {
  return fluxo.reduce((s, v, k) => s + v / (1 + taxaMes) ** k, 0);
}

/** Taxa mensal que iguala o recebido aos pagamentos (bisseção: o VP só cai com a taxa). */
function taxaInterna(recebido: number, pagamentos: number[]): number {
  if (pagamentos.reduce((s, v) => s + v, 0) <= recebido) return 0;
  let baixo = 0;
  let alto = 1;
  while (valorPresente([0, ...pagamentos], alto) > recebido && alto < 1e6) alto *= 2;
  for (let i = 0; i < 200; i++) {
    const meio = (baixo + alto) / 2;
    if (valorPresente([0, ...pagamentos], meio) > recebido) baixo = meio;
    else alto = meio;
  }
  return (baixo + alto) / 2;
}

/** Parcela fixa que paga `principal` e deixa `residual` para o fim. */
function parcelaFixa(principal: number, taxa: number, prazo: number, residual = 0): number {
  if (taxa === 0) return (principal - residual) / prazo;
  return ((principal - residual / (1 + taxa) ** prazo) * taxa) / (1 - (1 + taxa) ** -prazo);
}

// ---------------------------------------------------------------------------
// CDC
// ---------------------------------------------------------------------------

/** Resultado ainda sem banco: quem compara completa a identificação. */
type Calculado = Omit<Resultado, 'id' | 'nome' | 'fonte'>;

type Sistema = 'CDC_PRICE' | 'CDC_SAC';

function cronograma(
  sistema: Sistema,
  principal: number,
  taxa: number,
  prazo: number,
  data: string,
): Parcela[] {
  const fixa = centavos(
    sistema === 'CDC_PRICE' ? parcelaFixa(principal, taxa, prazo) : principal / prazo,
  );
  let saldo = principal;
  return Array.from({ length: prazo }, (_, i) => {
    const juros = centavos(saldo * taxa);
    // a última parcela absorve os centavos do arredondamento
    const amortizacao =
      i === prazo - 1 ? saldo : sistema === 'CDC_PRICE' ? fixa - juros : Math.min(fixa, saldo);
    saldo -= amortizacao;
    return {
      numero: i + 1,
      data: somarMeses(data, i + 1),
      amortizacao,
      juros,
      tributo: 0,
      valor: amortizacao + juros,
      saldo,
    };
  });
}

/** IOF de crédito com principal definido: sobre a amortização de cada parcela. */
function iof(parcelas: Parcela[], data: string, diaria: number, adicional: number): number {
  const inicio = emMs(data);
  const total = parcelas.reduce((soma, p) => {
    const dias = Math.round((emMs(p.data) - inicio) / DIA_MS);
    return (
      soma + p.amortizacao * (adicional / 100 + (diaria / 100) * Math.min(dias, LIMITE_DIAS_IOF))
    );
  }, 0);
  return centavos(total);
}

function calcularCdc(sistema: Sistema, e: Entrada, t: Taxa, vigencias: Vigencia[]): Calculado {
  const { outros, financiar } = e.cdc;
  // encargos que já estão na taxa não entram de novo
  const tac = t.comEncargos ? 0 : e.cdc.tac;
  const iofZero = t.comEncargos || e.cdc.iofZero;
  const taxa = t.taxa / 100;
  const liberado = e.valor - e.entrada;
  const diaria = iofZero ? 0 : aliquotaEm(vigencias, 'IOF_DIARIO', e.data);
  const adicional = iofZero ? 0 : aliquotaEm(vigencias, 'IOF_ADICIONAL', e.data);

  const semIof = liberado + (financiar ? tac + outros : 0);
  let principal = semIof;
  let parcelas = cronograma(sistema, principal, taxa, e.prazo, e.data);
  let imposto = iof(parcelas, e.data, diaria, adicional);
  if (financiar) {
    // IOF financiado também paga IOF: repete até o valor estabilizar no centavo
    for (let i = 0; i < 60 && principal !== semIof + imposto; i++) {
      principal = semIof + imposto;
      parcelas = cronograma(sistema, principal, taxa, e.prazo, e.data);
      imposto = iof(parcelas, e.data, diaria, adicional);
    }
    imposto = principal - semIof;
  }

  const custos = imposto + tac + outros;
  const inicial = e.entrada + (financiar ? 0 : custos);
  const pagamentos = parcelas.map((p) => p.valor);
  const cet = taxaInterna(liberado - (financiar ? 0 : custos), pagamentos);

  const composicao = [{ rotulo: 'Valor do projeto', valor: e.valor }];
  if (e.entrada) composicao.push({ rotulo: 'Entrada', valor: -e.entrada });
  if (financiar) {
    if (tac) composicao.push({ rotulo: 'TAC', valor: tac });
    if (outros) composicao.push({ rotulo: 'Seguro, registro e outros', valor: outros });
    if (!t.comEncargos) composicao.push({ rotulo: 'IOF', valor: imposto });
  }

  const notas = [
    t.comEncargos
      ? 'A taxa do Banco Central já inclui impostos e encargos. O IOF e a TAC não foram somados de novo.'
      : iofZero
        ? 'IOF com alíquota zero, conforme informado.'
        : `IOF em vigor na data do contrato: ${pct(diaria)} ao dia, até 365 dias, mais ${pct(adicional)}.`,
  ];
  if (!financiar && custos) notas.push('IOF, TAC e outros custos pagos na contratação.');

  return {
    modalidade: sistema,
    composicao,
    base: { rotulo: 'Valor financiado', valor: principal },
    notas,
    tributo: imposto,
    nomeTributo: 'IOF',
    final: 0,
    parcelas,
    ...fechar(e, inicial, pagamentos, true),
    cetMes: cet * 100,
    cetAno: ((1 + cet) ** 12 - 1) * 100,
  };
}

// ---------------------------------------------------------------------------
// Leasing financeiro
// ---------------------------------------------------------------------------

function calcularLeasing(e: Entrada, t: Taxa, vigencias: Vigencia[]): Calculado {
  const { tarifa } = e.leasing;
  const taxa = t.taxa / 100;
  const iss = e.leasing.iss ?? aliquotaEm(vigencias, 'ISS_LEASING', e.data);
  const arrendado = e.valor - e.entrada;
  const vrg = centavos((e.valor * e.leasing.vrg) / 100);

  const contraprestacao = centavos(parcelaFixa(arrendado, taxa, e.prazo, vrg));
  if (contraprestacao <= 0) {
    throw new ErroDeCalculo('O valor residual do leasing é maior que o valor arrendado');
  }
  const issParcela = centavos((contraprestacao * iss) / 100);

  let saldo = arrendado;
  const parcelas: Parcela[] = Array.from({ length: e.prazo }, (_, i) => {
    const ultima = i === e.prazo - 1;
    const juros = ultima ? contraprestacao - (saldo - vrg) : centavos(saldo * taxa);
    const amortizacao = contraprestacao - juros;
    saldo -= amortizacao;
    return {
      numero: i + 1,
      data: somarMeses(e.data, i + 1),
      amortizacao,
      juros,
      tributo: issParcela,
      valor: contraprestacao + issParcela,
      saldo,
    };
  });

  const pagamentos = parcelas.map((p, i) => p.valor + (i === e.prazo - 1 ? vrg : 0));
  const cet = taxaInterna(arrendado - tarifa, pagamentos);
  const composicao = [{ rotulo: 'Valor do projeto', valor: e.valor }];
  if (e.entrada) composicao.push({ rotulo: 'Entrada', valor: -e.entrada });

  const notas = [
    `ISS de ${pct(iss)} somado a cada contraprestação. A alíquota depende do município.`,
    'CBS e IBS do leasing ainda não entram na conta. Confirme com a arrendadora.',
  ];
  if (vrg) notas.unshift(`Valor residual (VRG) de ${reais(vrg)} pago com a última parcela.`);

  return {
    modalidade: 'LEASING',
    composicao,
    base: { rotulo: 'Valor arrendado', valor: arrendado },
    notas,
    tributo: issParcela * e.prazo,
    nomeTributo: 'ISS',
    final: vrg,
    parcelas,
    ...fechar(e, e.entrada + tarifa, pagamentos, true),
    ultima: contraprestacao + issParcela,
    cetMes: cet * 100,
    cetAno: ((1 + cet) ** 12 - 1) * 100,
  };
}

// ---------------------------------------------------------------------------
// Locação
// ---------------------------------------------------------------------------

function calcularLocacao(e: Entrada, vigencias: Vigencia[]): Calculado {
  const aluguel = e.locacao.aluguel ?? 0;
  const reajuste = e.locacao.reajuste / 100;

  const parcelas: Parcela[] = Array.from({ length: e.prazo }, (_, i) => {
    const data = somarMeses(e.data, i + 1);
    const base = centavos(aluguel * (1 + reajuste) ** Math.floor(i / 12));
    // cada mês usa a alíquota em vigor no vencimento
    const cbsIbs = aliquotaEm(vigencias, 'CBS', data) + aliquotaEm(vigencias, 'IBS', data);
    const tributo = centavos((base * cbsIbs) / 100);
    return {
      numero: i + 1,
      data,
      amortizacao: 0,
      juros: 0,
      tributo,
      valor: base + tributo,
      saldo: 0,
    };
  });

  const primeira = parcelas[0];
  const notas = [
    'O bem volta para a locadora no fim do contrato.',
    'Sem descontar o crédito de CBS e IBS que a empresa pode aproveitar.',
  ];
  if (e.entrada) notas.push('A entrada não se aplica à locação.');

  return {
    modalidade: 'LOCACAO',
    composicao: [
      { rotulo: 'Aluguel', valor: aluguel },
      { rotulo: 'CBS e IBS', valor: primeira.tributo },
    ],
    base: { rotulo: 'Primeira mensalidade', valor: primeira.valor },
    notas,
    tributo: parcelas.reduce((s, p) => s + p.tributo, 0),
    nomeTributo: 'CBS e IBS',
    final: 0,
    parcelas,
    ...fechar(
      e,
      0,
      parcelas.map((p) => p.valor),
      false,
    ),
    cetMes: null,
    cetAno: null,
  };
}

// ---------------------------------------------------------------------------
// Comparação
// ---------------------------------------------------------------------------

/** Totais comuns a todas as modalidades. */
function fechar(e: Entrada, inicial: number, pagamentos: number[], ficaComOBem: boolean) {
  const fluxo = [inicial, ...pagamentos];
  if (ficaComOBem) fluxo[fluxo.length - 1] -= e.revenda;
  return {
    inicial,
    primeira: pagamentos[0],
    ultima: pagamentos[pagamentos.length - 1],
    total: inicial + pagamentos.reduce((s, v) => s + v, 0),
    valorPresente: e.desconto === null ? null : centavos(valorPresente(fluxo, e.desconto / 100)),
  };
}

/** Confere os dados gerais. Devolve o problema ou vazio. */
export function validar(e: Entrada): string {
  const dinheiro = (v: number) => Number.isSafeInteger(v) && v >= 0 && v <= 1e13;
  const taxa = (v: number | null, max: number) =>
    v === null || (Number.isFinite(v) && v >= 0 && v <= max);

  if (!dinheiro(e.valor) || e.valor === 0) return 'Informe o valor do projeto';
  if (!dinheiro(e.entrada) || e.entrada >= e.valor) {
    return 'A entrada deve ser menor que o valor do projeto';
  }
  if (!Number.isInteger(e.prazo) || e.prazo < 1 || e.prazo > PRAZO_MAXIMO) {
    return `Informe um prazo de 1 a ${PRAZO_MAXIMO} meses`;
  }
  if (!dataValida(e.data)) return 'Informe a data do contrato';
  if (!taxa(e.desconto, 20)) return 'A taxa de desconto deve ficar entre 0% e 20% ao mês';
  if (!dinheiro(e.revenda)) return 'Valor de revenda inválido';
  if (!e.modalidades.length) return 'Escolha ao menos uma modalidade';
  if (!taxa(e.cdc.taxa, 20) || !taxa(e.leasing.taxa, 20)) {
    return 'A taxa de juros deve ficar entre 0% e 20% ao mês';
  }
  if (!dinheiro(e.cdc.tac) || !dinheiro(e.cdc.outros) || !dinheiro(e.leasing.tarifa)) {
    return 'Tarifa inválida';
  }
  const liberado = e.valor - e.entrada;
  if (e.cdc.tac + e.cdc.outros >= liberado || e.leasing.tarifa >= liberado) {
    return 'As tarifas não podem passar do valor financiado';
  }
  if (!Number.isFinite(e.leasing.vrg) || e.leasing.vrg < 0 || e.leasing.vrg > 100) {
    return 'O valor residual deve ficar entre 0% e 100%';
  }
  if (!taxa(e.leasing.iss, 100)) return 'ISS inválido';
  if (e.locacao.aluguel !== null && !dinheiro(e.locacao.aluguel)) return 'Aluguel inválido';
  if (!Number.isFinite(e.locacao.reajuste) || Math.abs(e.locacao.reajuste) > 100) {
    return 'Reajuste inválido';
  }
  if (e.bancos.length > MAXIMO_BANCOS) return `Escolha até ${MAXIMO_BANCOS} bancos`;
  if (new Set(e.bancos.map((b) => b.id)).size !== e.bancos.length) return 'Banco repetido';
  for (const b of e.bancos) {
    if (!b.id || b.id.length > 40 || !b.banco || b.banco.length > 60) return 'Banco inválido';
    for (const t of [b.cdc, b.leasing]) {
      if (t && (!taxa(t.taxa, 20) || t.fonte.length > 160)) {
        return `A taxa de ${b.banco} deve ficar entre 0% e 20% ao mês`;
      }
    }
  }
  return '';
}

interface Calculo {
  modalidade: Modalidade;
  banco: Proposta | null;
  taxa: Taxa | null;
  falta: string;
}

/** Tudo o que deve ser calculado: cada modalidade, uma vez por banco quando houver. */
function calculos(e: Entrada): Calculo[] {
  const lista: Calculo[] = [];
  const geral = (g: { taxa: number | null; fonte: string }): Taxa | null =>
    g.taxa === null ? null : { taxa: g.taxa, fonte: g.fonte, comEncargos: false };

  for (const modalidade of ['CDC_PRICE', 'CDC_SAC'] as const) {
    if (!e.modalidades.includes(modalidade)) continue;
    if (e.bancos.length) {
      for (const banco of e.bancos) {
        lista.push({ modalidade, banco, taxa: banco.cdc, falta: 'Informe a taxa do CDC' });
      }
    } else {
      lista.push({
        modalidade,
        banco: null,
        taxa: geral(e.cdc),
        falta: 'Informe a taxa do CDC',
      });
    }
  }
  if (e.modalidades.includes('LEASING')) {
    // poucos bancos têm leasing: sem nenhuma taxa por banco, vale a taxa geral
    const comLeasing = e.bancos.filter((b) => b.leasing);
    for (const banco of comLeasing.length ? comLeasing : [null]) {
      lista.push({
        modalidade: 'LEASING',
        banco,
        taxa: banco ? banco.leasing : geral(e.leasing),
        falta: 'Informe a taxa do leasing',
      });
    }
  }
  if (e.modalidades.includes('LOCACAO')) {
    lista.push({
      modalidade: 'LOCACAO',
      banco: null,
      taxa: e.locacao.aluguel ? { taxa: 0, fonte: '', comEncargos: false } : null,
      falta: 'Informe o aluguel mensal',
    });
  }
  return lista;
}

export function comparar(e: Entrada, vigencias: Vigencia[]): Comparacao {
  const problema = validar(e);
  if (problema) throw new ErroDeCalculo(problema);

  const resultados: Resultado[] = [];
  const pendencias: Pendencia[] = [];
  for (const { modalidade, banco, taxa, falta } of calculos(e)) {
    const nome = NOMES_MODALIDADE[modalidade] + (banco ? `, ${banco.banco}` : '');
    if (!taxa) {
      pendencias.push({ nome, modalidade, texto: falta });
      continue;
    }
    try {
      const r =
        modalidade === 'LEASING'
          ? calcularLeasing(e, taxa, vigencias)
          : modalidade === 'LOCACAO'
            ? calcularLocacao(e, vigencias)
            : calcularCdc(modalidade, e, taxa, vigencias);
      if (taxa.fonte) r.notas.unshift(`Taxa de ${pct(taxa.taxa)} ao mês. ${taxa.fonte}.`);
      const id = modalidade + (banco ? `:${banco.id}` : '');
      resultados.push({ id, nome, fonte: taxa.fonte, ...r });
    } catch (erro) {
      if (!(erro instanceof ErroDeCalculo)) throw erro;
      pendencias.push({ nome, modalidade, texto: erro.message });
    }
  }

  let melhor: Resultado | null = null;
  if (e.desconto !== null && resultados.length > 1) {
    melhor = resultados.reduce((a, b) =>
      (b.valorPresente ?? Infinity) < (a.valorPresente ?? Infinity) ? b : a,
    );
  }
  return {
    resultados,
    pendencias,
    melhor: melhor?.id ?? null,
    melhorNome: melhor?.nome ?? null,
  };
}

function pct(v: number): string {
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 6 })}%`;
}

function reais(v: number): string {
  return (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
