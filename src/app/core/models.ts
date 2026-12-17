import type { Comparacao, Entrada, Modalidade, Vigencia } from '../../../motor/tipos';

/** As mesmas de server/app.ts. */
export type Permissao = 'SIMULAR' | 'ALIQUOTAS' | 'ACESSOS';

export interface Usuario {
  login: string;
  nome: string;
  papel: string;
  papelDescricao: string;
  permissoes: Permissao[];
}

export interface LoginResponse {
  token: string;
  usuario: Usuario;
}

export interface Lista<T> {
  items: T[];
}

export interface Aliquota extends Vigencia {
  fonte: string;
  alterado_por: string;
}

export interface ResumoSimulacao {
  id: number;
  descricao: string;
  valor: number;
  prazo: number;
  melhor: Modalidade | null;
  autor: string;
  criadoEm: string;
  podeExcluir: boolean;
}

export interface SimulacaoSalva {
  descricao: string;
  entrada: Entrada;
  comparacao: Comparacao;
  autor: string;
  criadoEm: string;
}

export interface Acesso {
  login: string;
  nome: string;
  papel: 'ADM' | 'FISCAL' | 'USUARIO' | '';
}
