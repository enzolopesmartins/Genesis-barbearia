// Gênesis Afiações (botão Afiações na barra de baixo): troca a folha escrita à mão por uma folha impressa.
// Pedidos (histórico), Novo pedido, Clientes e Serviços e preços. Só o dono vê.
import { AFIACOES } from './config.js';
import { diaISO } from './agenda.js';
import {
  app, esc, reais, enviar, erroTela, avisar, pegarAviso, ir, formatarTelefone, telefoneTexto, icone, linkWhats, numeroWhats,
} from './ui.js';
import { abas, semAcento, primeiroNome } from './painel-comum.js';
import { lerValor } from './painel-caixa.js';
import { temImpressaoDireta, linkRawBT } from './impressora.js';
import * as dados from './dados.js';

const arred = (n) => Math.round(n * 100) / 100;
const campoValor = (v) => v.toFixed(2).replace('.', ',');
const dataBR = (iso) => iso.split('-').reverse().join('/');
// Faca e tesoura: o valor depende de como a peça chegou, então é digitado no pedido.
// Serviço antigo sem a marcação segue o nome; dá para mudar em Serviços.
export const precoNaHora = (s) => s.precoNaHora ?? /faca|tesoura/.test(semAcento(s.nome));
// Todo pedido nasce pendente; finalizado é quando o cliente paga (pedido antigo sem isso conta como pendente)
const FORMAS = { cartao: 'Pix/cartão', dinheiro: 'Dinheiro' };
const finalizado = (p) => p.status === 'finalizado';
const valorDaForma = (p, forma) => (forma === 'cartao' ? p.totalCartao : p.totalDinheiro);

// Botões "Pix/cartão R$ x" e "Dinheiro R$ y": ao tocar, finaliza o pedido e chama aoFinalizar
function botoesPagar(p) {
  return `<div class="af-pagar">${Object.entries(FORMAS).map(([forma, nome]) => `
    <button type="button" class="btn contorno" data-forma="${forma}">${nome}<strong>${reais(valorDaForma(p, forma))}</strong></button>`).join('')}</div>`;
}
function ligarPagar(caixa, p, aoFinalizar) {
  caixa.querySelectorAll('[data-forma]').forEach((b) => b.addEventListener('click', async () => {
    caixa.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    const pago = { pagamento: b.dataset.forma, valorPago: valorDaForma(p, b.dataset.forma), dataPagamento: diaISO(new Date()) };
    try {
      await dados.finalizarPedidoAfiacao(p.id, pago);
      Object.assign(p, pago, { status: 'finalizado' });
      aoFinalizar();
    } catch (e) {
      console.error(e);
      caixa.querySelectorAll('button').forEach((x) => { x.disabled = false; });
      alert('Não foi possível finalizar. Confira a internet e tente de novo.');
    }
  }));
}
const etiquetaStatus = (p) => (finalizado(p)
  ? `<span class="etiqueta af-finalizado">Finalizado</span>`
  : '<span class="etiqueta af-pendente">Pendente</span>');

export function calcular(itens) {
  return {
    totalCartao: arred(itens.reduce((s, i) => s + i.quantidade * i.precoCartao, 0)),
    totalDinheiro: arred(itens.reduce((s, i) => s + i.quantidade * i.precoDinheiro, 0)),
  };
}

// Topo de todas as telas da aba: título e as três partes
function topo(atual, aoLado = '') {
  const aba = (h, t) => `<a href="#/painel/afiacoes${h}" class="${h === atual ? 'atual' : ''}">${t}</a>`;
  return `
    ${abas('#/painel/afiacoes')}
    <div class="af-titulo"><h1 class="titulo-mais">Gênesis Afiações</h1>${aoLado}</div>
    <nav class="abas-resumo cinco">${aba('', 'Pedidos')}${aba('/clientes', 'Clientes')}${aba('/servicos', 'Serviços')}${aba('/relatorios', 'Relatórios')}${aba('/mensagem', 'Mensagem')}</nav>`;
}

export function telaAfiacoes(_usuario, param) {
  const [parte, id, acao] = String(param ?? '').split('/');
  if (parte === 'novo') return telaNovoPedido(id);
  if (parte === 'clientes') return telaClientesAfiacao();
  if (parte === 'servicos') return telaServicosAfiacao();
  if (parte === 'relatorios') return telaRelatorios();
  if (parte === 'mensagem') return telaMensagem();
  if (parte === 'pedido') return telaPedido(id, acao === 'imprimir');
  return telaPedidos();
}

// Mensagem de "está pronto" para o WhatsApp: no singular só quando é uma peça só;
// com mais de um serviço, lista cada um com a quantidade
// A peça pelo nome do serviço; a ordem importa ("alicate" antes de "lamina")
const PECAS = [
  { chave: 'alicate', singular: 'Seu alicate já está pronto!', plural: 'Seus alicates já estão prontos!' },
  { chave: 'tesoura', singular: 'Sua tesoura já está pronta!', plural: 'Suas tesouras já estão prontas!' },
  { chave: 'faca', singular: 'Sua faca já está pronta!', plural: 'Suas facas já estão prontas!' },
  { chave: 'lamina', singular: 'Sua lâmina já está pronta!', plural: 'Suas lâminas já estão prontas!' },
];
const valorCurto = (n) => reais(n).replace(',00', '');
// MARIA SOUZA → "Olá, Maria!"
const saudacao = (cliente) => {
  const nome = primeiroNome(cliente).toLocaleLowerCase('pt-BR').replace(/^./, (l) => l.toUpperCase());
  return nome ? `Olá, ${nome}!` : 'Olá!';
};
export function mensagemPronto(pedido) {
  const pecas = pedido.itens.reduce((s, i) => s + i.quantidade, 0);
  const pecaDe = (i) => PECAS.find((p) => semAcento(i.nome).includes(p.chave));
  const tipos = new Set(pedido.itens.map((i) => pecaDe(i)?.chave));
  const peca = tipos.size === 1 ? pecaDe(pedido.itens[0]) : null; // tudo da mesma peça (ex.: dois tipos de alicate)
  const varios = pedido.itens.length > 1;
  const titulo = !peca ? (varios ? 'Seus serviços já estão prontos!' : 'Seu pedido já está pronto!')
    : pecas > 1 ? peca.plural : peca.singular;
  const lista = varios ? `\n\n${pedido.itens.map((i) => `• ${i.quantidade}× ${i.nome}`).join('\n')}` : '';
  return `${saudacao(pedido.clienteNome)} ${titulo} ✨${lista}

O valor do serviço é ${valorCurto(pedido.totalCartao)}.

💰 Pagando SOMENTE EM DINHEIRO, fica ${valorCurto(pedido.totalDinheiro)}. 😊

Antes de vir buscar, me mande uma mensagem, pois às vezes saio e você pode perder a viagem!`;
}

// ---------- a folha (igual à de papel) ----------

// Sorteado pelo código do pedido: muda de um pedido para outro, e imprimir de novo sai igual
export function versiculoDo(pedido) {
  const n = [...pedido.id].reduce((s, l) => (s * 31 + l.charCodeAt(0)) % 1000003, 0);
  return AFIACOES.versiculos[n % AFIACOES.versiculos.length];
}

// servicos: os ativos, na ordem da folha; pedido.itens: só os marcados (com o preço do dia do pedido)
export function htmlDaFolha(servicos, pedido) {
  const linhas = [...servicos, ...pedido.itens.filter((i) => !servicos.some((s) => s.id === i.servicoId)).map((i) => ({ id: i.servicoId, nome: i.nome }))];
  const [versiculo, referencia] = versiculoDo(pedido);
  return `
    <div class="folha">
      <p class="fl-versiculo">“${versiculo}” <span>${referencia}</span></p>
      <p class="fl-campo">Nome: <span>${esc(pedido.clienteNome)}</span></p>
      <p class="fl-campo">Telefone: <span>${esc(pedido.clienteTelefone)}</span></p>
      <div class="fl-servicos">${linhas.map((s) => {
        const item = pedido.itens.find((i) => i.servicoId === s.id);
        return `
        <div class="fl-linha ${item ? 'marcada' : ''}">
          <span class="fl-caixa">${item ? item.quantidade : ''}</span>
          <span class="fl-nome">${esc(s.nome.toUpperCase())}</span>
          <span class="fl-pontos"></span>
          <span class="fl-valor"><span>R$</span>${item ? reais(item.quantidade * item.precoCartao).replace(/^R\$\s*/, '') : ''}</span>
        </div>`;
      }).join('')}</div>
      <div class="fl-pagar">
        <p class="fl-data">Data: <span>${dataBR(pedido.data)}</span></p>
        <div>
          <p>Pix/Cartão: <span>${reais(pedido.totalCartao)}</span></p>
          <p>Dinheiro: <span>${reais(pedido.totalDinheiro)}</span></p>
        </div>
      </div>
      <h2>CUIDE BEM DO SEU ALICATE</h2>
      <div class="fl-cuidados">
        <ul>${AFIACOES.cuidados.map((c) => `<li>${c}</li>`).join('')}</ul>
        <img class="fl-logo" src="${AFIACOES.logo}" alt="" onerror="this.remove()">
      </div>
      <div class="fl-rodape">
        <strong>${icone('whatsapp')} ${esc(AFIACOES.whatsapp)}</strong>
        <span>${icone('local')}<span>${AFIACOES.endereco.map(esc).join('<br>')}</span></span>
      </div>
    </div>`;
}

// A folha tem sempre 72 x 100 mm: se o pedido tem muitos serviços, a letra diminui até caber
function ajustarFolha(folha) {
  for (let pt = 8.5; pt >= 4; pt -= 0.25) {
    folha.style.fontSize = `${pt}pt`;
    if (folha.scrollHeight <= folha.clientHeight) return;
  }
}

// Monta a folha fora da tela, pronta para imprimir
function prepararFolha(servicos, pedido) {
  let area = document.getElementById('area-impressao');
  if (!area) {
    area = document.createElement('div');
    area.id = 'area-impressao';
    document.body.append(area);
  }
  area.innerHTML = htmlDaFolha(servicos, pedido);
  const folha = area.querySelector('.folha');
  ajustarFolha(folha);
  return folha;
}

// No Android manda direto para a impressora pelo RawBT; no resto, abre a tela de impressão
export async function imprimir(servicos, pedido) {
  if (!temImpressaoDireta()) { imprimirPelaTela(servicos, pedido); return; }
  try {
    location.href = await linkRawBT(prepararFolha(servicos, pedido));
  } catch (e) {
    console.error(e);
    imprimirPelaTela(servicos, pedido);
  }
}

// Imprime só a folha, numa página de 72 x 100 mm
function imprimirPelaTela(servicos, pedido) {
  const folha = prepararFolha(servicos, pedido);
  // O tamanho do papel vale só para esta impressão (o QR code da Divulgação usa folha comum)
  const pagina = document.createElement('style');
  pagina.textContent = '@page { size: 72mm 100mm; margin: 0; }';
  document.head.append(pagina);
  document.body.classList.add('imprimindo-folha');
  const img = folha.querySelector('img');
  const pronto = img && !img.complete ? new Promise((r) => { img.onload = r; img.onerror = r; }) : Promise.resolve();
  pronto.then(() => {
    print();
    document.body.classList.remove('imprimindo-folha');
    pagina.remove();
  });
}

// ---------- pedidos (histórico) ----------

// Janela por cima da tela. Fica dentro dela: trocar de tela já leva a janela junto.
// O "voltar" do celular fecha (é um dialog). O html precisa de um botão data-fechar.
function abrirJanela(rotulo, html) {
  const janela = document.createElement('dialog');
  janela.className = 'af-janela';
  janela.setAttribute('aria-label', rotulo);
  janela.innerHTML = html;
  janela.querySelector('[data-fechar]').addEventListener('click', () => janela.close());
  janela.addEventListener('click', (ev) => { if (ev.target === janela) janela.close(); }); // tocou fora
  janela.addEventListener('close', () => janela.remove());
  app.querySelector('#afiacoes').append(janela);
  janela.showModal();
  return janela;
}

// Usada na aba Pedidos e nas janelas do cliente e dos pendentes
function listaDePedidos(el, pedidos, aoFinalizar = () => listaDePedidos(el, pedidos)) {
  el.innerHTML = `
    <ul class="historico af-pedidos">${pedidos.slice(0, 200).map((p) => `
      <li data-pedido="${esc(p.id)}"><a href="#/painel/afiacoes/pedido/${esc(p.id)}">
        <span>${dataBR(p.data).slice(0, 5)}</span>
        <span class="af-info"><span class="af-nome">${esc(p.clienteNome)}</span><span class="det">${p.itens.map((i) => `${i.quantidade}× ${esc(i.nome)}`).join(', ')}</span>${etiquetaStatus(p)}</span>
      </a>${finalizado(p) ? '' : '<button type="button" class="btn-mini" data-finalizar>Finalizar</button>'}</li>`).join('')}</ul>`;
  // Finalizar: abre embaixo da linha a escolha da forma de pagamento
  el.querySelectorAll('[data-finalizar]').forEach((b) => b.addEventListener('click', () => {
    const li = b.closest('li');
    const pedido = pedidos.find((x) => x.id === li.dataset.pedido);
    li.querySelector('.af-pagar')?.remove();
    li.insertAdjacentHTML('beforeend', botoesPagar(pedido));
    ligarPagar(li.querySelector('.af-pagar'), pedido, aoFinalizar);
  }));
}

// Janela do sino: os pendentes, do mais antigo para o mais novo; finalizou, sai da lista
function janelaPendentes(pedidos, aoMudar) {
  const janela = abrirJanela('Pedidos pendentes', `
    <div class="af-janela-corpo">
      <div class="af-janela-topo">
        <h2>Pedidos pendentes</h2>
        <button type="button" class="btn-mini" data-fechar aria-label="Fechar">${icone('fechar')}</button>
      </div>
      <div class="af-janela-pedidos"></div>
    </div>`);
  const lista = janela.querySelector('.af-janela-pedidos');
  const desenhar = () => {
    const pendentes = pedidos.filter((p) => !finalizado(p)).reverse();
    if (pendentes.length) listaDePedidos(lista, pendentes, () => { desenhar(); aoMudar(); });
    else lista.innerHTML = '<p class="vazio">Nenhum pedido pendente. Tudo finalizado!</p>';
  };
  desenhar();
}

async function telaPedidos() {
  app.innerHTML = `
    <div class="estreito" id="afiacoes">
      ${pegarAviso()}
      ${topo('', `<button type="button" class="af-sino" id="sino" hidden>${icone('sino')}<span class="af-sino-n"></span></button>`)}
      <a class="btn grande" href="#/painel/afiacoes/novo">${icone('mais')} Novo pedido</a>
      <div class="busca">${icone('lupa')}<input id="busca" type="search" placeholder="Buscar por nome ou telefone" aria-label="Buscar pedido"></div>
      <div id="lista"><p class="carregando">Carregando…</p></div>
    </div>`;
  const el = app.querySelector('#lista');
  let pedidos;
  try {
    pedidos = await dados.listarPedidosAfiacao();
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível carregar os pedidos.</p>';
    return;
  }
  const busca = app.querySelector('#busca');
  const sino = app.querySelector('#sino');
  const desenhar = () => {
    const pendentes = pedidos.filter((p) => !finalizado(p)).length;
    sino.hidden = false;
    sino.classList.toggle('tem', pendentes > 0);
    sino.querySelector('.af-sino-n').textContent = pendentes > 99 ? '99+' : pendentes || '';
    sino.setAttribute('aria-label', pendentes ? `${pendentes} ${pendentes === 1 ? 'pedido pendente' : 'pedidos pendentes'}` : 'Nenhum pedido pendente');
    const termo = semAcento(busca.value.trim());
    const digitos = busca.value.replace(/\D/g, '');
    const achados = pedidos.filter((p) => !termo || semAcento(p.clienteNome).includes(termo)
      || (digitos.length >= 3 && String(p.clienteTelefone).replace(/\D/g, '').includes(digitos)));
    if (achados.length) listaDePedidos(el, achados, desenhar);
    else el.innerHTML = `<p class="vazio">${pedidos.length ? 'Nenhum pedido com esse nome ou telefone.' : 'Nenhum pedido ainda.'}</p>`;
  };
  sino.addEventListener('click', () => janelaPendentes(pedidos, desenhar));
  busca.addEventListener('input', desenhar);
  desenhar();
}

// ---------- novo pedido ----------

// clienteId: veio da janela do cliente, já entra escolhido
async function telaNovoPedido(clienteId) {
  app.innerHTML = `
    <div class="estreito" id="afiacoes">
      ${topo('')}
      <div id="novo"><p class="carregando">Carregando…</p></div>
    </div>`;
  const el = app.querySelector('#novo');
  let clientes;
  let servicos;
  try {
    [clientes, servicos] = await Promise.all([dados.listarClientesAfiacao(), dados.listarServicosAfiacao()]);
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível carregar. Confira a internet e tente de novo.</p>';
    return;
  }
  if (!servicos.length) {
    el.innerHTML = '<p class="vazio">Nenhum serviço cadastrado. <a href="#/painel/afiacoes/servicos">Cadastre os serviços e preços</a> primeiro.</p>';
    return;
  }

  el.innerHTML = `
    <form id="form-pedido">
      <h2>Cliente</h2>
      <div class="cartao-form">
        <label>Nome <input name="nome" required maxlength="60" autocapitalize="characters" autocomplete="off" placeholder="Digite o nome ou o telefone"></label>
        <div id="sugestoes" class="af-sugestoes"></div>
        <label>Telefone <input name="telefone" inputmode="tel" maxlength="20" autocomplete="off" placeholder="(35) 99999-9999"></label>
        <p class="det" id="cliente-status">Cliente novo: o site cadastra ao salvar.</p>
      </div>
      <h2>Serviços</h2>
      <ul class="af-servicos">${servicos.map((s) => `
        <li>
          <label class="af-marca"><input type="checkbox" data-servico="${esc(s.id)}">
            <span><strong>${esc(s.nome)}</strong><span class="det">${precoNaHora(s) ? 'Valor conforme a peça: digite ao marcar' : `${reais(s.precoCartao)} no Pix/cartão · ${reais(s.precoDinheiro)} no dinheiro`}</span></span></label>
          <input type="number" class="af-qtd" data-qtd="${esc(s.id)}" min="1" max="99" value="1" aria-label="Quantidade de ${esc(s.nome)}" disabled>
          ${precoNaHora(s) ? `<div class="af-precos" data-precos="${esc(s.id)}" hidden>
            <label>Pix/cartão, cada (R$) <input data-preco-cartao="${esc(s.id)}" inputmode="decimal" placeholder="0,00"></label>
            <label>Dinheiro, cada (R$) <input data-preco-dinheiro="${esc(s.id)}" inputmode="decimal" placeholder="0,00"></label>
          </div>` : ''}
        </li>`).join('')}</ul>
      <div class="total-comanda af-totais">
        <label for="total-cartao">Pix/Cartão</label><span class="af-total-campo">R$ <input id="total-cartao" inputmode="decimal" autocomplete="off" value="0,00"></span>
        <label for="total-dinheiro">Dinheiro</label><span class="af-total-campo">R$ <input id="total-dinheiro" inputmode="decimal" autocomplete="off" value="0,00"></span>
        <span class="det">Toque no valor para mudar. Data: ${dataBR(diaISO(new Date()))}</span>
      </div>
      <p class="erro" hidden></p>
      <button class="btn grande">${icone('check')} Salvar e imprimir</button>
    </form>`;

  const f = el.querySelector('#form-pedido');
  let cliente = null; // cliente já cadastrado, escolhido na lista
  const status = el.querySelector('#cliente-status');
  const sugestoes = el.querySelector('#sugestoes');

  const escolher = (c) => {
    cliente = c;
    f.nome.value = c.nome;
    f.telefone.value = telefoneTexto(c.telefone);
    sugestoes.innerHTML = '';
    status.textContent = 'Cliente já cadastrado.';
  };
  const veioDe = clientes.find((c) => c.id === clienteId);
  if (veioDe) escolher(veioDe);

  // Digitou nome ou telefone: mostra quem já está cadastrado
  const procurar = (texto) => {
    const termo = semAcento(texto.trim());
    const digitos = texto.replace(/\D/g, '');
    const achados = termo.length < 2 ? [] : clientes.filter((c) => semAcento(c.nome).includes(termo)
      || (digitos.length >= 3 && String(c.telefone).replace(/\D/g, '').includes(digitos))).slice(0, 5);
    sugestoes.innerHTML = achados.map((c) => `<button type="button" class="opcao" data-cliente="${esc(c.id)}"><span><span class="nome">${esc(c.nome)}</span><br><span class="det">${esc(telefoneTexto(c.telefone))}</span></span></button>`).join('');
    sugestoes.querySelectorAll('[data-cliente]').forEach((b) => b.addEventListener('click', () => escolher(clientes.find((c) => c.id === b.dataset.cliente))));
  };
  for (const campo of [f.nome, f.telefone]) {
    campo.addEventListener('input', () => {
      cliente = null;
      status.textContent = 'Cliente novo: o site cadastra ao salvar.';
      procurar(campo.value);
    });
  }

  // Valor digitado no pedido (faca, tesoura); vazio ou errado conta como zero na tela e trava o salvar
  const digitado = (campo) => lerValor(f.querySelector(campo).value);
  const marcados = () => servicos.filter((s) => f.querySelector(`[data-servico="${s.id}"]`).checked).map((s) => ({
    servicoId: s.id,
    nome: s.nome,
    quantidade: Math.max(1, Math.min(99, Math.round(Number(f.querySelector(`[data-qtd="${s.id}"]`).value) || 1))),
    precoCartao: precoNaHora(s) ? digitado(`[data-preco-cartao="${s.id}"]`) : s.precoCartao,
    precoDinheiro: precoNaHora(s) ? digitado(`[data-preco-dinheiro="${s.id}"]`) : s.precoDinheiro,
  }));
  // O total vem da soma e pode ser mudado à mão; mexer nos serviços soma de novo
  const totalCartao = el.querySelector('#total-cartao');
  const totalDinheiro = el.querySelector('#total-dinheiro');
  const atualizar = () => {
    f.querySelectorAll('[data-servico]').forEach((c) => {
      f.querySelector(`[data-qtd="${c.dataset.servico}"]`).disabled = !c.checked;
      const precos = f.querySelector(`[data-precos="${c.dataset.servico}"]`);
      if (precos) precos.hidden = !c.checked;
    });
    const t = calcular(marcados().map((i) => ({ ...i, precoCartao: i.precoCartao || 0, precoDinheiro: i.precoDinheiro || 0 })));
    totalCartao.value = campoValor(t.totalCartao);
    totalDinheiro.value = campoValor(t.totalDinheiro);
  };
  // Tocou no total: seleciona tudo, para digitar o valor novo por cima
  for (const campo of [totalCartao, totalDinheiro]) campo.addEventListener('focus', () => campo.select());
  f.querySelectorAll('[data-servico], [data-qtd], [data-preco-cartao], [data-preco-dinheiro]').forEach((c) => c.addEventListener('input', atualizar));
  // Marcou faca/tesoura: o campo do valor vem vazio e já com o cursor, para digitar direto
  f.querySelectorAll('[data-servico]').forEach((c) => c.addEventListener('change', () => {
    if (c.checked) f.querySelector(`[data-preco-cartao="${c.dataset.servico}"]`)?.focus();
  }));

  enviar(f, async () => {
    const nome = f.nome.value.trim().toLocaleUpperCase('pt-BR'); // nomes de cliente sempre em maiúsculo
    const telefone = formatarTelefone(f.telefone.value) ?? f.telefone.value.trim();
    const itens = marcados();
    if (!nome) throw erroTela('Coloque o nome do cliente.');
    if (!itens.length) throw erroTela('Marque pelo menos um serviço.');
    const semValor = itens.find((i) => ![i.precoCartao, i.precoDinheiro].every((v) => Number.isFinite(v) && v >= 0));
    if (semValor) throw erroTela(`Coloque o valor de ${semValor.nome}, como 25 ou 25,00.`);
    const totais = { totalCartao: lerValor(totalCartao.value), totalDinheiro: lerValor(totalDinheiro.value) };
    if (!Object.values(totais).every(Number.isFinite)) throw erroTela('Confira o total: use números, como 25 ou 25,00.');
    const clienteId = cliente?.id ?? await dados.salvarClienteAfiacao({ nome, telefone });
    const id = await dados.criarPedidoAfiacao({
      clienteId, clienteNome: nome, clienteTelefone: telefone, data: diaISO(new Date()), itens, ...totais,
    });
    ir(`#/painel/afiacoes/pedido/${id}/imprimir`);
  });
}

// ---------- um pedido: a folha na tela, imprimir de novo e a situação ----------

async function telaPedido(id, imprimirAgora) {
  app.innerHTML = `
    <div class="estreito" id="afiacoes">
      ${topo('')}
      <div id="pedido"><p class="carregando">Carregando…</p></div>
    </div>`;
  const el = app.querySelector('#pedido');
  let pedido;
  let servicos;
  try {
    [pedido, servicos] = await Promise.all([dados.getPedidoAfiacao(id), dados.listarServicosAfiacao()]);
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível carregar o pedido.</p>';
    return;
  }
  if (!pedido) {
    el.innerHTML = '<p class="vazio">Pedido não encontrado.</p>';
    return;
  }
  const desenhar = () => {
    el.innerHTML = `
      <div class="cartao-form af-situacao">${finalizado(pedido) ? `
        <p>${etiquetaStatus(pedido)} Pago no ${FORMAS[pedido.pagamento] ?? pedido.pagamento}: <strong>${reais(pedido.valorPago)}</strong> em ${dataBR(pedido.dataPagamento)}</p>
        <button type="button" class="btn-mini" id="reabrir">Voltar para pendente</button>` : `
        <p>${etiquetaStatus(pedido)} Quando o cliente pagar, toque na forma de pagamento:</p>
        ${botoesPagar(pedido)}`}
      </div>
      <button type="button" class="btn grande" id="imprimir">Imprimir</button>
      <a class="btn whats" href="${linkWhats(mensagemPronto(pedido), pedido.clienteTelefone ? numeroWhats(pedido.clienteTelefone) : '')}" target="_blank" rel="noopener">Enviar mensagem</a>
      ${temImpressaoDireta() ? '<button type="button" class="btn contorno" id="imprimir-tela">Imprimir de outro jeito</button>' : ''}
      <div class="folha-tela">${htmlDaFolha(servicos, pedido)}</div>
      <button type="button" class="btn perigo" id="excluir">Excluir pedido</button>
      <div class="links"><a href="#/painel/afiacoes">Voltar aos pedidos</a></div>`;
    ajustarFolha(el.querySelector('.folha'));
    el.querySelector('#imprimir').addEventListener('click', () => imprimir(servicos, pedido));
    el.querySelector('#imprimir-tela')?.addEventListener('click', () => imprimirPelaTela(servicos, pedido));
    el.querySelector('#excluir').addEventListener('click', async (ev) => {
      if (!confirm(`Excluir o pedido de ${pedido.clienteNome || 'cliente'}? Não dá para desfazer.`)) return;
      ev.currentTarget.disabled = true;
      try {
        await dados.excluirPedidoAfiacao(pedido.id);
        avisar('Pedido excluído.');
        ir('#/painel/afiacoes');
      } catch (e) {
        console.error(e);
        ev.currentTarget.disabled = false;
        alert('Não foi possível excluir. Confira a internet e tente de novo.');
      }
    });
    const pagar = el.querySelector('.af-pagar');
    if (pagar) ligarPagar(pagar, pedido, desenhar);
    el.querySelector('#reabrir')?.addEventListener('click', async (ev) => {
      if (!confirm('Voltar o pedido para pendente? Ele sai do relatório até ser finalizado de novo.')) return;
      ev.currentTarget.disabled = true;
      await dados.reabrirPedidoAfiacao(pedido.id);
      pedido.status = 'pendente';
      desenhar();
    });
  };
  desenhar();
  if (imprimirAgora) {
    history.replaceState(null, '', `#/painel/afiacoes/pedido/${id}`); // voltar para a tela não imprime de novo
    imprimir(servicos, pedido);
  }
}

// ---------- relatórios: pedidos pagos no mês, por forma de pagamento ----------

let mesRelatorio = diaISO(new Date()).slice(0, 7);

export function resumoDoMes(pedidos, mes) {
  const pagos = pedidos.filter((p) => finalizado(p) && String(p.dataPagamento).startsWith(mes));
  const soma = (lista) => arred(lista.reduce((s, p) => s + (p.valorPago ?? 0), 0));
  const daForma = (forma) => pagos.filter((p) => p.pagamento === forma);
  return {
    cartao: { pedidos: daForma('cartao').length, valor: soma(daForma('cartao')) },
    dinheiro: { pedidos: daForma('dinheiro').length, valor: soma(daForma('dinheiro')) },
    total: { pedidos: pagos.length, valor: soma(pagos) },
    pendentes: pedidos.filter((p) => !finalizado(p)).length,
  };
}

// Os 12 meses do ano, para o gráfico de colunas
export function vendasDoAno(pedidos, ano) {
  return Array.from({ length: 12 }, (_, m) => {
    const mes = `${ano}-${String(m + 1).padStart(2, '0')}`;
    const r = resumoDoMes(pedidos, mes);
    return { mes, cartao: r.cartao.valor, dinheiro: r.dinheiro.valor, total: r.total.valor };
  });
}

// Colunas empilhadas (dinheiro embaixo, Pix/cartão em cima): a altura é o total do mês.
// Tocar numa coluna abre aquele mês no resumo de cima.
function graficoDoAno(meses, mesAtual) {
  const maior = Math.max(...meses.map((m) => m.total));
  const nomeCurto = (mes) => new Date(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  const pct = (v) => (maior ? (v / maior) * 100 : 0);
  return `
    <section class="af-grafico">
      <h2>Vendas de ${meses[0].mes.slice(0, 4)}</h2>
      <div class="af-legenda"><span><i class="af-cor-cartao"></i>Pix/cartão</span><span><i class="af-cor-dinheiro"></i>Dinheiro</span></div>
      <div class="af-colunas">${meses.map((m) => `
        <button type="button" class="af-coluna ${m.mes === mesAtual ? 'atual' : ''}" data-ir-mes="${m.mes}"
          aria-label="${nomeCurto(m.mes)}: Pix/cartão ${reais(m.cartao)}, dinheiro ${reais(m.dinheiro)}, total ${reais(m.total)}">
          <span class="af-area">
            ${m.mes === mesAtual && m.total ? `<span class="af-rotulo ${m.mes.slice(5) <= '02' ? 'inicio' : m.mes.slice(5) >= '11' ? 'fim' : ''}">${valorCurto(m.total)}</span>` : ''}
            <span class="af-barra" style="height:${pct(m.total)}%">
              ${m.cartao ? `<span class="af-seg af-cor-cartao" style="flex-grow:${m.cartao}"></span>` : ''}
              ${m.dinheiro ? `<span class="af-seg af-cor-dinheiro" style="flex-grow:${m.dinheiro}"></span>` : ''}
            </span>
          </span>
          <span class="af-mes-rotulo">${nomeCurto(m.mes)}</span>
        </button>`).join('')}</div>
      <p class="det">${maior ? 'Toque numa coluna para ver o mês lá em cima.' : 'Nenhuma venda finalizada neste ano ainda.'}</p>
      <table class="af-tabela">
        <thead><tr><th>Mês</th><th>Pix/cartão</th><th>Dinheiro</th><th>Total</th></tr></thead>
        <tbody>${meses.map((m) => `<tr class="${m.mes === mesAtual ? 'atual' : ''}"><td>${nomeCurto(m.mes)}</td><td>${reais(m.cartao)}</td><td>${reais(m.dinheiro)}</td><td>${reais(m.total)}</td></tr>`).join('')}</tbody>
      </table>
    </section>`;
}

async function telaRelatorios() {
  const [ano, mes] = mesRelatorio.split('-').map(Number);
  const nomeMes = new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  app.innerHTML = `
    <div class="estreito" id="afiacoes">
      ${topo('/relatorios')}
      <div class="af-mes">
        <button type="button" class="btn-mini" data-mes="-1" aria-label="Mês anterior">‹</button>
        <strong>${nomeMes[0].toUpperCase()}${nomeMes.slice(1)}</strong>
        <button type="button" class="btn-mini" data-mes="1" aria-label="Próximo mês">›</button>
      </div>
      <div id="relatorio"><p class="carregando">Calculando…</p></div>
    </div>`;
  app.querySelectorAll('[data-mes]').forEach((b) => b.addEventListener('click', () => {
    const d = new Date(ano, mes - 1 + Number(b.dataset.mes), 1);
    mesRelatorio = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    telaRelatorios();
  }));
  const el = app.querySelector('#relatorio');
  let r;
  let pedidos;
  try {
    pedidos = await dados.listarPedidosAfiacao();
    r = resumoDoMes(pedidos, mesRelatorio);
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível calcular. Tente de novo.</p>';
    return;
  }
  const n = (q) => `${q} ${q === 1 ? 'pedido' : 'pedidos'}`;
  el.innerHTML = `
    <div class="numeros af-numeros">
      <div><span>Pix/cartão</span><strong>${reais(r.cartao.valor)}</strong><span>${n(r.cartao.pedidos)}</span></div>
      <div><span>Dinheiro</span><strong>${reais(r.dinheiro.valor)}</strong><span>${n(r.dinheiro.pedidos)}</span></div>
      <div class="af-total"><span>Total de vendas no mês</span><strong>${reais(r.total.valor)}</strong><span>${n(r.total.pedidos)}</span></div>
    </div>
    <p class="det">Conta só os pedidos finalizados, pelo dia em que foram pagos. ${r.pendentes ? `Agora há ${n(r.pendentes)} pendente${r.pendentes === 1 ? '' : 's'}, que ainda não entram aqui.` : 'Nenhum pedido pendente agora.'}</p>
    ${graficoDoAno(vendasDoAno(pedidos, ano), mesRelatorio)}`;
  el.querySelectorAll('[data-ir-mes]').forEach((b) => b.addEventListener('click', () => {
    mesRelatorio = b.dataset.irMes;
    telaRelatorios();
  }));
}

// ---------- mensagem para todos os clientes ----------

// O WhatsApp não deixa o site disparar sozinho: cada toque abre a conversa pronta e passa para o próximo.
// O texto e quem já foi ficam guardados no aparelho, porque o celular pode recarregar a página na volta do WhatsApp.
const GUARDADO = 'afiacoes-mensagem';

// Um por número (o mesmo telefone pode estar em dois cadastros); sem DDD + número não dá para mandar
export function quemRecebe(clientes) {
  const porNumero = new Map();
  for (const c of clientes) {
    const telefone = formatarTelefone(c.telefone);
    if (telefone && !porNumero.has(telefone)) porNumero.set(telefone, c);
  }
  return [...porNumero.values()];
}

async function telaMensagem() {
  app.innerHTML = `
    <div class="estreito" id="afiacoes">
      ${topo('/mensagem')}
      <div id="mensagem"><p class="carregando">Carregando…</p></div>
    </div>`;
  const el = app.querySelector('#mensagem');
  let clientes;
  try {
    clientes = await dados.listarClientesAfiacao();
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível carregar os clientes.</p>';
    return;
  }
  const lista = quemRecebe(clientes);
  if (!lista.length) {
    el.innerHTML = '<p class="vazio">Nenhum cliente com telefone cadastrado.</p>';
    return;
  }
  const semTelefone = clientes.filter((c) => !formatarTelefone(c.telefone)).length;
  const { texto = '', feitos = {} } = JSON.parse(localStorage.getItem(GUARDADO) ?? '{}');
  el.innerHTML = `
    <div class="cartao-form">
      <label>Mensagem para todos os clientes <textarea id="texto" rows="6" maxlength="1000" placeholder="Escreva aqui a mensagem"></textarea></label>
      <p class="det">O “Olá, Maria!” com o nome de cada cliente entra sozinho no começo.</p>
      <p class="erro" id="falta" hidden>Escreva a mensagem primeiro.</p>
    </div>
    <div id="envio"></div>`;
  const campo = el.querySelector('#texto');
  const envio = el.querySelector('#envio');
  campo.value = texto;
  const guardar = () => localStorage.setItem(GUARDADO, JSON.stringify({ texto: campo.value, feitos }));
  campo.addEventListener('input', () => { el.querySelector('#falta').hidden = true; guardar(); });

  const marcar = (id, como) => { feitos[id] = como; guardar(); setTimeout(desenhar); };
  function desenhar() {
    const faltam = lista.filter((c) => !feitos[c.id]);
    const proximo = faltam[0];
    envio.innerHTML = `
      <p class="af-progresso"><strong>${lista.length - faltam.length} de ${lista.length}</strong> clientes${semTelefone ? ` · ${semTelefone} sem telefone certo` : ''}</p>
      ${proximo ? `
        <a class="btn grande whats" data-enviar="${esc(proximo.id)}" href="#" target="_blank" rel="noopener">${icone('conversa')} Enviar para ${esc(primeiroNome(proximo.nome))}</a>
        <button type="button" class="btn contorno af-pular" data-pular="${esc(proximo.id)}">Pular este cliente</button>`
    : '<p class="sucesso">Pronto! Você passou por todos os clientes.</p>'}
      ${faltam.length < lista.length ? '<button type="button" class="btn contorno af-pular" id="recomecar">Começar de novo</button>' : ''}
      <ul class="lista-clientes">${lista.map((c) => `
        <li><a class="cliente-linha" data-enviar="${esc(c.id)}" href="#" target="_blank" rel="noopener">
          <span class="cliente-info"><strong>${esc(c.nome)}</strong><span class="det">${esc(telefoneTexto(c.telefone))}</span></span>
          ${feitos[c.id] ? `<span class="etiqueta ${feitos[c.id] === 'aberto' ? 'af-finalizado' : 'af-pendente'}">${feitos[c.id] === 'aberto' ? 'Aberta' : 'Pulado'}</span>` : ''}
        </a></li>`).join('')}</ul>`;
    envio.querySelectorAll('[data-enviar]').forEach((a) => a.addEventListener('click', (ev) => {
      if (!campo.value.trim()) {
        ev.preventDefault();
        el.querySelector('#falta').hidden = false;
        campo.focus();
        return;
      }
      const c = lista.find((x) => x.id === a.dataset.enviar);
      a.href = linkWhats(`${saudacao(c.nome)} ${campo.value.trim()}`, numeroWhats(formatarTelefone(c.telefone)));
      marcar(c.id, 'aberto');
    }));
    envio.querySelector('[data-pular]')?.addEventListener('click', (ev) => marcar(ev.currentTarget.dataset.pular, 'pulado'));
    envio.querySelector('#recomecar')?.addEventListener('click', () => {
      if (!confirm('Começar de novo? Todos os clientes voltam para a fila. O texto continua.')) return;
      for (const id of Object.keys(feitos)) delete feitos[id];
      guardar();
      desenhar();
    });
  }
  desenhar();
}

// ---------- clientes ----------

async function salvarCliente(f, id = null) {
  const nome = f.nome.value.trim().toLocaleUpperCase('pt-BR'); // nomes de cliente sempre em maiúsculo
  if (!nome) throw erroTela('Coloque o nome do cliente.');
  const telefone = formatarTelefone(f.telefone.value) ?? f.telefone.value.trim();
  await dados.salvarClienteAfiacao({ id, nome, telefone });
  return { nome, telefone };
}

async function telaClientesAfiacao() {
  app.innerHTML = `
    <div class="estreito" id="afiacoes">
      ${pegarAviso()}
      ${topo('/clientes')}
      <form class="cartao-form" id="form-cliente">
        <h2>Novo cliente</h2>
        <label>Nome <input name="nome" required maxlength="60" autocapitalize="characters"></label>
        <label>Telefone <input name="telefone" inputmode="tel" maxlength="20" placeholder="(35) 99999-9999"></label>
        <p class="erro" hidden></p>
        <button class="btn">Salvar</button>
      </form>
      <div class="busca">${icone('lupa')}<input id="busca" type="search" placeholder="Buscar por nome ou telefone" aria-label="Buscar cliente"></div>
      <div id="lista"><p class="carregando">Carregando…</p></div>
    </div>`;
  const f = app.querySelector('#form-cliente');
  const el = app.querySelector('#lista');
  let clientes;
  try {
    clientes = await dados.listarClientesAfiacao();
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível carregar os clientes.</p>';
    return;
  }
  const busca = app.querySelector('#busca');
  const desenhar = () => {
    const termo = semAcento(busca.value.trim());
    const digitos = busca.value.replace(/\D/g, '');
    const achados = clientes.filter((c) => !termo || semAcento(c.nome).includes(termo)
      || (digitos.length >= 3 && String(c.telefone).replace(/\D/g, '').includes(digitos)));
    el.innerHTML = achados.length ? `
      <ul class="lista-clientes">${achados.slice(0, 200).map((c) => `
        <li><button type="button" class="cliente-linha" data-abrir="${esc(c.id)}">
          <span class="cliente-info"><strong>${esc(c.nome)}</strong><span class="det">${c.telefone ? esc(telefoneTexto(c.telefone)) : 'Sem telefone'}</span></span>
        </button></li>`).join('')}</ul>`
      : `<p class="vazio">${clientes.length ? 'Nenhum cliente com esse nome.' : 'Nenhum cliente ainda. Quem faz pedido entra aqui sozinho.'}</p>`;
    el.querySelectorAll('[data-abrir]').forEach((b) => b.addEventListener('click', () => janelaCliente(clientes.find((c) => c.id === b.dataset.abrir), desenhar)));
  };
  busca.addEventListener('input', desenhar);
  desenhar();
  enviar(f, async () => {
    await salvarCliente(f);
    avisar('Cliente cadastrado.');
    telaClientesAfiacao();
  });
}

// ---------- um cliente: janela por cima da lista, com os dados, o que dá para fazer e os pedidos dele ----------

function janelaCliente(c, aoMudar) {
  const janela = abrirJanela('Cliente', `
    <div class="af-janela-corpo">
      <div class="af-janela-topo">
        <div><h2></h2><p class="det"></p></div>
        <button type="button" class="btn-mini" data-fechar aria-label="Fechar">${icone('fechar')}</button>
      </div>
      <form hidden>
        <label>Nome <input name="nome" required maxlength="60" autocapitalize="characters"></label>
        <label>Telefone <input name="telefone" inputmode="tel" maxlength="20" placeholder="(35) 99999-9999"></label>
        <p class="erro" hidden></p>
        <div class="acoes"><button type="button" class="btn contorno" data-cancelar>Cancelar</button><button class="btn">Salvar</button></div>
      </form>
      <div class="af-acoes">
        <a class="btn grande" href="#/painel/afiacoes/novo/${esc(c.id)}">${icone('mais')} Novo pedido</a>
        <a class="btn whats" target="_blank" rel="noopener">${icone('conversa')} Enviar mensagem</a>
        <button type="button" class="btn contorno" data-editar>Editar</button>
        <button type="button" class="btn perigo" data-excluir>Excluir</button>
      </div>
      <h3>Pedidos</h3>
      <div class="af-janela-pedidos"><p class="carregando">Carregando…</p></div>
    </div>`);
  const q = (seletor) => janela.querySelector(seletor);
  const f = q('form');
  const mostrarDados = () => {
    const telefone = formatarTelefone(c.telefone);
    q('h2').textContent = c.nome;
    q('.af-janela-topo .det').textContent = telefoneTexto(c.telefone) || 'Sem telefone';
    q('.whats').hidden = !telefone;
    if (telefone) q('.whats').href = linkWhats(`${saudacao(c.nome)} `, numeroWhats(telefone));
  };
  const editando = (sim) => {
    f.nome.value = c.nome;
    f.telefone.value = telefoneTexto(c.telefone);
    f.hidden = !sim;
    q('.af-acoes').hidden = sim;
  };
  mostrarDados();
  q('[data-editar]').addEventListener('click', () => editando(true));
  q('[data-cancelar]').addEventListener('click', () => editando(false));
  enviar(f, async () => {
    Object.assign(c, await salvarCliente(f, c.id));
    mostrarDados();
    editando(false);
    aoMudar();
  });
  q('[data-excluir]').addEventListener('click', async (ev) => {
    const botao = ev.currentTarget;
    if (!confirm(`Excluir ${c.nome}? Não dá para desfazer. Os pedidos já feitos continuam.`)) return;
    botao.disabled = true;
    try {
      await dados.excluirClienteAfiacao(c.id);
      avisar('Cliente excluído.');
      telaClientesAfiacao();
    } catch (e) {
      console.error(e);
      botao.disabled = false;
      alert('Não foi possível excluir. Confira a internet e tente de novo.');
    }
  });

  const lista = q('.af-janela-pedidos');
  dados.listarPedidosAfiacao().then((todos) => {
    const pedidos = todos.filter((p) => p.clienteId === c.id);
    q('h3').textContent = `Pedidos (${pedidos.length})`;
    if (pedidos.length) listaDePedidos(lista, pedidos);
    else lista.innerHTML = '<p class="vazio">Nenhum pedido deste cliente ainda.</p>';
  }).catch((e) => {
    console.error(e);
    lista.innerHTML = '<p class="erro">Não foi possível carregar os pedidos.</p>';
  });
}

// ---------- serviços e preços ----------

async function telaServicosAfiacao() {
  app.innerHTML = `
    <div class="estreito" id="afiacoes">
      ${pegarAviso()}
      ${topo('/servicos')}
      <p class="sub">Preço de uma unidade. A ordem daqui é a ordem da folha. Serviço desativado sai da folha, e os pedidos antigos continuam certos.</p>
      <div id="lista"><p class="carregando">Carregando…</p></div>
      <form class="cartao-form" id="form-servico">
        <h2 id="titulo-servico">Novo serviço</h2>
        <input type="hidden" name="id">
        <label>Nome <input name="nome" required maxlength="40"></label>
        <label>Preço no Pix ou cartão (R$) <input name="precoCartao" inputmode="decimal" required placeholder="0,00"></label>
        <label>Preço no dinheiro (R$) <input name="precoDinheiro" inputmode="decimal" required placeholder="0,00"></label>
        <label class="linha-check"><input type="checkbox" name="ativo" checked> Aparece na folha</label>
        <label class="linha-check"><input type="checkbox" name="precoNaHora"> Valor conforme a peça (digitado no pedido)</label>
        <p class="erro" hidden></p>
        <div class="acoes"><button type="button" class="btn contorno" id="limpar" hidden>Cancelar</button><button class="btn">Salvar</button></div>
      </form>
    </div>`;
  const f = app.querySelector('#form-servico');
  const el = app.querySelector('#lista');
  let servicos;
  try {
    servicos = await dados.listarServicosAfiacao({ todos: true });
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível carregar os serviços.</p>';
    return;
  }
  const editar = (s) => {
    f.id.value = s?.id ?? '';
    f.nome.value = s?.nome ?? '';
    f.precoCartao.value = s ? campoValor(s.precoCartao) : '';
    f.precoDinheiro.value = s ? campoValor(s.precoDinheiro) : '';
    f.ativo.checked = s?.ativo ?? true;
    f.precoNaHora.checked = s ? precoNaHora(s) : false;
    app.querySelector('#titulo-servico').textContent = s ? 'Editar serviço' : 'Novo serviço';
    app.querySelector('#limpar').hidden = !s;
    if (s) f.scrollIntoView({ behavior: 'smooth' });
  };
  app.querySelector('#limpar').addEventListener('click', () => editar(null));
  el.innerHTML = !servicos.length ? '<p class="vazio">Nenhum serviço ainda. Cadastre embaixo, na ordem em que devem sair na folha.</p>' : `
    <ul class="af-lista-servicos">${servicos.map((s, n) => `
      <li class="${s.ativo ? '' : 'desativado'}">
        <button type="button" class="af-editar" data-editar="${esc(s.id)}">
          <strong>${esc(s.nome)}</strong>
          <span class="det">${s.ativo ? `${reais(s.precoCartao)} Pix/cartão · ${reais(s.precoDinheiro)} dinheiro${precoNaHora(s) ? ' · valor conforme a peça' : ''}` : 'Fora da folha'}</span>
        </button>
        <button type="button" class="btn-mini" data-mover="${n}" data-para="-1" aria-label="Subir ${esc(s.nome)}" ${n === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="btn-mini" data-mover="${n}" data-para="1" aria-label="Descer ${esc(s.nome)}" ${n === servicos.length - 1 ? 'disabled' : ''}>↓</button>
      </li>`).join('')}</ul>`;
  el.querySelectorAll('[data-editar]').forEach((b) => b.addEventListener('click', () => editar(servicos.find((s) => s.id === b.dataset.editar))));
  // Mudar a ordem: troca a posição com o vizinho e grava as duas
  el.querySelectorAll('[data-mover]').forEach((b) => b.addEventListener('click', async () => {
    const a = servicos[Number(b.dataset.mover)];
    const c = servicos[Number(b.dataset.mover) + Number(b.dataset.para)];
    el.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    await Promise.all([
      dados.salvarServicoAfiacao({ id: a.id, ordem: c.ordem }),
      dados.salvarServicoAfiacao({ id: c.id, ordem: a.ordem }),
    ]);
    telaServicosAfiacao();
  }));
  enviar(f, async () => {
    const precoCartao = lerValor(f.precoCartao.value);
    const precoDinheiro = lerValor(f.precoDinheiro.value);
    if (![precoCartao, precoDinheiro].every((v) => Number.isFinite(v) && v >= 0)) throw erroTela('Preço inválido. Use números, como 14 ou 14,00.');
    const campos = { nome: f.nome.value.trim(), precoCartao, precoDinheiro, ativo: f.ativo.checked, precoNaHora: f.precoNaHora.checked };
    if (f.id.value) await dados.salvarServicoAfiacao({ id: f.id.value, ...campos });
    else await dados.salvarServicoAfiacao({ ...campos, ordem: Math.max(-1, ...servicos.map((s) => s.ordem)) + 1 });
    avisar('Serviço salvo.');
    telaServicosAfiacao();
  });
}
