import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  PoButtonModule,
  PoFieldModule,
  PoModalAction,
  PoModalComponent,
  PoModalModule,
  PoNotificationService,
  PoPageModule,
} from '@po-ui/ng-components';

import { CODIGOS_ALIQUOTA, type CodigoAliquota } from '../../../../motor/tipos';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { hoje } from '../../core/data';
import { dataBr } from '../../core/dinheiro';
import { Aliquota } from '../../core/models';

const TEXTOS: Record<CodigoAliquota, { nome: string; uso: string }> = {
  IOF_DIARIO: { nome: 'IOF diário', uso: 'CDC, por dia, até 365 dias' },
  IOF_ADICIONAL: { nome: 'IOF adicional', uso: 'CDC, uma vez sobre o valor financiado' },
  ISS_LEASING: { nome: 'ISS do leasing', uso: 'Sobre cada contraprestação, se não for informado' },
  CBS: { nome: 'CBS', uso: 'Locação, no mês de cada vencimento' },
  IBS: { nome: 'IBS', uso: 'Locação, no mês de cada vencimento' },
};

@Component({
  selector: 'app-aliquotas',
  imports: [FormsModule, PoPageModule, PoButtonModule, PoModalModule, PoFieldModule],
  template: `
    <po-page-default p-title="Alíquotas">
      <p class="intro">
        Cada alíquota vale da data de início até a véspera da próxima. As simulações salvas não
        mudam quando uma alíquota é alterada.
      </p>
      @for (g of grupos(); track g.codigo) {
        <section class="pq-cartao">
          <header>
            <div>
              <h2>{{ g.nome }}</h2>
              <p>{{ g.uso }}</p>
            </div>
            @if (podeAlterar) {
              <po-button
                p-label="Nova vigência"
                [p-aria-label]="'Nova vigência de ' + g.nome"
                (p-click)="abrir(g.codigo)"
              />
            }
          </header>
          <ul>
            @for (a of g.linhas; track a.inicio) {
              <li [class.atual]="a === g.atual">
                <strong>{{ numero(a.percentual) }}%</strong>
                <span>
                  desde {{ data(a.inicio) }}
                  @if (a === g.atual) {
                    <em>em vigor</em>
                  }
                </span>
                <small>{{ a.fonte }}{{ a.alterado_por ? ' (' + a.alterado_por + ')' : '' }}</small>
              </li>
            }
          </ul>
        </section>
      }
    </po-page-default>

    <po-modal
      #modal
      [p-title]="'Nova vigência: ' + textos[codigo()].nome"
      p-size="sm"
      [p-primary-action]="salvarAcao"
      [p-secondary-action]="cancelarAcao"
    >
      <po-decimal
        name="percentual"
        p-label="Percentual (%)"
        [p-decimals-length]="6"
        [(ngModel)]="percentual"
      />
      <po-datepicker
        name="inicio"
        p-label="Vale a partir de"
        p-format="dd/mm/yyyy"
        [(ngModel)]="inicio"
      />
      <po-input
        name="fonte"
        p-label="Fonte"
        p-placeholder="Lei, decreto ou comunicado"
        [p-maxlength]="200"
        [(ngModel)]="fonte"
      />
      <p class="intro">Repetir uma data de início corrige a alíquota dessa data.</p>
      @if (erro()) {
        <p class="pq-erro" role="alert">{{ erro() }}</p>
      }
    </po-modal>
  `,
  styles: `
    .intro {
      max-width: 70ch;
      margin: 0 0 16px;
      color: var(--pq-grafite);
      line-height: 1.5;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
    }
    h2 {
      margin: 0;
      color: var(--pq-musgo);
      font-size: 1.125rem;
    }
    header p {
      margin: 2px 0 0;
      color: var(--pq-grafite);
      font-size: 0.875rem;
    }
    ul {
      margin: 12px 0 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 110px 230px 1fr;
      gap: 4px 16px;
      align-items: baseline;
      padding: 10px 12px;
      border-top: 1px solid var(--pq-linha);
      color: var(--pq-musgo-escuro);
    }
    .atual {
      background: var(--pq-limao-sutil);
    }
    em {
      margin-left: 6px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--pq-limao);
      font-size: 0.75rem;
      font-style: normal;
      white-space: nowrap;
      font-weight: 600;
    }
    small {
      color: var(--pq-grafite);
      font-size: 0.875rem;
    }
    @media (max-width: 760px) {
      li {
        grid-template-columns: auto 1fr;
      }
      small {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class Aliquotas implements OnInit {
  private readonly api = inject(ApiService);
  private readonly notificacao = inject(PoNotificationService);
  private readonly modal = viewChild.required<PoModalComponent>('modal');

  readonly textos = TEXTOS;
  readonly data = dataBr;
  readonly podeAlterar = inject(AuthService).temPermissao('ALIQUOTAS');
  private readonly lista = signal<Aliquota[]>([]);

  readonly grupos = computed(() =>
    CODIGOS_ALIQUOTA.map((codigo) => {
      const linhas = this.lista()
        .filter((a) => a.codigo === codigo)
        .sort((a, b) => b.inicio.localeCompare(a.inicio));
      return { codigo, ...TEXTOS[codigo], linhas, atual: linhas.find((a) => a.inicio <= hoje()) };
    }),
  );

  readonly codigo = signal<CodigoAliquota>('IOF_DIARIO');
  readonly erro = signal('');
  percentual?: number;
  inicio = '';
  fonte = '';
  readonly salvarAcao: PoModalAction = { label: 'Salvar', action: () => this.salvar() };
  readonly cancelarAcao: PoModalAction = { label: 'Cancelar', action: () => this.modal().close() };

  ngOnInit(): void {
    this.api.aliquotas().subscribe((l) => this.lista.set(l));
  }

  numero(v: number): string {
    return v.toLocaleString('pt-BR', { maximumFractionDigits: 6 });
  }

  abrir(codigo: CodigoAliquota): void {
    this.codigo.set(codigo);
    this.percentual = undefined;
    this.inicio = '';
    this.fonte = '';
    this.erro.set('');
    this.modal().open();
  }

  salvar(): void {
    if (this.salvarAcao.loading) return;
    const { percentual, inicio } = this;
    const fonte = (this.fonte ?? '').trim();
    if (typeof percentual !== 'number' || !inicio || !fonte) {
      this.erro.set('Preencha o percentual, a data e a fonte');
      return;
    }
    this.erro.set('');
    this.salvarAcao.loading = true;
    this.api.gravarAliquota({ codigo: this.codigo(), percentual, inicio, fonte }).subscribe({
      next: (l) => {
        this.salvarAcao.loading = false;
        this.lista.set(l);
        this.modal().close();
        this.notificacao.success('Alíquota gravada');
      },
      error: () => (this.salvarAcao.loading = false),
    });
  }
}
