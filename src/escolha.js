// Tela de escolha com barra de busca (usada no agendar do dono e do cliente)
import { esc, icone } from './ui.js';
import { semAcento } from './painel-comum.js';

// Tela de escolha por cima da tela de agendar (cliente ou serviço): barra de busca e a
// lista toda. Escolheu, volta com o campo preenchido. O "voltar" do celular fecha.
export function telaEscolha({ titulo, placeholder, itens, filtrar, linha, vazio, topo = '', aoAbrir, aoEscolher }) {
  const tela = document.createElement('div');
  tela.className = 'tela-escolha';
  tela.setAttribute('role', 'dialog');
  tela.setAttribute('aria-label', titulo);
  tela.innerHTML = `
    <div class="te-cabeca">
      <button type="button" class="te-voltar" aria-label="Voltar">${icone('seta')}</button>
      <h2>${esc(titulo)}</h2>
    </div>
    <div class="te-corpo">
      <label class="busca">
        <span class="sr">${esc(placeholder)}</span>
        ${icone('lupa')}
        <input type="search" placeholder="${esc(placeholder)}" autocomplete="off">
      </label>
      ${topo}
      <div class="te-lista"></div>
    </div>`;
  document.body.append(tela);
  document.body.classList.add('com-tela-escolha');
  const busca = tela.querySelector('input[type=search]');
  const elLista = tela.querySelector('.te-lista');

  // Entrada no histórico: o "voltar" do celular fecha esta tela, sem sair da tela de agendar
  history.pushState({ telaEscolha: true }, '');
  let aberta = true;
  const fechar = () => {
    if (!aberta) return;
    aberta = false;
    removeEventListener('popstate', fechar);
    tela.remove();
    document.body.classList.remove('com-tela-escolha');
  };
  addEventListener('popstate', fechar);
  addEventListener('hashchange', fechar, { once: true });
  const voltar = () => { if (aberta) history.back(); };
  const escolher = (item) => { voltar(); fechar(); aoEscolher(item); };

  const listar = () => {
    const termo = semAcento(busca.value.trim());
    const digitos = busca.value.replace(/\D/g, '');
    const achados = termo ? itens.filter((i) => filtrar(i, termo, digitos)) : itens;
    elLista.innerHTML = achados.length ? achados.map(linha).join('') : `<p class="vazio">${esc(vazio)}</p>`;
    elLista.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => {
      escolher(itens.find((i) => i.id === b.dataset.id));
    }));
  };
  busca.addEventListener('input', listar);
  tela.querySelector('.te-voltar').addEventListener('click', voltar);
  listar();
  aoAbrir?.(tela, busca, escolher);
  busca.focus();
}
