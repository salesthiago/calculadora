import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { PoButtonModule, PoFieldModule, PoButtonType } from '@po-ui/ng-components';

import { AuthService } from '../../core/auth.service';
import { mensagemErro } from '../../core/erro';

@Component({
  selector: 'app-login',
  imports: [FormsModule, PoFieldModule, PoButtonModule],
  template: `
    <main class="login">
      <section class="login__marca">
        <svg
          class="login__curvas"
          viewBox="0 0 600 800"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          @for (c of curvas; track c) {
            <path [attr.d]="c" />
          }
        </svg>
        <div class="login__texto">
          <h1>Calculadora de projetos</h1>
          <p>CDC, leasing e locação lado a lado, com os impostos na conta.</p>
        </div>
      </section>

      <section class="login__acesso">
        <form class="login__form" (ngSubmit)="entrar()">
          <img src="marca/quebec-ambiental.png" width="150" height="50" alt="Quebec Ambiental" />
          <h2>Entrar</h2>

          <po-input
            name="login"
            p-label="Usuário"
            p-icon="an an-user"
            p-required
            p-auto-focus
            [p-show-required]="false"
            [(ngModel)]="login"
          />
          <po-password
            name="senha"
            p-label="Senha"
            p-required
            [p-show-required]="false"
            [(ngModel)]="senha"
          />

          @if (erro()) {
            <p class="pq-erro" role="alert">{{ erro() }}</p>
          }

          <po-button
            p-label="Entrar"
            p-kind="primary"
            [p-type]="tipoSubmit"
            class="login__botao"
            [p-loading]="carregando()"
            [p-disabled]="!login.trim() || !senha"
          />
          <p class="login__ajuda">Use o mesmo usuário e senha do Portal Quebec.</p>
        </form>
      </section>
    </main>
  `,
  styles: `
    .login {
      min-height: 100vh;
      display: grid;
      grid-template-columns: minmax(0, 1.1fr) minmax(400px, 1fr);
      background: var(--pq-superficie);
    }
    .login__marca {
      position: relative;
      overflow: hidden;
      display: flex;
      align-items: flex-start;
      padding: clamp(32px, 6vw, 88px);
      background: var(--pq-limao);
      color: var(--pq-musgo-escuro);
    }
    .login__curvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      fill: none;
      stroke: var(--pq-folha);
      stroke-width: 1.5;
      opacity: 0.32;
    }
    .login__texto {
      position: relative;
      max-width: 26rem;
    }
    .login__texto h1 {
      margin: 0 0 16px;
      font-size: clamp(2rem, 4.2vw, 3.5rem);
      font-weight: 700;
      line-height: 1.08;
      letter-spacing: -0.02em;
    }
    .login__texto p {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 500;
      line-height: 1.5;
    }
    .login__acesso {
      display: grid;
      place-items: center;
      padding: 32px 24px;
    }
    .login__form {
      width: 100%;
      max-width: 360px;
    }
    .login__form img {
      display: block;
      margin-bottom: 40px;
    }
    .login__form h2 {
      margin: 0 0 20px;
      font-size: 1.5rem;
      color: var(--pq-musgo);
    }
    .login__botao {
      display: block;
      margin-top: 12px;
    }
    .login__botao ::ng-deep button {
      width: 100%;
    }
    .login__ajuda {
      margin-top: 20px;
      font-size: 0.875rem;
      line-height: 1.5;
      color: var(--pq-grafite);
    }
    @media (max-width: 860px) {
      .login {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto 1fr;
      }
      .login__marca {
        padding: 28px 24px;
      }
      .login__texto h1 {
        margin-bottom: 8px;
      }
      .login__texto p {
        font-size: 1rem;
      }
      .login__acesso {
        place-items: start center;
      }
      .login__form img {
        margin-bottom: 24px;
      }
    }
  `,
})
export class Login {
  readonly tipoSubmit = PoButtonType.Submit;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Curvas de nível (relevo de terreno) do painel da marca. */
  readonly curvas = Array.from({ length: 13 }, (_, i) => {
    const r = 70 + i * 52;
    return (
      `M ${430 - r} 560 C ${430 - r * 1.05} ${560 - r * 0.75}, ${430 - r * 0.35} ${560 - r * 1.1}, ${430 + r * 0.2} ${560 - r * 0.9}` +
      ` S ${430 + r * 1.15} ${560 - r * 0.45}, ${430 + r} ${560 + r * 0.1}` +
      ` S ${430 + r * 0.3} ${560 + r * 0.95}, ${430 - r * 0.25} ${560 + r * 0.8}` +
      ` S ${430 - r * 0.97} ${560 + r * 0.5}, ${430 - r} 560 Z`
    );
  });

  login = '';
  senha = '';
  readonly carregando = signal(false);
  readonly erro = signal('');

  entrar(): void {
    if (!this.login.trim() || !this.senha || this.carregando()) return;
    this.erro.set('');
    this.carregando.set(true);
    this.auth.login(this.login.trim().toLowerCase(), this.senha).subscribe({
      next: () => {
        this.carregando.set(false);
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.carregando.set(false);
        this.senha = '';
        this.erro.set(mensagemErro(err, 'Não foi possível entrar'));
      },
    });
  }
}
