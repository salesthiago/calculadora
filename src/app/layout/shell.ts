import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import {
  PoMenuItem,
  PoMenuModule,
  PoToolbarAction,
  PoToolbarModule,
  PoToolbarProfile,
} from '@po-ui/ng-components';

import { AuthService } from '../core/auth.service';

/** Estrutura das telas logadas: barra superior, menu lateral e conteúdo. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, PoToolbarModule, PoMenuModule],
  template: `
    <div class="po-wrapper">
      <po-toolbar
        p-title="Calculadora de projetos"
        [p-profile]="perfil()"
        [p-profile-actions]="acoesPerfil"
      />
      <po-menu
        [p-menus]="menus()"
        [p-filter]="false"
        p-logo="marca/quebec-ambiental.png"
        p-short-logo="marca/simbolo.png"
        p-logo-alt="Quebec Ambiental"
      />
      <router-outlet />
    </div>
  `,
})
export class Shell {
  private readonly auth = inject(AuthService);

  readonly menus = computed<PoMenuItem[]>(() => [
    { label: 'Nova simulação', icon: 'an an-calculator', shortLabel: 'Simular', link: '/simular' },
    {
      label: 'Simulações salvas',
      icon: 'an an-folder-open',
      shortLabel: 'Salvas',
      link: '/simulacoes',
    },
    { label: 'Alíquotas', icon: 'an an-percent', shortLabel: 'Alíquotas', link: '/aliquotas' },
    ...(this.auth.temPermissao('ACESSOS')
      ? [{ label: 'Acessos', icon: 'an an-users', shortLabel: 'Acessos', link: '/acessos' }]
      : []),
  ]);

  readonly perfil = computed<PoToolbarProfile>(() => {
    const u = this.auth.usuario();
    return { title: u?.nome ?? '', subtitle: u ? `${u.login} · ${u.papelDescricao}` : '' };
  });

  readonly acoesPerfil: PoToolbarAction[] = [
    { label: 'Sair', icon: 'an an-sign-out', type: 'danger', action: () => this.auth.logout() },
  ];
}
