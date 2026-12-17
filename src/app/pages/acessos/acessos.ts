import { Component, OnInit, inject, signal } from '@angular/core';
import { PoNotificationService, PoPageModule } from '@po-ui/ng-components';

import { ApiService } from '../../core/api.service';
import { Acesso } from '../../core/models';

/** Quem, entre os usuários do portal, usa a calculadora. */
@Component({
  selector: 'app-acessos',
  imports: [PoPageModule],
  template: `
    <po-page-default p-title="Acessos">
      <section class="pq-cartao">
        <p>
          Os usuários e as senhas são os do Portal Quebec. Aqui você escolhe quem também usa a
          calculadora. Para criar um usuário, use o portal.
        </p>
        <ul>
          @for (a of lista(); track a.login) {
            <li>
              <label [attr.for]="'papel-' + a.login">
                {{ a.nome }} <small>{{ a.login }}</small>
              </label>
              @if (a.papel === 'ADM') {
                <span>Administrador do portal</span>
              } @else {
                <select [id]="'papel-' + a.login" (change)="mudar(a, $any($event.target))">
                  <option value="" [selected]="!a.papel">Sem acesso</option>
                  <option value="USUARIO" [selected]="a.papel === 'USUARIO'">Simula</option>
                  <option value="FISCAL" [selected]="a.papel === 'FISCAL'">
                    Simula e altera alíquotas
                  </option>
                </select>
              }
            </li>
          }
        </ul>
      </section>
    </po-page-default>
  `,
  styles: `
    p {
      max-width: 70ch;
      margin: 0 0 12px;
      color: var(--pq-grafite);
      line-height: 1.5;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 16px;
      align-items: center;
      justify-content: space-between;
      padding: 12px 0;
      border-top: 1px solid var(--pq-linha);
      color: var(--pq-musgo-escuro);
    }
    label {
      font-weight: 600;
    }
    small {
      margin-left: 6px;
      color: var(--pq-grafite);
      font-weight: 400;
    }
    select {
      min-width: 240px;
      min-height: 44px;
      padding: 0 12px;
      border: 1px solid var(--pq-grafite);
      border-radius: var(--pq-raio-campo);
      background: var(--pq-superficie);
      color: inherit;
      font: 500 0.9375rem var(--pq-fonte);
    }
    select:focus-visible {
      outline: 3px solid var(--pq-folha);
      outline-offset: 1px;
    }
  `,
})
export class Acessos implements OnInit {
  private readonly api = inject(ApiService);
  private readonly notificacao = inject(PoNotificationService);
  readonly lista = signal<Acesso[]>([]);

  ngOnInit(): void {
    this.api.acessos().subscribe((l) => this.lista.set(l));
  }

  mudar(a: Acesso, campo: HTMLSelectElement): void {
    const papel = campo.value as Acesso['papel'];
    campo.disabled = true;
    this.api.alterarAcesso(a.login, papel).subscribe({
      next: () => {
        campo.disabled = false;
        a.papel = papel;
        this.notificacao.success(`Acesso de ${a.nome} alterado`);
      },
      error: () => {
        campo.disabled = false;
        campo.value = a.papel;
      },
    });
  }
}
