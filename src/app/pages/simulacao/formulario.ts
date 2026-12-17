import { Component, computed, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PoFieldModule } from '@po-ui/ng-components';

import { NOMES_MODALIDADE, type Entrada, type Modalidade } from '../../../../motor/tipos';

/** O que a tela edita: dinheiro em reais; os campos começam vazios, sem taxa sugerida. */
export interface Campos {
  valor?: number;
  entrada?: number;
  prazo?: number;
  data?: string;
  desconto?: number;
  revenda?: number;
  modalidades: Modalidade[];
  cdcTaxa?: number;
  tac?: number;
  outros?: number;
  financiar: boolean;
  iofZero: boolean;
  leasingTaxa?: number;
  vrg?: number;
  tarifa?: number;
  iss?: number;
  aluguel?: number;
  reajuste?: number;
}

const emCentavos = (v?: number) => Math.round((v ?? 0) * 100);
const emReais = (v: number | null) => (v ? v / 100 : undefined);
/** O campo do PO UI devolve '' ou null quando é apagado. */
const ouNulo = (v: unknown) => (typeof v === 'number' ? v : null);

export function paraEntrada(c: Campos): Entrada {
  const aluguel = ouNulo(c.aluguel);
  return {
    valor: emCentavos(c.valor),
    entrada: emCentavos(c.entrada),
    prazo: c.prazo ?? 0,
    data: c.data ?? '',
    desconto: ouNulo(c.desconto),
    revenda: emCentavos(c.revenda),
    modalidades: c.modalidades,
    cdc: {
      taxa: ouNulo(c.cdcTaxa),
      tac: emCentavos(c.tac),
      outros: emCentavos(c.outros),
      financiar: c.financiar,
      iofZero: c.iofZero,
    },
    leasing: {
      taxa: ouNulo(c.leasingTaxa),
      vrg: ouNulo(c.vrg) ?? 0,
      tarifa: emCentavos(c.tarifa),
      iss: ouNulo(c.iss),
    },
    locacao: {
      aluguel: aluguel === null ? null : emCentavos(aluguel),
      reajuste: ouNulo(c.reajuste) ?? 0,
    },
  };
}

export function paraCampos(e: Entrada): Campos {
  return {
    valor: emReais(e.valor),
    entrada: emReais(e.entrada),
    prazo: e.prazo,
    data: e.data,
    desconto: e.desconto ?? undefined,
    revenda: emReais(e.revenda),
    modalidades: e.modalidades,
    cdcTaxa: e.cdc.taxa ?? undefined,
    tac: emReais(e.cdc.tac),
    outros: emReais(e.cdc.outros),
    financiar: e.cdc.financiar,
    iofZero: e.cdc.iofZero,
    leasingTaxa: e.leasing.taxa ?? undefined,
    vrg: e.leasing.vrg || undefined,
    tarifa: emReais(e.leasing.tarifa),
    iss: e.leasing.iss ?? undefined,
    aluguel: emReais(e.locacao.aluguel),
    reajuste: e.locacao.reajuste || undefined,
  };
}

/** Dados do projeto e as condições de cada modalidade escolhida. */
@Component({
  selector: 'app-formulario',
  imports: [FormsModule, PoFieldModule],
  template: `
    <section class="pq-cartao">
      <h2>Projeto</h2>
      <div class="grade">
        <po-decimal
          class="largo"
          name="valor"
          p-label="Valor do projeto (R$)"
          p-placeholder="0,00"
          [ngModel]="c().valor"
          (ngModelChange)="mudar({ valor: $event })"
        />
        <po-decimal
          name="entrada"
          p-label="Entrada (R$)"
          p-placeholder="0,00"
          [ngModel]="c().entrada"
          (ngModelChange)="mudar({ entrada: $event })"
        />
        <po-number
          name="prazo"
          p-label="Prazo (meses)"
          [p-min]="1"
          [p-max]="420"
          [ngModel]="c().prazo"
          (ngModelChange)="mudar({ prazo: $event })"
        />
        <po-datepicker
          name="data"
          p-label="Data do contrato"
          p-format="dd/mm/yyyy"
          [ngModel]="c().data"
          (ngModelChange)="mudar({ data: $event })"
        />
        <po-decimal
          name="desconto"
          p-label="Desconto (% a.m.)"
          p-placeholder="0,00"
          [p-decimals-length]="4"
          [ngModel]="c().desconto"
          (ngModelChange)="mudar({ desconto: $event })"
        />
        <po-decimal
          class="largo"
          name="revenda"
          p-label="Valor de revenda do bem no fim (R$)"
          p-placeholder="0,00"
          [ngModel]="c().revenda"
          (ngModelChange)="mudar({ revenda: $event })"
        />
      </div>
      <p class="dica">
        O desconto traz os pagamentos a valor de hoje. Use o custo de capital da empresa.
      </p>
    </section>

    <section class="pq-cartao">
      <h2 id="modalidades">Modalidades</h2>
      <div class="chips" role="group" aria-labelledby="modalidades">
        @for (m of todas; track m) {
          <button type="button" [attr.aria-pressed]="tem(m)" (click)="alternar(m)">
            {{ nomes[m] }}
          </button>
        }
      </div>

      @if (temCdc()) {
        <h3>CDC</h3>
        <div class="grade">
          <po-decimal
            name="cdcTaxa"
            p-label="Juros (% a.m.)"
            p-placeholder="0,00"
            [p-decimals-length]="4"
            [ngModel]="c().cdcTaxa"
            (ngModelChange)="mudar({ cdcTaxa: $event })"
          />
          <po-decimal
            name="tac"
            p-label="TAC (R$)"
            p-placeholder="0,00"
            [ngModel]="c().tac"
            (ngModelChange)="mudar({ tac: $event })"
          />
          <po-decimal
            class="largo"
            name="outros"
            p-label="Seguro, registro e outros (R$)"
            p-placeholder="0,00"
            [ngModel]="c().outros"
            (ngModelChange)="mudar({ outros: $event })"
          />
        </div>
        <label class="marca">
          <input
            type="checkbox"
            name="financiar"
            [checked]="c().financiar"
            (change)="mudar({ financiar: !c().financiar })"
          />
          Financiar IOF, TAC e outros
        </label>
        <label class="marca">
          <input
            type="checkbox"
            name="iofZero"
            [checked]="c().iofZero"
            (change)="mudar({ iofZero: !c().iofZero })"
          />
          IOF zero (FINAME e linhas isentas)
        </label>
      }

      @if (tem('LEASING')) {
        <h3>Leasing</h3>
        <div class="grade">
          <po-decimal
            name="leasingTaxa"
            p-label="Juros (% a.m.)"
            p-placeholder="0,00"
            [p-decimals-length]="4"
            [ngModel]="c().leasingTaxa"
            (ngModelChange)="mudar({ leasingTaxa: $event })"
          />
          <po-decimal
            name="vrg"
            p-label="Residual, VRG (%)"
            p-placeholder="0,00"
            [ngModel]="c().vrg"
            (ngModelChange)="mudar({ vrg: $event })"
          />
          <po-decimal
            name="tarifa"
            p-label="Tarifa inicial (R$)"
            p-placeholder="0,00"
            [ngModel]="c().tarifa"
            (ngModelChange)="mudar({ tarifa: $event })"
          />
          <po-decimal
            name="iss"
            p-label="ISS (%)"
            p-placeholder="Da tabela"
            [ngModel]="c().iss"
            (ngModelChange)="mudar({ iss: $event })"
          />
        </div>
      }

      @if (tem('LOCACAO')) {
        <h3>Locação</h3>
        <div class="grade">
          <po-decimal
            name="aluguel"
            p-label="Aluguel (R$/mês)"
            p-placeholder="Sem CBS e IBS"
            [ngModel]="c().aluguel"
            (ngModelChange)="mudar({ aluguel: $event })"
          />
          <po-decimal
            name="reajuste"
            p-label="Reajuste (% a.a.)"
            p-placeholder="0,00"
            [ngModel]="c().reajuste"
            (ngModelChange)="mudar({ reajuste: $event })"
          />
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    h2,
    h3 {
      margin: 0 0 12px;
      color: var(--pq-musgo);
      font-size: 1.125rem;
      font-weight: 600;
    }
    h3 {
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid var(--pq-linha);
      font-size: 1rem;
    }
    .grade {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 16px;
      align-items: end;
    }
    .largo {
      grid-column: 1 / -1;
    }
    .dica {
      margin: 4px 0 0;
      color: var(--pq-grafite);
      font-size: 0.875rem;
      line-height: 1.5;
    }
    .chips {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }
    .chips button {
      min-height: 44px;
      border: 1.5px solid var(--pq-linha);
      border-radius: 999px;
      background: var(--pq-superficie);
      color: var(--pq-grafite);
      font: 600 0.9375rem var(--pq-fonte);
      cursor: pointer;
    }
    .chips button[aria-pressed='true'] {
      border-color: var(--pq-folha);
      background: var(--pq-limao-claro);
      color: var(--pq-musgo-escuro);
    }
    .chips button:focus-visible {
      outline: 3px solid var(--pq-folha);
      outline-offset: 2px;
    }
    .marca {
      display: flex;
      gap: 10px;
      align-items: center;
      min-height: 40px;
      color: var(--pq-musgo-escuro);
      cursor: pointer;
    }
    .marca input {
      flex: none;
      width: 18px;
      height: 18px;
      margin: 0;
      accent-color: var(--pq-musgo);
    }
  `,
})
export class Formulario {
  readonly c = model.required<Campos>();

  readonly nomes = NOMES_MODALIDADE;
  readonly todas = Object.keys(NOMES_MODALIDADE) as Modalidade[];
  readonly temCdc = computed(() => this.tem('CDC_PRICE') || this.tem('CDC_SAC'));

  tem(m: Modalidade): boolean {
    return this.c().modalidades.includes(m);
  }

  mudar(parte: Partial<Campos>): void {
    this.c.update((c) => ({ ...c, ...parte }));
  }

  alternar(m: Modalidade): void {
    const atuais = this.c().modalidades;
    this.mudar({
      modalidades: atuais.includes(m) ? atuais.filter((x) => x !== m) : [...atuais, m],
    });
  }
}
