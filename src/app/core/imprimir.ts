/**
 * Imprime só o elemento: ele é copiado para o fim do body, e a regra de impressão
 * em styles/_impressao.scss esconde o resto. Imprimir a tela direto cortaria o
 * conteúdo, porque o modal e a página do PO UI têm rolagem própria.
 */
export function imprimir(elemento: HTMLElement, titulo: string): void {
  document.getElementById('pq-impressao')?.remove();
  const folha = document.createElement('div');
  folha.id = 'pq-impressao';
  folha.append(...Array.from(elemento.children, (e) => e.cloneNode(true)));
  document.body.append(folha);

  // o navegador sugere o título como nome do PDF
  const tituloAnterior = document.title;
  document.title = titulo;
  window.addEventListener(
    'afterprint',
    () => {
      folha.remove();
      document.title = tituloAnterior;
    },
    { once: true },
  );
  window.print();
}
