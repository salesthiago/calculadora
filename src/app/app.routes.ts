import { Routes } from '@angular/router';

import { anonimoGuard, authGuard, permissaoGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [anonimoGuard],
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'simular' },
      {
        path: 'simular',
        loadComponent: () => import('./pages/simulacao/simulacao').then((m) => m.Simulacao),
      },
      {
        path: 'simulacoes',
        loadComponent: () => import('./pages/simulacoes/simulacoes').then((m) => m.Simulacoes),
      },
      {
        path: 'simulacoes/:id',
        loadComponent: () => import('./pages/simulacoes/detalhe').then((m) => m.Detalhe),
      },
      {
        path: 'aliquotas',
        loadComponent: () => import('./pages/aliquotas/aliquotas').then((m) => m.Aliquotas),
      },
      {
        path: 'acessos',
        canActivate: [permissaoGuard('ACESSOS')],
        loadComponent: () => import('./pages/acessos/acessos').then((m) => m.Acessos),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
