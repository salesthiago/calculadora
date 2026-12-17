import { Component, computed, input, linkedSignal } from '@angular/core';

import type { Comparacao, Modalidade } from '../../../../motor/tipos';
import { decimal, percentual, reais } from '../../core/dinheiro';
import { Parcelas } from './parcelas';

/** Comparação das modalidades e o detalhe da escolhida. Vira cartões no celular. */
@Component({
  selector: 'app-comparativo',
  imports: [Parcelas],
  template: `
    <section class="pq-cartao">
      <h2>Comparativo (R$)</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Modalidade</th>
            <th scope="col">1ª parcela</th>
            <th scope="col">Última</th>
            <th scope="col">Total pago</th>
            <th scope="col">Valor presente</th>
            <th scope="col">CET ao mês</th>
          </tr>
        </thead>
        <tbody>
          @for (r of comparacao().resultados; track r.id) {
            <tr [class.melhor]="r.id === comparacao().melhor">
              <th scope="row">
                {{ r.nome }}
                @if (r.fonte) {
                  <small>Taxa do Banco Central</small>
                }
                @if (r.id === comparacao().melhor) {
                  <span class="selo">Menor valor presente</span>
                }
              </th>
              <td data-rotulo="1ª parcela">{{ decimal(r.primeira) }}</td>
              <td data-rotulo="Última">{{ decimal(r.ultima) }}</td>
              <td data-rotulo="Total pago">{{ decimal(r.total) }}</td>
              <td data-rotulo="Valor presente" class="forte">
                {{ r.valorPresente === null ? 'Falta o desconto' : decimal(r.valorPresente) }}
              </td>
              <td data-rotulo="CET ao mês">
                {{ r.cetMes === null ? 'Não há' : percentual(r.cetMes) }}
              </td>
            </tr>
          }
        </tbody>
      </table>
      @for (p of comparacao().pendencias; track p.nome) {
        <p class="pendencia">{{ p.nome }}: {{ p.texto }}.</p>
      }
      @if (comparacao().melhor) {
        <p class="nota">
          O menor valor presente é o menor custo em dinheiro de hoje, com as taxas informadas.
        </p>
      }
      @if (ressalva(); as texto) {
        <p class="pendencia">{{ texto }}</p>
      }
    </section>

    @if (atual(); as r) {
      <section class="pq-cartao pq-cartao--quebra">
        <div class="abas nao-imprime" role="group" aria-label="Detalhe da modalidade">
          @for (x of comparacao().resultados; track x.id) {
            <button type="button" [attr.aria-pressed]="x.id === r.id" (click)="escolhida.set(x.id)">
              {{ x.nome }}
            </button>
          }
        </div>
        <h2>Como se chega ao valor: {{ r.nome }}</h2>
        <dl class="conta">
          @for (c of r.composicao; track c.rotulo) {
            <div>
              <dt>{{ c.rotulo }}</dt>
              <dd>{{ reais(c.valor) }}</dd>
            </div>
          }
          <div class="soma">
            <dt>{{ r.base.rotulo }}</dt>
            <dd>{{ reais(r.base.valor) }}</dd>
          </div>
        </dl>
        <dl class="pq-ficha">
          <div>
            <dt>{{ r.nomeTributo }} no contrato</dt>
            <dd>{{ reais(r.tributo) }}</dd>
          </div>
          @if (r.inicial) {
            <div>
              <dt>Pago na contratação</dt>
              <dd>{{ reais(r.inicial) }}</dd>
            </div>
          }
          @if (r.final) {
            <div>
              <dt>Valor residual no fim</dt>
              <dd>{{ reais(r.final) }}</dd>
            </div>
          }
          @if (r.cetAno !== null) {
            <div>
              <dt>CET ao ano</dt>
              <dd>{{ percentual(r.cetAno) }}</dd>
            </div>
          }
        </dl>
        @for (n of r.notas; track n) {
          <p class="nota">{{ n }}</p>
        }
        <app-parcelas [resultado]="r" />
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    h2 {
      margin: 0 0 12px;
      color: var(--pq-musgo);
      font-size: 1.125rem;
      font-weight: 600;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: 12px 6px;
      border-bottom: 1px solid var(--pq-linha);
      color: var(--pq-musgo-escuro);
      text-align: right;
      font-weight: 500;
      white-space: nowrap;
    }
    th:first-child {
      text-align: left;
      font-weight: 600;
      white-space: normal;
    }
    thead th {
      color: var(--pq-grafite);
      font-size: 0.8125rem;
      font-weight: 600;
    }
    small {
      display: block;
      color: var(--pq-grafite);
      font-weight: 400;
    }
    .forte {
      font-weight: 700;
    }
    .melhor > * {
      background: var(--pq-limao-sutil);
    }
    .selo {
      display: block;
      width: fit-content;
      margin-top: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--pq-limao);
      font-size: 0.75rem;
      white-space: nowrap;
    }
    .nota,
    .pendencia {
      margin: 10px 0 0;
      color: var(--pq-grafite);
      font-size: 0.875rem;
      line-height: 1.5;
    }
    .pendencia {
      color: #664b00;
      font-weight: 500;
    }
    .abas {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 20px;
    }
    .abas button {
      min-height: 40px;
      padding: 0 16px;
      border: 0;
      border-radius: 999px;
      background: var(--pq-fundo);
      color: var(--pq-grafite);
      font: 600 0.875rem var(--pq-fonte);
      cursor: pointer;
    }
    .abas button[aria-pressed='true'] {
      background: var(--pq-musgo);
      color: #fff;
    }
    .abas button:focus-visible {
      outline: 3px solid var(--pq-folha);
      outline-offset: 2px;
    }
    .conta {
      max-width: 440px;
      margin: 0 0 20px;
      color: var(--pq-musgo-escuro);
      font-variant-numeric: tabular-nums;
    }
    .conta div {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 6px 0;
    }
    .conta dd {
      margin: 0;
    }
    .conta .soma {
      border-top: 1px solid var(--pq-grafite);
      font-weight: 700;
    }
    @container (max-width: 639px) {
      table,
      tbody,
      tr,
      th,
      td {
        display: block;
      }
      thead {
        display: none;
      }
      tr {
        margin-top: 12px;
        padding: 12px 16px;
        border: 1px solid var(--pq-linha);
        border-radius: var(--pq-raio);
      }
      th,
      td {
        padding: 5px 0;
        border: 0;
      }
      td {
        display: flex;
        justify-content: space-between;
        gap: 12px;
      }
      td::before {
        content: attr(data-rotulo);
        color: var(--pq-grafite);
        font-weight: 400;
      }
      .melhor {
        border-color: var(--pq-folha);
        background: var(--pq-limao-sutil);
      }
    }
  `,
})
export class Comparativo {
  readonly comparacao = input.required<Comparacao>();

  readonly reais = reais;
  readonly decimal = decimal;
  readonly percentual = percentual;

  /** Começa na melhor opção; a escolha da pessoa fica enquanto a modalidade existir. */
  readonly escolhida = linkedSignal<Comparacao, string | undefined>({
    source: this.comparacao,
    computation: (c, anterior) =>
      c.resultados.some((r) => r.id === anterior?.value)
        ? anterior?.value
        : (c.melhor ?? c.resultados[0]?.id),
  });

  /** A comparação fica incompleta enquanto estes tributos não entrarem no motor. */
  readonly ressalva = computed(() => {
    const tem = (m: Modalidade) => this.comparacao().resultados.some((r) => r.modalidade === m);
    const partes = [
      this.comparacao().resultados.some((r) => r.fonte)
        ? 'há taxas médias do Banco Central no lugar de propostas'
        : '',
      tem('LEASING') ? 'o leasing ainda está sem CBS e IBS' : '',
      tem('LOCACAO') ? 'a locação está sem o desconto do crédito de CBS e IBS' : '',
    ].filter(Boolean);
    const lista = new Intl.ListFormat('pt-BR', { type: 'conjunction' }).format(partes);
    return partes.length ? `Antes de decidir: ${lista}.` : '';
  });

  readonly atual = computed(() =>
    this.comparacao().resultados.find((r) => r.id === this.escolhida()),
  );
}
