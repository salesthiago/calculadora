import {
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  PoButtonModule,
  PoFieldModule,
  PoModalAction,
  PoModalComponent,
  PoModalModule,
  PoNotificationService,
  PoPageModule,
} from '@po-ui/ng-components';

import { ErroDeCalculo, comparar } from '../../../../motor/motor';
import type { TaxasBc } from '../../../../motor/taxas';
import type { Comparacao } from '../../../../motor/tipos';
import { ApiService } from '../../core/api.service';
import { hoje } from '../../core/data';
import { Aliquota } from '../../core/models';
import { Comparativo } from './comparativo';
import { Campos, paraCampos, paraEntrada, preencher, taxaVazia } from './campos';
import { Formulario } from './formulario';

type Calculo = { comparacao: Comparacao } | { aviso: string };

@Component({
  selector: 'app-simulacao',
  imports: [
    FormsModule,
    PoPageModule,
    PoButtonModule,
    PoModalModule,
    PoFieldModule,
    Formulario,
    Comparativo,
  ],
  template: `
    <po-page-default p-title="Nova simulação">
      <div class="duas">
        <form (ngSubmit)="irAoResultado()">
          @if (avisoTaxas()) {
            <p class="aviso" role="status">{{ avisoTaxas() }}</p>
          }
          <app-formulario [(c)]="campos" [taxas]="taxas()" />
          <div class="ir">
            <po-button p-label="Ver comparativo" p-kind="primary" (p-click)="irAoResultado()" />
          </div>
        </form>

        <div #resultado class="resultado" aria-live="polite">
          @if (comparacao(); as c) {
            <app-comparativo [comparacao]="c" />
            @if (c.resultados.length) {
              <div class="acoes">
                <po-button p-label="Salvar simulação" p-kind="primary" (p-click)="abrirSalvar()" />
              </div>
            }
          } @else {
            <section class="pq-cartao vazio">
              <i class="an an-calculator" aria-hidden="true"></i>
              <p>{{ aviso() }}</p>
            </section>
          }
        </div>
      </div>
    </po-page-default>

    <po-modal
      #modal
      p-title="Salvar simulação"
      p-size="sm"
      [p-primary-action]="salvarAcao"
      [p-secondary-action]="cancelarAcao"
    >
      <po-input
        name="descricao"
        p-label="Nome da simulação"
        p-placeholder="Ex.: Caminhão compactador, filial Goiânia"
        [p-maxlength]="80"
        [(ngModel)]="descricao"
      />
      @if (erro()) {
        <p class="pq-erro" role="alert">{{ erro() }}</p>
      }
    </po-modal>
  `,
  styles: `
    .duas {
      display: grid;
      grid-template-columns: minmax(0, 360px) minmax(0, 1fr);
      gap: 16px;
      align-items: start;
    }
    .aviso {
      margin: 0 0 12px;
      color: var(--pq-grafite);
      font-size: 0.875rem;
      line-height: 1.5;
    }
    .ir {
      display: none;
    }
    .acoes {
      margin-top: 16px;
    }
    .vazio {
      display: grid;
      justify-items: center;
      gap: 12px;
      padding: 64px 24px;
      color: var(--pq-grafite);
      text-align: center;
    }
    .vazio i {
      font-size: 40px;
      color: var(--pq-folha);
    }
    .vazio p {
      margin: 0;
    }
    @media (min-width: 1181px) {
      /* o comparativo fica à vista enquanto a pessoa preenche o formulário */
      .resultado {
        position: sticky;
        top: 0;
        max-height: calc(100vh - 160px);
        overflow-y: auto;
      }
    }
    @media (max-width: 1180px) {
      .duas {
        grid-template-columns: minmax(0, 1fr);
      }
      .ir {
        display: block;
        margin-top: 16px;
      }
    }
  `,
})
export class Simulacao implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly notificacao = inject(PoNotificationService);

  /** ?base=ID: começa com os dados de uma simulação salva. */
  readonly base = input<string>();

  private readonly painel = viewChild.required<ElementRef<HTMLElement>>('resultado');
  private readonly modal = viewChild.required<PoModalComponent>('modal');

  readonly campos = signal<Campos>({
    bem: 'VEICULO',
    bancos: [],
    cdc: taxaVazia(),
    leasing: taxaVazia(),
    data: hoje(),
    modalidades: ['CDC_PRICE', 'CDC_SAC', 'LEASING', 'LOCACAO'],
    financiar: true,
    iofZero: false,
  });
  readonly taxas = signal<TaxasBc | null>(null);
  readonly avisoTaxas = signal('Buscando as taxas do Banco Central…');
  private readonly aliquotas = signal<Aliquota[] | null>(null);

  private readonly calculo = computed<Calculo>(() => {
    const aliquotas = this.aliquotas();
    if (!aliquotas) return { aviso: 'Carregando as alíquotas…' };
    try {
      return { comparacao: comparar(paraEntrada(this.campos()), aliquotas) };
    } catch (e) {
      if (e instanceof ErroDeCalculo) return { aviso: e.message };
      throw e;
    }
  });
  readonly comparacao = computed(() => {
    const c = this.calculo();
    return 'comparacao' in c ? c.comparacao : null;
  });
  readonly aviso = computed(() => {
    const c = this.calculo();
    return 'aviso' in c ? c.aviso : '';
  });

  descricao = '';
  readonly erro = signal('');
  readonly salvarAcao: PoModalAction = { label: 'Salvar', action: () => this.salvar() };
  readonly cancelarAcao: PoModalAction = { label: 'Cancelar', action: () => this.modal().close() };

  ngOnInit(): void {
    this.api.aliquotas().subscribe((a) => this.aliquotas.set(a));
    this.api.taxas().subscribe({
      next: (t) => {
        this.taxas.set(t);
        this.campos.update((c) => preencher(c, t));
        this.avisoTaxas.set(
          t.incompleto
            ? 'O Banco Central não respondeu a todas as consultas. Algumas taxas podem ser antigas ou estar em branco.'
            : '',
        );
      },
      error: () =>
        this.avisoTaxas.set('Não foi possível buscar as taxas do Banco Central. Digite as taxas.'),
    });
    const base = this.base();
    if (base) {
      this.api
        .simulacao(base)
        .subscribe((s) => this.campos.set(preencher(paraCampos(s.entrada), this.taxas())));
    }
  }

  irAoResultado(): void {
    // rola só o conteúdo: scrollIntoView moveria também a estrutura do PO UI (barra e menu)
    const painel = this.painel().nativeElement;
    const area = painel.closest('.po-page-content');
    const topo = painel.getBoundingClientRect().top - (area?.getBoundingClientRect().top ?? 0);
    area?.scrollBy({ top: topo, behavior: 'smooth' });
  }

  abrirSalvar(): void {
    this.erro.set('');
    this.modal().open();
  }

  salvar(): void {
    if (this.salvarAcao.loading) return;
    const descricao = (this.descricao ?? '').trim();
    this.erro.set(descricao ? '' : 'Dê um nome para a simulação');
    if (!descricao) return;

    this.salvarAcao.loading = true;
    this.api.salvar(descricao, paraEntrada(this.campos())).subscribe({
      next: ({ id }) => {
        this.salvarAcao.loading = false;
        this.modal().close();
        this.notificacao.success('Simulação salva');
        this.router.navigate(['/simulacoes', id]);
      },
      error: () => (this.salvarAcao.loading = false),
    });
  }
}
