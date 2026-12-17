import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { PoNotificationService } from '@po-ui/ng-components';
import { catchError, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { mensagemErro } from './erro';

/**
 * - Põe o token da sessão (X-Calc-Token) nas chamadas à API.
 * - 401: sessão expirada -> limpa e volta ao login.
 * - Demais erros: mostra a mensagem do servidor numa notificação.
 *   O login trata o próprio erro na tela, sem notificação.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  const auth = inject(AuthService);
  const router = inject(Router);
  const notificacao = inject(PoNotificationService);

  const token = auth.token;
  const pedido = token ? req.clone({ setHeaders: { 'X-Calc-Token': token } }) : req;
  const ehAuth =
    req.url.includes('/auth/login') ||
    req.url.includes('/auth/logout') ||
    req.url.includes('/auth/me');

  return next(pedido).pipe(
    catchError((err: HttpErrorResponse) => {
      if (ehAuth) {
        return throwError(() => err);
      }

      const msg = mensagemErro(err);

      if (err.status === 401) {
        auth.limpar();
        notificacao.warning(msg);
        router.navigate(['/login']);
      } else {
        notificacao.error(msg);
      }
      return throwError(() => err);
    }),
  );
};
