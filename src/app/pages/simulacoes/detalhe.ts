import { DatePipe } from '@angular/common';
import { Component, ElementRef, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { PoBreadcrumb, PoPageAction, PoPageModule } from '@po-ui/ng-components';

import { ApiService } from '../../core/api.service';
import { imprimir } from '../../core/imprimir';
import { SimulacaoSalva } from '../../core/models';
import { Comparativo } from '../simulacao/comparativo';
import { Premissas } from '../simulacao/premissas';

/** Simulação salva: mostra o resultado gravado, sem recalcular. */
@Component({
  selector: 'app-detalhe',
  imports: [DatePipe, PoPageModule, Comparativo, Premissas],
  template: `
    <po-page-default
      [p-title]="simulacao()?.descricao ?? 'Simulação'"
      [p-breadcrumb]="trilha"
      [p-actions]="acoes"
    >
      <div #folha>
        @if (simulacao(); as s) {
          <section class="pq-cartao">
            <h2>{{ s.descricao }}</h2>
            <p>
              Salva por {{ s.autor }} em {{ s.criadoEm | date: 'dd/MM/yyyy HH:mm' }}, com as
              alíquotas cadastradas naquele momento.
            </p>
            <app-premissas [entrada]="s.entrada" />
          </section>
          <app-comparativo class="comparativo" [comparacao]="s.comparacao" />
          <p class="aviso">
            Simulação de apoio. Vale a proposta formal do banco, da arrendadora ou da locadora.
          </p>
        }
      </div>
    </po-page-default>
  `,
  styles: `
    h2 {
      margin: 0 0 4px;
      color: var(--pq-musgo);
      font-size: 1.125rem;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0 0 16px;
      color: var(--pq-grafite);
      font-size: 0.875rem;
      line-height: 1.5;
    }
    .comparativo {
      margin-top: 16px;
    }
    .aviso {
      margin: 16px 0 0;
    }
  `,
})
export class Detalhe implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  readonly id = input.required<string>();
  readonly simulacao = signal<SimulacaoSalva | null>(null);
  private readonly folha = viewChild.required<ElementRef<HTMLElement>>('folha');

  readonly trilha: PoBreadcrumb = {
    items: [{ label: 'Simulações salvas', link: '/simulacoes' }, { label: 'Simulação' }],
  };
  readonly acoes: PoPageAction[] = [
    {
      label: 'Imprimir ou salvar PDF',
      icon: 'an an-printer',
      action: () => this.imprimir(),
      disabled: () => !this.simulacao(),
    },
    {
      label: 'Usar como base',
      icon: 'an an-copy',
      action: () => this.router.navigate(['/simular'], { queryParams: { base: this.id() } }),
    },
  ];

  ngOnInit(): void {
    this.api.simulacao(this.id()).subscribe({
      next: (s) => this.simulacao.set(s),
      error: () => this.router.navigate(['/simulacoes']),
    });
  }

  imprimir(): void {
    const s = this.simulacao();
    if (s) imprimir(this.folha().nativeElement, s.descricao);
  }
}
