import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { LoginResponse, Permissao, Usuario } from './models';

const CHAVE_TOKEN = 'calc.token';
const CHAVE_USUARIO = 'calc.usuario';

/**
 * Sessão da calculadora. O token fica no sessionStorage (some ao fechar a aba)
 * e vai no header X-Calc-Token, posto pelo authInterceptor.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly api = environment.apiUrl;

  private readonly _usuario = signal<Usuario | null>(this.lerUsuario());
  readonly usuario = this._usuario.asReadonly();
  readonly logado = computed(() => !!this._usuario() && !!this.token);

  get token(): string | null {
    return sessionStorage.getItem(CHAVE_TOKEN);
  }

  login(login: string, senha: string): Observable<Usuario> {
    return this.http.post<LoginResponse>(`${this.api}/auth/login`, { login, senha }).pipe(
      tap((r) => {
        sessionStorage.setItem(CHAVE_TOKEN, r.token);
        this.definirUsuario(r.usuario);
      }),
      map((r) => r.usuario),
    );
  }

  /** Encerra a sessão no servidor (se possível) e volta para o login. */
  logout(): void {
    const temToken = !!this.token;
    const sair = () => {
      this.limpar();
      this.router.navigate(['/login']);
    };
    if (!temToken) {
      sair();
      return;
    }
    this.http
      .post(`${this.api}/auth/logout`, {})
      .pipe(
        catchError(() => of(null)),
        finalize(sair),
      )
      .subscribe();
  }

  /**
   * Ao abrir o app com um token salvo, confirma a sessão e atualiza
   * perfil e permissões (o administrador pode ter mudado).
   */
  revalidar(): Observable<unknown> {
    if (!this.token) {
      this.limpar();
      return of(null);
    }
    return this.http.get<Usuario>(`${this.api}/auth/me`).pipe(
      tap((u) => this.definirUsuario(u)),
      catchError(() => {
        this.limpar();
        return of(null);
      }),
    );
  }

  temPermissao(permissao: Permissao): boolean {
    return !!this._usuario()?.permissoes?.includes(permissao);
  }

  /** Apaga a sessão local (sem chamar o servidor). */
  limpar(): void {
    sessionStorage.removeItem(CHAVE_TOKEN);
    sessionStorage.removeItem(CHAVE_USUARIO);
    this._usuario.set(null);
  }

  private definirUsuario(u: Usuario): void {
    sessionStorage.setItem(CHAVE_USUARIO, JSON.stringify(u));
    this._usuario.set(u);
  }

  private lerUsuario(): Usuario | null {
    try {
      const txt = sessionStorage.getItem(CHAVE_USUARIO);
      return txt ? (JSON.parse(txt) as Usuario) : null;
    } catch {
      return null;
    }
  }
}
