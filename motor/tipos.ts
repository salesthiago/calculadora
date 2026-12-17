/**
 * Contrato do motor de cálculo. Valores em reais são sempre CENTAVOS inteiros, e
 * percentuais são números como se lê na tela (1,8% = 1.8).
 */
export type Modalidade = 'CDC_PRICE' | 'CDC_SAC' | 'LEASING' | 'LOCACAO';

export const NOMES_MODALIDADE: Record<Modalidade, string> = {
  CDC_PRICE: 'CDC Price',
  CDC_SAC: 'CDC SAC',
  LEASING: 'Leasing',
  LOCACAO: 'Locação',
};

export type CodigoAliquota = 'IOF_DIARIO' | 'IOF_ADICIONAL' | 'CBS' | 'IBS' | 'ISS_LEASING';

export const CODIGOS_ALIQUOTA: CodigoAliquota[] = [
  'IOF_DIARIO',
  'IOF_ADICIONAL',
  'ISS_LEASING',
  'CBS',
  'IBS',
];

/** Uma alíquota vale de `inicio` até a véspera do início seguinte do mesmo código. */
export interface Vigencia {
  codigo: CodigoAliquota;
  percentual: number;
  /** AAAA-MM-DD */
  inicio: string;
}

/** Uma taxa de juros e de onde ela veio. */
export interface Taxa {
  /** % ao mês */
  taxa: number;
  /** Texto da fonte quando é referência do Banco Central; vazio quando foi informada. */
  fonte: string;
  /** A taxa já traz impostos e encargos: o IOF e a TAC não são somados de novo. */
  comEncargos: boolean;
}

/** O que cada banco cobra. Sem taxa, a modalidade não é calculada para ele. */
export interface Proposta {
  /** Raiz do CNPJ, ou um código próprio quando o banco foi digitado. */
  id: string;
  banco: string;
  cdc: Taxa | null;
  leasing: Taxa | null;
}

export const MAXIMO_BANCOS = 6;

export type TipoBem = 'VEICULO' | 'OUTRO';

export interface Entrada {
  /** Escolhe a média do Banco Central que serve de referência. */
  bem: TipoBem;
  /** Com bancos, o CDC é calculado para cada um, e não com a taxa geral. */
  bancos: Proposta[];
  valor: number;
  entrada: number;
  prazo: number;
  /** Data do contrato (AAAA-MM-DD). A primeira parcela vence um mês depois. */
  data: string;
  /** % ao mês, para trazer os pagamentos a valor de hoje. null: sem valor presente. */
  desconto: number | null;
  /** Quanto o bem deve valer no fim do prazo. Só conta para quem fica com ele. */
  revenda: number;
  modalidades: Modalidade[];
  cdc: {
    taxa: number | null;
    /** Ver Taxa.fonte. */
    fonte: string;
    tac: number;
    /** Seguro, registro e outros custos pagos na contratação. */
    outros: number;
    /** IOF, TAC e outros entram no valor financiado. */
    financiar: boolean;
    /** FINAME e outras linhas com alíquota zero. */
    iofZero: boolean;
  };
  leasing: {
    taxa: number | null;
    fonte: string;
    /** % do valor do bem, pago com a última parcela. */
    vrg: number;
    tarifa: number;
    /** % sobre a contraprestação. null: usa a alíquota da tabela. */
    iss: number | null;
  };
  locacao: {
    /** Mensal, sem CBS e IBS. */
    aluguel: number | null;
    /** % ao ano, aplicado a cada 12 meses. */
    reajuste: number;
  };
}

export interface Parcela {
  numero: number;
  data: string;
  amortizacao: number;
  juros: number;
  tributo: number;
  valor: number;
  saldo: number;
}

export interface Composicao {
  rotulo: string;
  valor: number;
}

export interface Resultado {
  /** Modalidade, mais o banco quando houver. Único na comparação. */
  id: string;
  /** Como aparece na tela: "CDC Price, Itaú". */
  nome: string;
  modalidade: Modalidade;
  /** Fonte da taxa quando é referência do Banco Central, e não proposta. */
  fonte: string;
  /** Como se chegou ao valor financiado (ou à mensalidade). */
  composicao: Composicao[];
  /** O total da composição. */
  base: Composicao;
  notas: string[];
  tributo: number;
  nomeTributo: string;
  /** Pago na contratação: entrada e custos não financiados. */
  inicial: number;
  /** Pago com a última parcela, além dela (VRG). */
  final: number;
  primeira: number;
  ultima: number;
  total: number;
  /** Já descontado o valor de revenda, quando a empresa fica com o bem. */
  valorPresente: number | null;
  /** % ao mês. null na locação. */
  cetMes: number | null;
  cetAno: number | null;
  parcelas: Parcela[];
}

export interface Pendencia {
  nome: string;
  modalidade: Modalidade;
  texto: string;
}

export interface Comparacao {
  resultados: Resultado[];
  pendencias: Pendencia[];
  /** id do resultado de menor valor presente, quando há ao menos dois para comparar. */
  melhor: string | null;
  melhorNome: string | null;
}
