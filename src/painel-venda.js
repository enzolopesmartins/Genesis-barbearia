// Venda de produto no balcão (botão + do painel): cliente opcional, produtos com
// quantidade, como pagou e pronto. Baixa o estoque e entra no Resumo, aba Produtos.
import {
  app, esc, reais, enviar, erroTela, icone, toast,
} from './ui.js';
import { telaEscolha } from './escolha.js';
import { abas, cabecaVoltar, semAcento } from './painel-comum.js';
import { FORMAS, nomeForma } from './painel-caixa.js';
import { linhaCliente, abrirEscolhaCliente } from './painel-marcar.js';
import * as dados from './dados.js';

const arred = (n) => Math.round(n * 100) / 100;

export async function telaVenda() {
  app.innerHTML = `
    ${abas('#/painel/venda')}
    <div class="estreito" id="venda">
      ${cabecaVoltar('Venda de produto', '#/painel')}
      <p class="sub">Para quem comprou um produto no balcão. O estoque baixa sozinho.</p>
      <div id="venda-conteudo"><p class="carregando">Carregando…</p></div>
    </div>`;
  const el = app.querySelector('#venda-conteudo');

  let clientes = [];
  let produtos = [];
  try {
    [clientes, produtos] = await Promise.all([dados.listarClientes(), dados.listarProdutos()]);
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível carregar. Confira a internet e tente de novo.</p>';
    return;
  }
  if (!produtos.length) {
    el.innerHTML = '<p class="vazio">Nenhum produto cadastrado. <a href="#/painel/produtos">Cadastre os produtos</a> primeiro.</p>';
    return;
  }

  const venda = { cliente: null, itens: [], forma: 'dinheiro' };
  const total = () => arred(venda.itens.reduce((s, i) => s + i.preco * i.qtd, 0));
  const estoqueDe = (id) => produtos.find((p) => p.id === id)?.estoque ?? 0;

  const linhaProduto = (p) => `
    <span><span class="nome">${esc(p.nome)}</span><br><span class="det">${p.estoque <= 0 ? 'Sem estoque' : `${p.estoque} em estoque`}</span></span>
    <span class="preco">${reais(p.preco)}</span>`;

  const escolherProduto = () => telaEscolha({
    titulo: 'Escolher produto',
    placeholder: 'Buscar produto',
    itens: produtos,
    filtrar: (p, termo) => semAcento(p.nome).includes(termo),
    linha: (p) => `<button type="button" class="opcao" data-id="${esc(p.id)}" ${p.estoque <= 0 ? 'disabled' : ''}><span class="te-ico">${icone('caixa')}</span>${linhaProduto(p)}</button>`,
    vazio: 'Nenhum produto com esse nome.',
    aoEscolher: (p) => {
      const ja = venda.itens.find((i) => i.id === p.id);
      if (ja) {
        if (ja.qtd >= p.estoque) toast(`Só tem ${p.estoque} em estoque.`);
        else ja.qtd += 1;
      } else {
        venda.itens.push({ tipo: 'produto', id: p.id, nome: p.nome, preco: p.preco, qtd: 1 });
      }
      desenhar();
    },
  });

  function desenhar() {
    const c = venda.cliente;
    const t = total();
    el.innerHTML = `
      <h2>1. Cliente <span class="det">(opcional)</span></h2>
      <div class="campo-linha">
        <button type="button" class="campo-escolha ${c ? 'escolhido' : ''}" id="campo-cliente">
          ${c ? linhaCliente(c) : `<span class="ce-icone">${icone('pessoas')}</span><span class="ce-vazio">Escolher cliente</span>`}
          <span class="ce-seta" aria-hidden="true">›</span>
        </button>
        ${c ? '<button type="button" class="link" data-sem-cliente>Tirar cliente</button>' : ''}
      </div>

      <h2>2. Produtos</h2>
      ${venda.itens.length ? `
        <ul class="itens-comanda">
          ${venda.itens.map((i, n) => `
            <li>
              <span class="ic-nome">${esc(i.nome)}</span>
              <span class="ic-qtd">
                <button type="button" class="btn-mini" data-menos="${n}" aria-label="Diminuir ${esc(i.nome)}">−</button>
                <span>${i.qtd}</span>
                <button type="button" class="btn-mini" data-mais="${n}" aria-label="Aumentar ${esc(i.nome)}">+</button>
              </span>
              <span class="ic-preco">${reais(i.preco * i.qtd)}</span>
            </li>`).join('')}
        </ul>` : ''}
      <button type="button" class="campo-escolha" id="campo-produto">
        <span class="ce-icone">${icone('caixa')}</span><span class="ce-vazio">${venda.itens.length ? 'Adicionar outro produto' : 'Escolher produto'}</span>
        <span class="ce-seta" aria-hidden="true">›</span>
      </button>

      <h2>3. Como pagou?</h2>
      <div class="chips" role="radiogroup" aria-label="Forma de pagamento">
        ${Object.keys(FORMAS).map((f) => `<button type="button" role="radio" class="chip ${venda.forma === f ? 'selecionada' : ''}" aria-checked="${venda.forma === f}" data-forma="${f}">${FORMAS[f]}</button>`).join('')}
      </div>

      <div class="total-comanda"><span>Total</span><strong>${reais(t)}</strong></div>
      <form id="finalizar"><p class="erro" hidden></p>
        <button class="btn grande" ${venda.itens.length ? '' : 'disabled'}>${icone('check')} Finalizar venda</button>
      </form>
      <div class="links"><a href="#/painel">Voltar à agenda</a></div>`;
    ligar();
  }

  function ligar() {
    el.querySelector('#campo-cliente').addEventListener('click', () => abrirEscolhaCliente(clientes, (c) => { venda.cliente = c; desenhar(); }));
    el.querySelector('[data-sem-cliente]')?.addEventListener('click', () => { venda.cliente = null; desenhar(); });
    el.querySelector('#campo-produto').addEventListener('click', escolherProduto);
    el.querySelectorAll('[data-mais]').forEach((b) => b.addEventListener('click', () => {
      const i = venda.itens[b.dataset.mais];
      if (i.qtd >= estoqueDe(i.id)) { toast(`Só tem ${estoqueDe(i.id)} em estoque.`); return; }
      i.qtd += 1;
      desenhar();
    }));
    el.querySelectorAll('[data-menos]').forEach((b) => b.addEventListener('click', () => {
      const n = Number(b.dataset.menos);
      venda.itens[n].qtd -= 1;
      if (venda.itens[n].qtd <= 0) venda.itens.splice(n, 1);
      desenhar();
    }));
    el.querySelectorAll('[data-forma]').forEach((b) => b.addEventListener('click', () => { venda.forma = b.dataset.forma; desenhar(); }));

    enviar(el.querySelector('#finalizar'), async () => {
      if (!venda.itens.length) throw erroTela('Escolha pelo menos um produto.');
      const t = total();
      const pagamentos = t ? [{ forma: venda.forma, valor: t }] : [];
      const r = await dados.fecharComanda({ cliente: venda.cliente, itens: venda.itens, pagamentos });
      el.innerHTML = `
        <h2>Venda registrada!</h2>
        <p class="sucesso">${venda.cliente ? esc(venda.cliente.nome) : 'Sem cliente'} · ${reais(r.total)} · ${nomeForma(venda.forma)}</p>
        <ul class="historico">${venda.itens.map((i) => `<li><div class="linha-simples"><span>${i.qtd}×</span><span>${esc(i.nome)}</span><span>${reais(i.preco * i.qtd)}</span></div></li>`).join('')}</ul>
        <div class="acoes">
          <a class="btn" href="#/painel">Voltar à agenda</a>
          <button type="button" class="btn contorno" data-nova>${icone('mais')} Nova venda</button>
        </div>`;
      el.querySelector('[data-nova]').addEventListener('click', () => telaVenda());
    });
  }

  desenhar();
}
