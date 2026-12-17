import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from './auth.service';
import { Permissao } from './models';

/** Exige sessão. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.logado()) {
    return router.createUrlTree(['/login']);
  }
  return true;
};

/** Exige uma das permissões do perfil. A API confere de novo: isto só esconde a tela. */
export function permissaoGuard(...permissoes: Permissao[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    return permissoes.some((p) => auth.temPermissao(p)) || inject(Router).createUrlTree(['/']);
  };
}

/** Na tela de login: quem já está logado vai para o início. */
export const anonimoGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return !auth.logado() || inject(Router).createUrlTree(['/']);
};
