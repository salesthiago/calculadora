/** Taxas de referência do Banco Central, como o backend entrega e a tela usa. */
import type { TipoBem } from './tipos.js';

export interface TaxaMercado {
  /** % ao mês */
  taxa: number;
  /** Primeiro dia do mês de referência (AAAA-MM-DD). */
  mes: string;
}

export interface TaxaBanco {
  taxa: number;
  inicio: string;
  fim: string;
}

export interface BancoBc {
  /** Raiz do CNPJ. */
  id: string;
  nome: string;
  /** Capital de giro PJ prefixado, até 365 dias. */
  curto?: TaxaBanco;
  /** Capital de giro PJ prefixado, acima de 365 dias. */
  longo?: TaxaBanco;
}

export interface TaxasBc {
  cdc: Partial<Record<TipoBem, TaxaMercado>>;
  leasing: Partial<Record<TipoBem, TaxaMercado>>;
  bancos: BancoBc[];
  /** Alguma consulta falhou: parte dos dados é antiga ou está faltando. */
  incompleto: boolean;
}
