import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import type { TaxasBc } from '../../../motor/taxas';
import { NOMES_MODALIDADE, type Entrada, type Vigencia } from '../../../motor/tipos';
import { environment } from '../../environments/environment';
import { Acesso, Aliquota, Lista, ResumoSimulacao, SimulacaoSalva } from './models';

/** Chamadas ao backend da calculadora. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  aliquotas(): Observable<Aliquota[]> {
    return this.http.get<Lista<Aliquota>>(`${this.api}/aliquotas`).pipe(map((r) => r.items));
  }

  gravarAliquota(a: Vigencia & { fonte: string }): Observable<Aliquota[]> {
    return this.http.post<Lista<Aliquota>>(`${this.api}/aliquotas`, a).pipe(map((r) => r.items));
  }

  taxas(): Observable<TaxasBc> {
    return this.http.get<TaxasBc>(`${this.api}/taxas`);
  }

  simulacoes(): Observable<ResumoSimulacao[]> {
    return this.http
      .get<Lista<ResumoSimulacao>>(`${this.api}/simulacoes`)
      .pipe(map((r) => r.items));
  }

  simulacao(id: string): Observable<SimulacaoSalva> {
    return this.http
      .get<SimulacaoSalva>(`${this.api}/simulacao`, { params: { id } })
      .pipe(map(completar));
  }

  salvar(descricao: string, entrada: Entrada): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.api}/simulacoes`, { descricao, entrada });
  }

  excluir(id: number): Observable<unknown> {
    return this.http.delete(`${this.api}/simulacao`, { params: { id } });
  }

  acessos(): Observable<Acesso[]> {
    return this.http.get<Lista<Acesso>>(`${this.api}/acessos`).pipe(map((r) => r.items));
  }

  alterarAcesso(login: string, papel: string): Observable<unknown> {
    return this.http.put(`${this.api}/acessos`, { login, papel });
  }
}

/** Simulações salvas antes da comparação por banco não têm estes campos. */
function completar(s: SimulacaoSalva): SimulacaoSalva {
  const { entrada: e, comparacao: c } = s;
  return {
    ...s,
    entrada: {
      ...e,
      bem: e.bem ?? 'OUTRO',
      bancos: e.bancos ?? [],
      cdc: { ...e.cdc, fonte: e.cdc.fonte ?? '' },
      leasing: { ...e.leasing, fonte: e.leasing.fonte ?? '' },
    },
    comparacao: {
      ...c,
      resultados: c.resultados.map((r) => ({
        ...r,
        id: r.id ?? r.modalidade,
        nome: r.nome ?? NOMES_MODALIDADE[r.modalidade],
        fonte: r.fonte ?? '',
      })),
      pendencias: c.pendencias.map((p) => ({
        ...p,
        nome: p.nome ?? NOMES_MODALIDADE[p.modalidade],
      })),
    },
  };
}
