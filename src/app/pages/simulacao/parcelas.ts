import { Component, computed, input } from '@angular/core';

import type { Resultado } from '../../../../motor/tipos';
import { dataBr, decimal } from '../../core/dinheiro';

/** Tabela de parcelas, com rolagem própria na tela e inteira na impressão. */
@Component({
  selector: 'app-parcelas',
  template: `
    <h3>Parcelas (R$)</h3>
    <div class="rolagem" tabindex="0" role="region" aria-label="Tabela de parcelas">
      <table>
        <thead>
          <tr>
            <th scope="col">Nº</th>
            <th scope="col">Vencimento</th>
            @if (!locacao()) {
              <th scope="col">Amortização</th>
              <th scope="col">Juros</th>
            }
            @if (comTributo()) {
              <th scope="col">{{ resultado().nomeTributo }}</th>
            }
            <th scope="col">Parcela</th>
            @if (!locacao()) {
              <th scope="col">Saldo</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (p of resultado().parcelas; track p.numero) {
            <tr>
              <td>{{ p.numero }}</td>
              <td>{{ data(p.data) }}</td>
              @if (!locacao()) {
                <td>{{ valor(p.amortizacao) }}</td>
                <td>{{ valor(p.juros) }}</td>
              }
              @if (comTributo()) {
                <td>{{ valor(p.tributo) }}</td>
              }
              <td class="forte">{{ valor(p.valor) }}</td>
              @if (!locacao()) {
                <td>{{ valor(p.saldo) }}</td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    h3 {
      margin: 24px 0 8px;
      color: var(--pq-musgo);
      font-size: 1rem;
      font-weight: 600;
    }
    .rolagem {
      max-height: 420px;
      overflow: auto;
      border: 1px solid var(--pq-linha);
      border-radius: var(--pq-raio-campo);
    }
    .rolagem:focus-visible {
      outline: 3px solid var(--pq-folha);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      color: var(--pq-musgo-escuro);
      font-size: 0.875rem;
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: 8px 12px;
      text-align: right;
      white-space: nowrap;
    }
    thead th {
      position: sticky;
      top: 0;
      background: var(--pq-fundo);
      color: var(--pq-grafite);
      font-weight: 600;
    }
    tbody tr + tr td {
      border-top: 1px solid var(--pq-linha);
    }
    .forte {
      font-weight: 600;
    }
    @media print {
      h3 {
        break-after: avoid;
      }
      .rolagem {
        max-height: none;
        overflow: visible;
        border: 0;
      }
      thead th {
        position: static;
      }
      th,
      td {
        padding: 3px 8px;
      }
    }
  `,
})
export class Parcelas {
  readonly resultado = input.required<Resultado>();

  readonly locacao = computed(() => this.resultado().modalidade === 'LOCACAO');
  readonly comTributo = computed(() => this.resultado().parcelas.some((p) => p.tributo > 0));
  readonly data = dataBr;
  readonly valor = decimal;
}
