import type { BancoBc, TaxasBc } from '../../../../motor/taxas';
import type { Entrada, Modalidade, Proposta, Taxa, TipoBem } from '../../../../motor/tipos';
import { dataBr } from '../../core/dinheiro';

/**
 * Uma taxa na tela. Enquanto a pessoa não mexe (`manual` falso), ela é preenchida com a
 * referência do Banco Central e acompanha o tipo de bem e o prazo.
 */
export interface CampoTaxa {
  valor?: number;
  manual: boolean;
  fonte: string;
  comEncargos: boolean;
}

export interface CampoBanco {
  id: string;
  nome: string;
  cdc: CampoTaxa;
  leasing: CampoTaxa;
}

/** O que a tela edita: dinheiro em reais, percentuais como se lê. */
export interface Campos {
  bem: TipoBem;
  bancos: CampoBanco[];
  valor?: number;
  entrada?: number;
  prazo?: number;
  data?: string;
  desconto?: number;
  revenda?: number;
  modalidades: Modalidade[];
  cdc: CampoTaxa;
  tac?: number;
  outros?: number;
  financiar: boolean;
  iofZero: boolean;
  leasing: CampoTaxa;
  vrg?: number;
  tarifa?: number;
  iss?: number;
  aluguel?: number;
  reajuste?: number;
}

const emCentavos = (v?: number) => Math.round((v ?? 0) * 100);
const emReais = (v: number | null) => (v ? v / 100 : undefined);
/** O campo do PO UI devolve '' ou null quando é apagado. */
const ouNulo = (v: unknown) => (typeof v === 'number' ? v : null);

export function taxaVazia(): CampoTaxa {
  return { manual: false, fonte: '', comEncargos: false };
}

export function novoBanco(id: string, nome: string): CampoBanco {
  return { id, nome, cdc: taxaVazia(), leasing: taxaVazia() };
}

const MESES = 'jan fev mar abr mai jun jul ago set out nov dez'.split(' ');
const mesBr = (data: string) => `${MESES[Number(data.slice(5, 7)) - 1]}/${data.slice(0, 4)}`;

/** Preenche com o Banco Central toda taxa que a pessoa não digitou. */
export function preencher(c: Campos, bc: TaxasBc | null): Campos {
  if (!bc) return c;
  const doBem = c.bem === 'VEICULO' ? 'de veículos' : 'de máquinas e outros bens';

  const geral = (campo: CampoTaxa, tipo: 'cdc' | 'leasing'): CampoTaxa => {
    if (campo.manual) return campo;
    const t = bc[tipo][c.bem];
    if (!t) return taxaVazia();
    const nome = tipo === 'cdc' ? 'financiamento' : 'leasing';
    return {
      valor: t.taxa,
      manual: false,
      comEncargos: false,
      fonte: `Banco Central: média de ${nome} ${doBem} para empresas, ${mesBr(t.mes)}`,
    };
  };

  const doBanco = (b: CampoBanco): CampoBanco => {
    if (b.cdc.manual) return b;
    const achado: BancoBc | undefined = bc.bancos.find((x) => x.id === b.id);
    const longo = (c.prazo ?? 0) > 12;
    const t = longo ? achado?.longo : achado?.curto;
    if (!t) return { ...b, cdc: taxaVazia() };
    return {
      ...b,
      cdc: {
        valor: t.taxa,
        manual: false,
        comEncargos: true,
        fonte:
          `Banco Central: capital de giro ${longo ? 'acima de' : 'até'} 365 dias para empresas, ` +
          `${dataBr(t.inicio)} a ${dataBr(t.fim)}`,
      },
    };
  };

  return {
    ...c,
    cdc: geral(c.cdc, 'cdc'),
    leasing: geral(c.leasing, 'leasing'),
    bancos: c.bancos.map(doBanco),
  };
}

function paraTaxa(c: CampoTaxa): Taxa | null {
  const taxa = ouNulo(c.valor);
  return taxa === null ? null : { taxa, fonte: c.fonte, comEncargos: c.comEncargos };
}

export function paraEntrada(c: Campos): Entrada {
  const aluguel = ouNulo(c.aluguel);
  return {
    bem: c.bem,
    bancos: c.bancos.map((b): Proposta => ({
      id: b.id,
      banco: b.nome,
      cdc: paraTaxa(b.cdc),
      leasing: paraTaxa(b.leasing),
    })),
    valor: emCentavos(c.valor),
    entrada: emCentavos(c.entrada),
    prazo: c.prazo ?? 0,
    data: c.data ?? '',
    desconto: ouNulo(c.desconto),
    revenda: emCentavos(c.revenda),
    modalidades: c.modalidades,
    cdc: {
      taxa: ouNulo(c.cdc.valor),
      fonte: c.cdc.fonte,
      tac: emCentavos(c.tac),
      outros: emCentavos(c.outros),
      financiar: c.financiar,
      iofZero: c.iofZero,
    },
    leasing: {
      taxa: ouNulo(c.leasing.valor),
      fonte: c.leasing.fonte,
      vrg: ouNulo(c.vrg) ?? 0,
      tarifa: emCentavos(c.tarifa),
      iss: ouNulo(c.iss),
    },
    locacao: {
      aluguel: aluguel === null ? null : emCentavos(aluguel),
      reajuste: ouNulo(c.reajuste) ?? 0,
    },
  };
}

/** Taxa digitada continua digitada; a de referência volta a acompanhar o Banco Central. */
function deTaxa(t: { taxa: number | null; fonte: string } | null): CampoTaxa {
  return t && t.taxa !== null && !t.fonte
    ? { valor: t.taxa, manual: true, fonte: '', comEncargos: false }
    : taxaVazia();
}

export function paraCampos(e: Entrada): Campos {
  return {
    bem: e.bem,
    bancos: e.bancos.map((b) => ({
      id: b.id,
      nome: b.banco,
      cdc: deTaxa(b.cdc),
      leasing: deTaxa(b.leasing),
    })),
    valor: emReais(e.valor),
    entrada: emReais(e.entrada),
    prazo: e.prazo,
    data: e.data,
    desconto: e.desconto ?? undefined,
    revenda: emReais(e.revenda),
    modalidades: e.modalidades,
    cdc: deTaxa(e.cdc),
    tac: emReais(e.cdc.tac),
    outros: emReais(e.cdc.outros),
    financiar: e.cdc.financiar,
    iofZero: e.cdc.iofZero,
    leasing: deTaxa(e.leasing),
    vrg: e.leasing.vrg || undefined,
    tarifa: emReais(e.leasing.tarifa),
    iss: e.leasing.iss ?? undefined,
    aluguel: emReais(e.locacao.aluguel),
    reajuste: e.locacao.reajuste || undefined,
  };
}
