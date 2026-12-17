import { Component, computed, input } from '@angular/core';

import { NOMES_MODALIDADE, type Entrada } from '../../../../motor/tipos';
import { dataBr, percentual, reais } from '../../core/dinheiro';

/** O que foi informado, para quem lê o resultado salvo ou impresso. */
@Component({
  selector: 'app-premissas',
  template: `
    <dl class="pq-ficha">
      @for (p of itens(); track p[0]) {
        <div>
          <dt>{{ p[0] }}</dt>
          <dd>{{ p[1] }}</dd>
        </div>
      }
    </dl>
  `,
})
export class Premissas {
  readonly entrada = input.required<Entrada>();

  readonly itens = computed<[string, string][]>(() => {
    const e = this.entrada();
    const lista: [string, string][] = [
      ['Valor do projeto', reais(e.valor)],
      ['Prazo', `${e.prazo} ${e.prazo === 1 ? 'mês' : 'meses'}`],
      ['Data do contrato', dataBr(e.data)],
    ];
    const inclui = (texto: string, valor: string | false | 0 | null) => {
      if (valor) lista.push([texto, valor]);
    };
    /** Taxa, marcada quando é referência do Banco Central. */
    const juros = (t: { taxa: number | null; fonte: string } | null) =>
      t !== null &&
      t.taxa !== null &&
      `${percentual(t.taxa, 4)} ao mês${t.fonte ? ' (Banco Central)' : ''}`;
    const tem = (m: keyof typeof NOMES_MODALIDADE) => e.modalidades.includes(m);
    inclui('Entrada', e.entrada && reais(e.entrada));
    inclui('Taxa de desconto', e.desconto !== null && `${percentual(e.desconto, 4)} ao mês`);
    inclui('Revenda no fim', e.revenda && reais(e.revenda));
    if (tem('CDC_PRICE') || tem('CDC_SAC')) {
      if (!e.bancos.length) inclui('Juros do CDC', juros(e.cdc));
      for (const b of e.bancos) inclui(`Juros do CDC, ${b.banco}`, juros(b.cdc));
      inclui('TAC', e.cdc.tac && reais(e.cdc.tac));
      inclui('Seguro, registro e outros', e.cdc.outros && reais(e.cdc.outros));
      inclui('IOF, TAC e outros', e.cdc.financiar ? 'Financiados' : 'Pagos na contratação');
    }
    if (tem('LEASING')) {
      if (!e.bancos.some((b) => b.leasing)) inclui('Juros do leasing', juros(e.leasing));
      for (const b of e.bancos) inclui(`Juros do leasing, ${b.banco}`, juros(b.leasing));
      inclui('VRG', e.leasing.vrg && percentual(e.leasing.vrg));
      inclui('Tarifa do leasing', e.leasing.tarifa && reais(e.leasing.tarifa));
    }
    if (tem('LOCACAO')) {
      inclui('Aluguel, sem CBS e IBS', e.locacao.aluguel && reais(e.locacao.aluguel));
      inclui('Reajuste', e.locacao.reajuste && `${percentual(e.locacao.reajuste)} ao ano`);
    }
    return lista;
  });
}
