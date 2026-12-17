import { Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PoButtonModule, PoFieldModule, PoMultiselectOption } from '@po-ui/ng-components';

import type { TaxasBc } from '../../../../motor/taxas';
import { MAXIMO_BANCOS } from '../../../../motor/tipos';
import { CampoTaxaComponent } from './campo-taxa';
import { CampoBanco, novoBanco } from './campos';

/** Escolha dos bancos e a taxa de cada um. */
@Component({
  selector: 'app-bancos',
  imports: [FormsModule, PoFieldModule, PoButtonModule, CampoTaxaComponent],
  template: `
    <section class="pq-cartao">
      <h2>Instituições</h2>
      <po-multiselect
        name="bancos"
        p-label="Bancos para comparar"
        p-placeholder="Itaú, Bradesco, Santander…"
        p-placeholder-search="Procurar banco"
        [p-hide-select-all]="true"
        [p-options]="opcoes()"
        [ngModel]="escolhidos()"
        (ngModelChange)="escolher($event)"
      />
      <div class="outro">
        <po-input
          name="outroBanco"
          p-label="Não está na lista?"
          p-placeholder="Nome da instituição"
          [p-maxlength]="60"
          [(ngModel)]="outro"
        />
        <po-button p-label="Incluir" [p-disabled]="cheio()" (p-click)="incluir()" />
      </div>
      @if (cheio()) {
        <p class="dica">Limite de {{ maximo }} bancos por simulação.</p>
      }
      @if (!bancos().length) {
        <p class="dica">Sem banco escolhido, o cálculo usa a média do mercado.</p>
      }

      @for (b of bancos(); track b.id) {
        <div class="banco">
          <header>
            <h3>{{ b.nome }}</h3>
            <button type="button" [attr.aria-label]="'Tirar ' + b.nome" (click)="tirar(b.id)">
              Tirar
            </button>
          </header>
          @if (cdc()) {
            <app-campo-taxa
              [nome]="'cdc-' + b.id"
              rotulo="Juros do CDC (% a.m.)"
              ajuda="O Banco Central não tem taxa recente deste banco. Informe a da proposta."
              [temReferencia]="temReferencia(b.id)"
              [campo]="b.cdc"
              (campoChange)="mudar(b.id, { cdc: $event })"
            />
          }
          @if (leasing()) {
            <app-campo-taxa
              [nome]="'leasing-' + b.id"
              rotulo="Juros do leasing (% a.m.)"
              ajuda="Opcional. O Banco Central não publica leasing por banco para empresas."
              [temReferencia]="false"
              [campo]="b.leasing"
              (campoChange)="mudar(b.id, { leasing: $event })"
            />
          }
        </div>
      }
      @if (temEstimativa()) {
        <p class="alerta">
          O Banco Central não publica CDC de bens por banco para empresas. As taxas preenchidas são
          de capital de giro, que costuma ser mais caro. Troque pela taxa da proposta quando tiver.
        </p>
      }
    </section>
  `,
  styles: `
    h2,
    h3 {
      margin: 0;
      color: var(--pq-musgo);
      font-size: 1.125rem;
      font-weight: 600;
    }
    h2 {
      margin-bottom: 12px;
    }
    h3 {
      font-size: 1rem;
      overflow-wrap: anywhere;
    }
    .outro {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 12px;
      align-items: end;
    }
    .outro po-button {
      padding-bottom: 8px;
    }
    .banco {
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid var(--pq-linha);
    }
    header {
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    header button {
      min-height: 40px;
      padding: 0 8px;
      border: 0;
      background: none;
      color: var(--pq-musgo);
      font: 600 0.875rem var(--pq-fonte);
      text-decoration: underline;
      cursor: pointer;
    }
    header button:focus-visible {
      outline: 3px solid var(--pq-folha);
    }
    .dica,
    .alerta {
      margin: 8px 0 0;
      color: var(--pq-grafite);
      font-size: 0.875rem;
      line-height: 1.5;
    }
    .alerta {
      margin-top: 12px;
      color: #664b00;
      font-weight: 500;
    }
  `,
})
export class Bancos {
  readonly bancos = model.required<CampoBanco[]>();
  readonly taxas = input.required<TaxasBc | null>();
  readonly cdc = input.required<boolean>();
  readonly leasing = input.required<boolean>();

  readonly maximo = MAXIMO_BANCOS;
  outro = '';

  /** A lista do Banco Central mais os que foram digitados. */
  readonly opcoes = computed<PoMultiselectOption[]>(() => {
    const lista = (this.taxas()?.bancos ?? []).map((b) => ({ value: b.id, label: b.nome }));
    const ids = new Set(lista.map((o) => o.value));
    const digitados = this.bancos()
      .filter((b) => !ids.has(b.id))
      .map((b) => ({ value: b.id, label: b.nome }));
    return [...lista, ...digitados];
  });
  readonly escolhidos = computed(() => this.bancos().map((b) => b.id));
  readonly cheio = computed(() => this.bancos().length >= MAXIMO_BANCOS);
  readonly temEstimativa = computed(
    () => this.cdc() && this.bancos().some((b) => b.cdc.comEncargos),
  );

  temReferencia(id: string): boolean {
    return !!this.taxas()?.bancos.some((b) => b.id === id);
  }

  escolher(ids: string[] | null): void {
    const novos = ids ?? [];
    const atuais = this.escolhidos();
    if (novos.length === atuais.length && novos.every((id) => atuais.includes(id))) return;
    const nomes = new Map(this.opcoes().map((o) => [o.value, o.label]));
    const mantidos = this.bancos().filter((b) => novos.includes(b.id));
    const incluidos = novos
      .filter((id) => !atuais.includes(id))
      .map((id) => novoBanco(id, nomes.get(id) ?? id));
    this.bancos.set([...mantidos, ...incluidos].slice(0, MAXIMO_BANCOS));
  }

  incluir(): void {
    const nome = (this.outro ?? '').trim();
    if (!nome || this.cheio()) return;
    const igual = this.opcoes().find((o) => o.label?.toLowerCase() === nome.toLowerCase());
    const id = String(igual?.value ?? `x-${nome.toLowerCase().slice(0, 38)}`);
    if (!this.bancos().some((b) => b.id === id)) {
      this.bancos.update((l) => [...l, novoBanco(id, igual?.label ?? nome)]);
    }
    this.outro = '';
  }

  tirar(id: string): void {
    this.bancos.update((l) => l.filter((b) => b.id !== id));
  }

  mudar(id: string, parte: Partial<CampoBanco>): void {
    this.bancos.update((l) => l.map((b) => (b.id === id ? { ...b, ...parte } : b)));
  }
}
