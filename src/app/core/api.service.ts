import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import type { Entrada, Vigencia } from '../../../motor/tipos';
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

  simulacoes(): Observable<ResumoSimulacao[]> {
    return this.http
      .get<Lista<ResumoSimulacao>>(`${this.api}/simulacoes`)
      .pipe(map((r) => r.items));
  }

  simulacao(id: string): Observable<SimulacaoSalva> {
    return this.http.get<SimulacaoSalva>(`${this.api}/simulacao`, { params: { id } });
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
