import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  PoButtonModule,
  PoDialogService,
  PoNotificationService,
  PoPageModule,
} from '@po-ui/ng-components';

import { NOMES_MODALIDADE } from '../../../../motor/tipos';
import { ApiService } from '../../core/api.service';
import { reais } from '../../core/dinheiro';
import { ResumoSimulacao } from '../../core/models';

@Component({
  selector: 'app-simulacoes',
  imports: [DatePipe, RouterLink, PoPageModule, PoButtonModule],
  template: `
    <po-page-default p-title="Simulações salvas">
      @if (lista(); as itens) {
        @for (s of itens; track s.id) {
          <article class="pq-cartao item">
            <div class="texto">
              <a [routerLink]="['/simulacoes', s.id]">{{ s.descricao }}</a>
              <p>
                {{ reais(s.valor) }} em {{ s.prazo }} {{ s.prazo === 1 ? 'mês' : 'meses' }}
                @if (s.melhor) {
                  · menor valor presente: <strong>{{ nomes[s.melhor] ?? s.melhor }}</strong>
                }
              </p>
              <p class="autor">{{ s.autor }}, {{ s.criadoEm | date: 'dd/MM/yyyy HH:mm' }}</p>
            </div>
            @if (s.podeExcluir) {
              <po-button
                p-label="Excluir"
                p-kind="tertiary"
                [p-danger]="false"
                [p-aria-label]="'Excluir ' + s.descricao"
                (p-click)="excluir(s)"
              />
            }
          </article>
        } @empty {
          <section class="pq-cartao">
            <p>Nenhuma simulação salva. <a routerLink="/simular">Fazer a primeira</a></p>
          </section>
        }
      } @else {
        <section class="pq-cartao"><p>Carregando…</p></section>
      }
    </po-page-default>
  `,
  styles: `
    .item {
      display: flex;
      gap: 16px;
      align-items: center;
      justify-content: space-between;
    }
    .texto {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    a {
      color: var(--pq-musgo);
      font-weight: 600;
    }
    .item a {
      font-size: 1.0625rem;
    }
    p {
      margin: 6px 0 0;
      color: var(--pq-musgo-escuro);
      line-height: 1.5;
    }
    .autor {
      margin-top: 2px;
      color: var(--pq-grafite);
      font-size: 0.875rem;
    }
  `,
})
export class Simulacoes implements OnInit {
  private readonly api = inject(ApiService);
  private readonly dialogo = inject(PoDialogService);
  private readonly notificacao = inject(PoNotificationService);

  readonly nomes: Record<string, string> = NOMES_MODALIDADE;
  readonly reais = reais;
  readonly lista = signal<ResumoSimulacao[] | null>(null);

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.api.simulacoes().subscribe({
      next: (l) => this.lista.set(l),
      error: () => this.lista.set([]),
    });
  }

  excluir(s: ResumoSimulacao): void {
    this.dialogo.confirm({
      title: 'Excluir simulação',
      message: `"${s.descricao}" será apagada para todos. Não dá para desfazer.`,
      literals: { confirm: 'Excluir', cancel: 'Cancelar' },
      confirm: () =>
        this.api.excluir(s.id).subscribe(() => {
          this.notificacao.success('Simulação excluída');
          this.carregar();
        }),
    });
  }
}
