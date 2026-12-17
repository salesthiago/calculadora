import { Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PoFieldModule } from '@po-ui/ng-components';

import { CampoTaxa, taxaVazia } from './campos';

/** Juros ao mês, com a fonte embaixo e o caminho de volta para a taxa do Banco Central. */
@Component({
  selector: 'app-campo-taxa',
  imports: [FormsModule, PoFieldModule],
  template: `
    <po-decimal
      [name]="nome()"
      [p-label]="rotulo()"
      p-placeholder="0,00"
      [p-decimals-length]="4"
      [ngModel]="campo().valor"
      (ngModelChange)="digitar($event)"
    />
    @if (campo().fonte) {
      <p>
        {{ campo().fonte }}.
        @if (campo().comEncargos) {
          Já inclui impostos e encargos.
        }
      </p>
    } @else if (campo().manual) {
      <p>
        Taxa informada por você.
        @if (temReferencia()) {
          <button type="button" (click)="campo.set(vazia())">Usar a do Banco Central</button>
        }
      </p>
    } @else if (ajuda()) {
      <p>{{ ajuda() }}</p>
    }
  `,
  styles: `
    p {
      margin: 0 0 8px;
      color: var(--pq-grafite);
      font-size: 0.8125rem;
      line-height: 1.45;
    }
    button {
      padding: 4px 0;
      border: 0;
      background: none;
      color: var(--pq-musgo);
      font: 600 0.8125rem var(--pq-fonte);
      text-decoration: underline;
      cursor: pointer;
    }
    button:focus-visible {
      outline: 3px solid var(--pq-folha);
    }
  `,
})
export class CampoTaxaComponent {
  readonly campo = model.required<CampoTaxa>();
  readonly nome = input.required<string>();
  readonly rotulo = input('Juros (% a.m.)');
  readonly ajuda = input('');
  readonly temReferencia = input(true);

  readonly vazia = taxaVazia;

  digitar(v: unknown): void {
    const valor = typeof v === 'number' ? v : undefined;
    // o PO UI também avisa quando o valor veio do código: só conta o que mudou
    if (valor === this.campo().valor) return;
    this.campo.set({ valor, manual: true, fonte: '', comEncargos: false });
  }
}
