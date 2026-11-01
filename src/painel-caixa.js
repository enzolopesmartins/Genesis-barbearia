// Dinheiro no painel do dono: receber (comanda), caixa do dia, produtos e estoque,
// quem deve (fiado), resumo do período e o menu "Mais".
import { diaISO, somarDias, dataLocal, horaTexto, dataTexto } from './agenda.js';
import {
  app, esc, reais, enviar, erroTela, avisar, pegarAviso, ir, icone, toast,
} from './ui.js';
import { abas, maiuscula, quandoTexto } from './painel-comum.js';
import * as dados from './dados.js';

export const FORMAS = { dinheiro: 'Dinheiro', pix: 'PIX', debito: 'Débito', credito: 'Crédito', fiado: 'Fiado' };

// "45,50" / "R$ 45" / "45.5" -> 45.5 (ou NaN)
export function lerValor(texto) {
  const t = String(texto ?? '').replace(/R\$|\s/g, '');
  if (!/^\d+([.,]\d{1,2})?$/.test(t)) return NaN;
  return Number(t.replace(',', '.'));
}
const valorCampo = (v) => (v ? String(v).replace('.', ',') : '');
const arred = (n) => Math.round(n * 100) / 100;

// ---------- receber (comanda) ----------
// param: ID do atendimento, ou "avulsa" (venda sem atendimento, ex.: só um produto)
export async function telaReceber(_usuario, param) {
  app.innerHTML = `${abas('#/painel/caixa')}<div class="estreito"><p class="carregando">Carregando…</p></div>`;
  const caixa = app.querySelector('.estreito');
  const avulsa = param === 'avulsa';

  let ag = null;
  let cliente = null;
  let servicos = [];
  let produtos = [];
  try {
    [servicos, produtos] = await Promise.all([dados.listarServicos({ todos: true }), dados.listarProdutos()]);
    if (!avulsa) {
      ag = await dados.getAgendamento(param);
      if (!ag) throw new Error('não achei');
      cliente = await dados.getCliente(ag.clienteUid).catch(() => null)
        ?? { id: ag.clienteUid, nome: ag.clienteNome, telefone: ag.clienteTelefone };
    }
  } catch (e) {
    console.error(e);
    caixa.innerHTML = '<h1>Receber</h1><p class="erro">Não foi possível carregar. Tente de novo.</p><div class="links"><a href="#/painel">Voltar à agenda</a></div>';
    return;
  }
  if (ag?.comandaId) {
    ir(`#/painel/atendimento/${ag.id}`);
    return;
  }

  const estado = {
    itens: ag ? [{ tipo: 'servico', id: ag.servicoId, nome: ag.servicoNome, preco: ag.preco, qtd: 1 }] : [],
    desconto: 0,
    forma: 'dinheiro',
    dividir: false,
    forma2: 'pix',
    valor1: '',
    recebido: '',
    adicionando: null, // 'produto' | 'servico' | null
  };

  const subtotal = () => arred(estado.itens.reduce((s, i) => s + i.preco * i.qtd, 0));
  const total = () => Math.max(0, arred(subtotal() - estado.desconto));
  const formasDisponiveis = () => Object.keys(FORMAS).filter((f) => f !== 'fiado' || cliente);

  function desenhar() {
    const t = total();
    const v1 = lerValor(estado.valor1);
    const troco = estado.forma === 'dinheiro' && !estado.dividir ? lerValor(estado.recebido) - t : NaN;
    caixa.innerHTML = `
      <p class="kicker">${ag ? `${esc(maiuscula(quandoTexto(ag.inicio)))} · ${horaTexto(ag.inicio)}` : 'Venda avulsa'}</p>
      <h1>Receber</h1>
      ${cliente ? `<p class="sub">${esc(cliente.nome)}</p>` : '<p class="sub">Sem cliente (ex.: venda de produto no balcão).</p>'}
      ${cliente?.observacao ? `<p class="obs-destaque">${icone('alerta')} ${esc(cliente.observacao)}</p>` : ''}
      ${cliente?.saldoDevedor > 0 ? `<p class="aviso-amarelo">Este cliente já deve <strong>${reais(cliente.saldoDevedor)}</strong> no fiado.</p>` : ''}

      <h2>O que foi feito</h2>
      <ul class="itens-comanda">
        ${estado.itens.map((i, n) => `
          <li>
            <span class="ic-nome">${esc(i.nome)}${i.tipo === 'produto' ? '<span class="det"> · produto</span>' : ''}</span>
            <span class="ic-qtd">
              <button type="button" class="btn-mini" data-menos="${n}" aria-label="Diminuir ${esc(i.nome)}">−</button>
              <span>${i.qtd}</span>
              <button type="button" class="btn-mini" data-mais="${n}" aria-label="Aumentar ${esc(i.nome)}">+</button>
            </span>
            <span class="ic-preco">${reais(i.preco * i.qtd)}</span>
          </li>`).join('') || '<li class="vazio">Nada ainda. Adicione um serviço ou produto.</li>'}
      </ul>
      <div class="acoes">
        <button type="button" class="btn contorno" data-adicionar="produto">${icone('mais')} Produto</button>
        <button type="button" class="btn contorno" data-adicionar="servico">${icone('mais')} Serviço</button>
      </div>
      ${estado.adicionando ? `
        <div class="cartao-form escolher-item">
          <strong>${estado.adicionando === 'produto' ? 'Escolha o produto' : 'Escolha o serviço'}</strong>
          ${(estado.adicionando === 'produto' ? produtos : servicos.filter((s) => s.ativo !== false)).map((p) => `
            <button type="button" class="opcao" data-escolher="${esc(p.id)}" ${estado.adicionando === 'produto' && p.estoque <= 0 ? 'disabled' : ''}>
              <span><span class="nome">${esc(p.nome)}</span>${estado.adicionando === 'produto' ? `<br><span class="det">${p.estoque <= 0 ? 'Sem estoque' : `${p.estoque} em estoque`}</span>` : ''}</span>
              <span class="preco">${reais(p.preco)}</span>
            </button>`).join('') || `<p class="vazio">Nenhum ${estado.adicionando} cadastrado. ${estado.adicionando === 'produto' ? '<a href="#/painel/produtos">Cadastrar produtos</a>' : ''}</p>`}
          <button type="button" class="btn contorno" data-fechar-escolha>Fechar</button>
        </div>` : ''}

      <label class="linha-campo">Desconto (R$)
        <input id="desconto" inputmode="decimal" placeholder="0,00" value="${valorCampo(estado.desconto)}">
      </label>

      <div class="total-comanda">
        ${estado.desconto ? `<span class="det">Subtotal ${reais(subtotal())} − desconto ${reais(estado.desconto)}</span>` : ''}
        <span>Total</span><strong>${reais(t)}</strong>
      </div>

      <h2>Como pagou?</h2>
      <div class="chips" role="radiogroup" aria-label="Forma de pagamento">
        ${formasDisponiveis().map((f) => `<button type="button" role="radio" class="chip ${estado.forma === f ? 'selecionada' : ''}" aria-checked="${estado.forma === f}" data-forma="${f}">${FORMAS[f]}</button>`).join('')}
      </div>
      ${!cliente ? '<p class="nota">Fiado só com cliente: abra o "Receber" pelo atendimento.</p>' : ''}
      ${estado.forma === 'fiado' && !estado.dividir ? `<p class="aviso-amarelo">${reais(t)} vai para o fiado de ${esc(cliente.nome.split(' ')[0])}.</p>` : ''}
      ${estado.forma === 'dinheiro' && !estado.dividir ? `
        <label class="linha-campo">Recebeu quanto? (para calcular o troco)
          <input id="recebido" inputmode="decimal" placeholder="${valorCampo(t)}" value="${esc(estado.recebido)}">
        </label>
        ${troco >= 0 ? `<p class="troco">Troco: <strong>${reais(troco)}</strong></p>` : ''}` : ''}

      <label class="check"><input type="checkbox" id="dividir" ${estado.dividir ? 'checked' : ''}> Pagou com duas formas (ex.: parte no PIX, parte no dinheiro)</label>
      ${estado.dividir ? `
        <div class="cartao-form">
          <label class="linha-campo">Valor em ${FORMAS[estado.forma]}
            <input id="valor1" inputmode="decimal" placeholder="0,00" value="${esc(estado.valor1)}">
          </label>
          <span class="det">O resto (${Number.isFinite(v1) && v1 <= t ? reais(arred(t - v1)) : '—'}) em:</span>
          <div class="chips">
            ${formasDisponiveis().filter((f) => f !== estado.forma).map((f) => `<button type="button" class="chip ${estado.forma2 === f ? 'selecionada' : ''}" data-forma2="${f}">${FORMAS[f]}</button>`).join('')}
          </div>
        </div>` : ''}

      <form id="finalizar"><p class="erro" hidden></p>
        <button class="btn grande" ${estado.itens.length ? '' : 'disabled'}>${icone('check')} Finalizar ${reais(t)}</button>
      </form>
      <div class="links"><a href="${ag ? `#/painel/atendimento/${esc(ag.id)}` : '#/painel/caixa'}">Voltar sem receber</a></div>`;
    ligar();
  }

  function ligar() {
    caixa.querySelectorAll('[data-mais]').forEach((b) => b.addEventListener('click', () => {
      const i = estado.itens[b.dataset.mais];
      const p = produtos.find((x) => x.id === i.id);
      if (i.tipo === 'produto' && p && i.qtd >= p.estoque) { toast(`Só tem ${p.estoque} em estoque.`); return; }
      i.qtd += 1;
      desenhar();
    }));
    caixa.querySelectorAll('[data-menos]').forEach((b) => b.addEventListener('click', () => {
      const n = Number(b.dataset.menos);
      estado.itens[n].qtd -= 1;
      if (estado.itens[n].qtd <= 0) estado.itens.splice(n, 1);
      desenhar();
    }));
    caixa.querySelectorAll('[data-adicionar]').forEach((b) => b.addEventListener('click', () => { estado.adicionando = b.dataset.adicionar; desenhar(); }));
    caixa.querySelector('[data-fechar-escolha]')?.addEventListener('click', () => { estado.adicionando = null; desenhar(); });
    caixa.querySelectorAll('[data-escolher]').forEach((b) => b.addEventListener('click', () => {
      const lista = estado.adicionando === 'produto' ? produtos : servicos;
      const p = lista.find((x) => x.id === b.dataset.escolher);
      const ja = estado.itens.find((i) => i.id === p.id && i.tipo === estado.adicionando);
      if (ja) ja.qtd += 1;
      else estado.itens.push({ tipo: estado.adicionando, id: p.id, nome: p.nome, preco: p.preco, qtd: 1 });
      estado.adicionando = null;
      desenhar();
    }));
    const desc = caixa.querySelector('#desconto');
    desc.addEventListener('change', () => {
      const v = desc.value.trim() ? lerValor(desc.value) : 0;
      if (!Number.isFinite(v) || v < 0) { toast('Desconto inválido. Use números, como 5 ou 7,50.'); desc.value = valorCampo(estado.desconto); return; }
      estado.desconto = Math.min(v, subtotal());
      desenhar();
    });
    caixa.querySelectorAll('[data-forma]').forEach((b) => b.addEventListener('click', () => {
      estado.forma = b.dataset.forma;
      if (estado.forma2 === estado.forma) estado.forma2 = formasDisponiveis().find((f) => f !== estado.forma);
      desenhar();
    }));
    caixa.querySelectorAll('[data-forma2]').forEach((b) => b.addEventListener('click', () => { estado.forma2 = b.dataset.forma2; desenhar(); }));
    caixa.querySelector('#dividir').addEventListener('change', (ev) => { estado.dividir = ev.target.checked; desenhar(); });
    const rec = caixa.querySelector('#recebido');
    rec?.addEventListener('input', () => {
      estado.recebido = rec.value;
      const troco = lerValor(rec.value) - total();
      const p = caixa.querySelector('.troco');
      if (Number.isFinite(troco) && troco >= 0) {
        if (p) p.innerHTML = `Troco: <strong>${reais(troco)}</strong>`;
        else rec.closest('label').insertAdjacentHTML('afterend', `<p class="troco">Troco: <strong>${reais(troco)}</strong></p>`);
      } else p?.remove();
    });
    const v1 = caixa.querySelector('#valor1');
    v1?.addEventListener('change', () => { estado.valor1 = v1.value; desenhar(); });

    enviar(caixa.querySelector('#finalizar'), async () => {
      const t = total();
      let pagamentos;
      if (estado.dividir) {
        const v = lerValor(estado.valor1);
        if (!Number.isFinite(v) || v <= 0 || v >= t) throw erroTela(`Digite quanto foi em ${FORMAS[estado.forma]} (menos que o total de ${reais(t)}).`);
        pagamentos = [{ forma: estado.forma, valor: v }, { forma: estado.forma2, valor: arred(t - v) }];
      } else {
        pagamentos = [{ forma: estado.forma, valor: t }];
      }
      pagamentos = pagamentos.filter((p) => p.valor > 0);
      if (!t) pagamentos = [];
      const r = await dados.fecharComanda({ ag, cliente, itens: estado.itens, desconto: estado.desconto, pagamentos });
      const fiado = pagamentos.find((p) => p.forma === 'fiado');
      caixa.innerHTML = `
        <h1>Recebido!</h1>
        <p class="sucesso">${cliente ? esc(cliente.nome) : 'Venda avulsa'} · ${reais(r.total)} · ${pagamentos.map((p) => `${FORMAS[p.forma]} ${reais(p.valor)}`).join(' + ') || 'sem valor'}</p>
        ${fiado ? `<p class="aviso-amarelo">${reais(fiado.valor)} ficou no fiado. Agora ${esc(cliente.nome.split(' ')[0])} deve ${reais((cliente.saldoDevedor ?? 0) + fiado.valor)}.</p>` : ''}
        ${r.caixaAbertoAgora ? '<p class="nota">O caixa estava fechado e foi aberto agora, com R$ 0,00 na gaveta.</p>' : ''}
        <div class="acoes">
          <a class="btn contorno" href="#/painel">Voltar à agenda</a>
          <a class="btn contorno" href="#/painel/caixa">Ver o caixa</a>
        </div>`;
    });
  }

  desenhar();
}

// ---------- caixa do dia ----------

// Soma o que entrou por forma de pagamento e quanto tem de dinheiro na gaveta
export function somarCaixa(caixa, movimentos) {
  const porForma = { dinheiro: 0, pix: 0, debito: 0, credito: 0 };
  let retiradas = 0;
  let entradas = 0;
  for (const m of movimentos) {
    if (m.tipo === 'retirada') retiradas += m.valor;
    else if (m.tipo === 'entrada') entradas += m.valor;
    else porForma[m.forma] = (porForma[m.forma] ?? 0) + m.valor;
  }
  const recebido = Object.values(porForma).reduce((s, v) => s + v, 0);
  const gaveta = arred(caixa.valorInicial + porForma.dinheiro + entradas - retiradas);
  return { porForma, retiradas: arred(retiradas), entradas: arred(entradas), recebido: arred(recebido), gaveta };
}

export async function telaCaixa() {
  app.innerHTML = `${abas('#/painel/caixa')}<div class="estreito"><p class="carregando">Carregando…</p></div>`;
  const caixa = app.querySelector('.estreito');
  let aberto;
  let fechados;
  try {
    [aberto, fechados] = await Promise.all([dados.getCaixaAberto(), dados.listarCaixasFechados()]);
  } catch (e) {
    console.error(e);
    caixa.innerHTML = '<h1>Caixa</h1><p class="erro">Não foi possível carregar o caixa.</p>';
    return;
  }

  const historico = fechados.length ? `
    <h2>Caixas fechados</h2>
    <ul class="historico">${fechados.map((c) => `
      <li><div class="linha-simples">
        <span>${esc(dataTexto(c.abertoEm, { weekday: 'short', day: '2-digit', month: '2-digit' }))}</span>
        <span>Recebido ${reais(c.resumo?.recebido ?? 0)}</span>
        <span class="det">Gaveta ${reais(c.resumo?.gaveta ?? 0)}</span>
      </div></li>`).join('')}</ul>` : '';

  if (!aberto) {
    caixa.innerHTML = `
      ${pegarAviso()}
      <h1>Caixa</h1>
      <p class="sub">O caixa está fechado. Abra no começo do dia. Se esquecer, ele abre sozinho no primeiro "Receber".</p>
      <form class="cartao-form" id="abrir">
        <label>Quanto tem de dinheiro na gaveta agora? (troco)
          <input name="valor" inputmode="decimal" placeholder="0,00"></label>
        <p class="erro" hidden></p>
        <button class="btn grande">Abrir caixa</button>
      </form>
      <a class="btn contorno" href="#/painel/receber/avulsa">${icone('mais')} Venda avulsa (sem atendimento)</a>
      ${historico}`;
    enviar(caixa.querySelector('#abrir'), async (f) => {
      const v = f.valor.value.trim() ? lerValor(f.valor.value) : 0;
      if (!Number.isFinite(v) || v < 0) throw erroTela('Valor inválido. Use números, como 50 ou 50,00.');
      await dados.abrirCaixa({ valorInicial: v });
      avisar('Caixa aberto.');
      ir('#/painel/caixa');
    });
    return;
  }

  const movimentos = await dados.listarMovimentos(aberto.id).catch(() => []);
  const s = somarCaixa(aberto, movimentos);
  const nomeMov = { comanda: 'Atendimento', fiado: 'Fiado recebido', entrada: 'Entrada', retirada: 'Retirada' };

  caixa.innerHTML = `
    ${pegarAviso()}
    <h1>Caixa</h1>
    <p class="sub">Aberto ${esc(quandoTexto(aberto.abertoEm))} às ${horaTexto(aberto.abertoEm)}${aberto.automatico ? ' (abriu sozinho)' : ''} · começou com ${reais(aberto.valorInicial)}</p>

    <div class="gaveta">
      <span>Dinheiro na gaveta</span>
      <strong>${reais(s.gaveta)}</strong>
    </div>
    <div class="numeros quatro">
      ${['dinheiro', 'pix', 'debito', 'credito'].map((f) => `<div><strong>${reais(s.porForma[f])}</strong><span>${FORMAS[f]}</span></div>`).join('')}
    </div>
    <p class="destaque-linha">Total recebido: <strong>${reais(s.recebido)}</strong></p>

    <div class="acoes">
      <a class="btn" href="#/painel/receber/avulsa">${icone('mais')} Venda avulsa</a>
      <button class="btn contorno" data-mov="entrada">+ Entrada</button>
      <button class="btn contorno" data-mov="retirada">− Retirada</button>
      <button class="btn contorno" id="abrir-fechar">Fechar caixa</button>
    </div>

    <form class="cartao-form" id="form-mov" hidden>
      <h2 id="titulo-mov"></h2>
      <label>Valor (R$) <input name="valor" inputmode="decimal" placeholder="0,00" required></label>
      <label>Descrição <input name="descricao" maxlength="80" required placeholder="Ex.: comprei lâminas"></label>
      <p class="erro" hidden></p>
      <div class="acoes"><button type="button" class="btn contorno" data-cancelar-mov>Voltar</button><button class="btn">Salvar</button></div>
    </form>

    <form class="cartao-form" id="form-fechar" hidden>
      <h2>Fechar caixa</h2>
      <div class="resumo">
        ${['dinheiro', 'pix', 'debito', 'credito'].map((f) => `<div><span>${FORMAS[f]}</span><span>${reais(s.porForma[f])}</span></div>`).join('')}
        <div><span>Entradas / retiradas</span><span>+${reais(s.entradas)} / −${reais(s.retiradas)}</span></div>
        <div><span><strong>Deve ter na gaveta</strong></span><span><strong>${reais(s.gaveta)}</strong></span></div>
      </div>
      <label>Quanto tem na gaveta? (opcional, para conferir)
        <input name="contado" inputmode="decimal" placeholder="${valorCampo(s.gaveta)}"></label>
      <p class="diferenca" hidden></p>
      <p class="erro" hidden></p>
      <div class="acoes"><button type="button" class="btn contorno" data-cancelar-fechar>Voltar</button><button class="btn">Fechar caixa</button></div>
    </form>

    <h2>Movimentos</h2>
    ${movimentos.length ? `<ul class="historico">${movimentos.map((m) => `
      <li><div class="linha-simples">
        <span>${horaTexto(m.criadoEm)}</span>
        <span>${esc(m.descricao || nomeMov[m.tipo])}<span class="det"> · ${m.tipo === 'retirada' || m.tipo === 'entrada' ? nomeMov[m.tipo] : FORMAS[m.forma]}</span></span>
        <span class="${m.tipo === 'retirada' ? 'negativo' : 'positivo'}">${m.tipo === 'retirada' ? '−' : '+'}${reais(m.valor)}</span>
      </div></li>`).join('')}</ul>` : '<p class="vazio">Nada ainda neste caixa.</p>'}
    ${historico}`;

  const formMov = caixa.querySelector('#form-mov');
  let tipoMov = 'entrada';
  caixa.querySelectorAll('[data-mov]').forEach((b) => b.addEventListener('click', () => {
    tipoMov = b.dataset.mov;
    caixa.querySelector('#titulo-mov').textContent = tipoMov === 'entrada' ? 'Entrada de dinheiro' : 'Retirada de dinheiro';
    formMov.descricao.placeholder = tipoMov === 'entrada' ? 'Ex.: troco que trouxe de casa' : 'Ex.: comprei lâminas';
    formMov.hidden = false;
    formMov.valor.focus();
  }));
  caixa.querySelector('[data-cancelar-mov]').addEventListener('click', () => { formMov.hidden = true; });
  enviar(formMov, async (f) => {
    const v = lerValor(f.valor.value);
    if (!Number.isFinite(v) || v <= 0) throw erroTela('Valor inválido. Use números, como 20 ou 12,50.');
    await dados.registrarMovimento({ tipo: tipoMov, valor: v, descricao: f.descricao.value.trim() });
    avisar(tipoMov === 'entrada' ? 'Entrada registrada.' : 'Retirada registrada.');
    ir('#/painel/caixa');
  });

  const formFechar = caixa.querySelector('#form-fechar');
  caixa.querySelector('#abrir-fechar').addEventListener('click', () => { formFechar.hidden = false; formFechar.contado.focus(); });
  caixa.querySelector('[data-cancelar-fechar]').addEventListener('click', () => { formFechar.hidden = true; });
  formFechar.contado.addEventListener('input', () => {
    const p = formFechar.querySelector('.diferenca');
    const v = lerValor(formFechar.contado.value);
    if (!Number.isFinite(v)) { p.hidden = true; return; }
    const d = arred(v - s.gaveta);
    p.hidden = false;
    p.className = `diferenca ${d === 0 ? 'positivo' : 'negativo'}`;
    p.textContent = d === 0 ? 'Bateu certinho!' : d > 0 ? `Sobrando ${reais(d)}` : `Faltando ${reais(-d)}`;
  });
  enviar(formFechar, async (f) => {
    const contado = f.contado.value.trim() ? lerValor(f.contado.value) : null;
    if (contado !== null && !Number.isFinite(contado)) throw erroTela('Valor inválido. Use números, como 150 ou 150,50.');
    await dados.fecharCaixa(aberto.id, { resumo: s, valorContado: contado });
    avisar(`Caixa fechado. Recebido no período: ${reais(s.recebido)}.`);
    ir('#/painel/caixa');
  });
}

// ---------- produtos ----------

export async function telaProdutos() {
  app.innerHTML = `
    ${abas('#/painel/produtos')}
    <div class="estreito">
      ${pegarAviso()}
      <h1>Produtos</h1>
      <p class="sub">Pomadas, óleos e o que mais vender. Ao receber, o estoque baixa sozinho.</p>
      <button class="btn" id="novo">${icone('mais')} Novo produto</button>
      <div id="form-produto"></div>
      <div class="lista" id="lista"><p class="carregando">Carregando…</p></div>
    </div>`;
  const elForm = app.querySelector('#form-produto');
  const elLista = app.querySelector('#lista');
  let produtos;
  try {
    produtos = await dados.listarProdutos({ todos: true });
  } catch (e) {
    console.error(e);
    elLista.innerHTML = '<p class="erro">Não foi possível carregar os produtos.</p>';
    return;
  }
  const acabando = (p) => p.ativo !== false && p.estoque <= (p.estoqueMinimo ?? 0);
  elLista.innerHTML = produtos.length ? produtos.map((p) => `
    <div class="ag ${p.ativo === false ? 'passado' : ''}">
      <div class="linha">
        <div><strong>${esc(p.nome)}</strong><div class="det">${reais(p.preco)}</div></div>
        <span class="etiqueta ${acabando(p) ? 'Faltou' : 'Concluido'}">${p.ativo === false ? 'Desativado' : `${p.estoque} em estoque${acabando(p) ? ' · acabando' : ''}`}</span>
      </div>
      <div class="acoes"><button class="btn secundario" data-editar="${esc(p.id)}">Editar / repor estoque</button></div>
    </div>`).join('') : '<p class="vazio">Nenhum produto cadastrado ainda.</p>';

  app.querySelector('#novo').addEventListener('click', () => formulario(null));
  elLista.querySelectorAll('[data-editar]').forEach((b) => b.addEventListener('click', () => formulario(produtos.find((p) => p.id === b.dataset.editar))));

  function formulario(p) {
    elForm.innerHTML = `
      <form class="cartao-form">
        <h2>${p ? 'Editar produto' : 'Novo produto'}</h2>
        <label>Nome <input name="nome" required maxlength="40" value="${esc(p?.nome ?? '')}" placeholder="Ex.: Pomada modeladora"></label>
        <label>Preço de venda (R$) <input name="preco" required inputmode="decimal" value="${valorCampo(p?.preco)}" placeholder="35,00"></label>
        <div class="campos-linha">
          <label>Quantidade em estoque <input name="estoque" required inputmode="numeric" value="${p?.estoque ?? ''}" placeholder="10"></label>
          <label>Avisar quando tiver <input name="minimo" inputmode="numeric" value="${p?.estoqueMinimo ?? 2}"></label>
        </div>
        ${p ? `<label class="check"><input type="checkbox" name="ativo" ${p.ativo !== false ? 'checked' : ''}> Ativo (aparece para vender)</label>` : ''}
        <p class="erro" hidden></p>
        <div class="acoes"><button type="button" class="btn secundario" data-fechar>Cancelar</button><button class="btn">Salvar</button></div>
      </form>`;
    elForm.querySelector('[data-fechar]').addEventListener('click', () => { elForm.innerHTML = ''; });
    elForm.querySelector('input').focus();
    enviar(elForm.querySelector('form'), async (f) => {
      const preco = lerValor(f.preco.value);
      if (!Number.isFinite(preco)) throw erroTela('Preço inválido. Use números, como 35 ou 35,90.');
      const estoque = Number(f.estoque.value);
      const minimo = Number(f.minimo.value || 0);
      if (!Number.isInteger(estoque) || estoque < 0 || !Number.isInteger(minimo) || minimo < 0) throw erroTela('Estoque e aviso precisam ser números inteiros, como 10.');
      await dados.salvarProduto({ id: p?.id, nome: f.nome.value.trim(), preco, estoque, estoqueMinimo: minimo, ativo: p ? f.ativo.checked : true });
      avisar(p ? 'Produto atualizado.' : 'Produto cadastrado.');
      ir('#/painel/produtos');
    });
  }
}

// ---------- quem deve (fiado) ----------

export async function telaDevedores() {
  app.innerHTML = `${abas('#/painel/fiado')}<div class="estreito"><p class="carregando">Carregando…</p></div>`;
  const caixa = app.querySelector('.estreito');
  const devedores = await dados.listarDevedores().catch(() => null);
  if (!devedores) { caixa.innerHTML = '<h1>Quem deve</h1><p class="erro">Não foi possível carregar.</p>'; return; }
  const total = devedores.reduce((s, c) => s + c.saldoDevedor, 0);
  caixa.innerHTML = `
    <h1>Quem deve</h1>
    <p class="sub">Clientes com fiado em aberto. Toque no nome para receber.</p>
    <div class="gaveta"><span>Total em aberto</span><strong>${reais(total)}</strong></div>
    ${devedores.length ? `<ul class="historico">${devedores.map((c) => `
      <li><a href="#/painel/cliente/${esc(c.id)}">
        <span>${esc(c.nome)}</span><span></span><span class="negativo">${reais(c.saldoDevedor)}</span>
      </a></li>`).join('')}</ul>` : '<p class="vazio">Ninguém devendo. 👍</p>'}`;
}

// ---------- resumo (levantamentos) ----------

const PERIODOS = {
  hoje: 'Hoje',
  semana: 'Últimos 7 dias',
  mes: 'Este mês',
  passado: 'Mês passado',
};
let periodoAtual = 'hoje';

function intervaloDoPeriodo(p) {
  const hoje = diaISO(new Date());
  const [ano, mes] = hoje.split('-').map(Number);
  const primeiro = (a, m) => `${a}-${String(m).padStart(2, '0')}-01`;
  if (p === 'hoje') return [hoje, somarDias(hoje, 1)];
  if (p === 'semana') return [somarDias(hoje, -6), somarDias(hoje, 1)];
  if (p === 'mes') return [primeiro(ano, mes), somarDias(hoje, 1)];
  const anterior = mes === 1 ? [ano - 1, 12] : [ano, mes - 1];
  return [primeiro(...anterior), primeiro(ano, mes)];
}

export async function telaResumo() {
  const [ini, fim] = intervaloDoPeriodo(periodoAtual);
  app.innerHTML = `
    ${abas('#/painel/resumo')}
    <div class="estreito">
      <h1>Resumo</h1>
      <div class="chips rolar">${Object.entries(PERIODOS).map(([k, t]) => `<button type="button" class="chip ${k === periodoAtual ? 'selecionada' : ''}" data-periodo="${k}">${t}</button>`).join('')}</div>
      <div id="resumo-conteudo"><p class="carregando">Calculando…</p></div>
    </div>`;
  app.querySelectorAll('[data-periodo]').forEach((b) => b.addEventListener('click', () => { periodoAtual = b.dataset.periodo; ir('#/painel/resumo'); }));

  const el = app.querySelector('#resumo-conteudo');
  let r;
  try {
    r = await dados.dadosResumo(dataLocal(ini, '00:00'), dataLocal(fim, '00:00'));
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível calcular. Tente de novo.</p>';
    return;
  }
  const comandas = r.comandas.filter((c) => c.status !== 'cancelada');
  const faturamento = arred(comandas.reduce((s, c) => s + c.total, 0));
  const fiado = arred(comandas.reduce((s, c) => s + (c.fiado ?? 0), 0));
  const contagem = (st) => r.agendamentos.filter((a) => a.status === st).length;
  const atendidos = contagem('Concluido');
  const faltas = contagem('Faltou');
  const cancelados = contagem('Cancelado');

  const porForma = {};
  const porServico = {};
  const porProduto = {};
  for (const c of comandas) {
    for (const p of c.pagamentos ?? []) porForma[p.forma] = arred((porForma[p.forma] ?? 0) + p.valor);
    for (const i of c.itens ?? []) {
      const alvo = i.tipo === 'produto' ? porProduto : porServico;
      alvo[i.nome] = alvo[i.nome] ?? { qtd: 0, valor: 0 };
      alvo[i.nome].qtd += i.qtd;
      alvo[i.nome].valor = arred(alvo[i.nome].valor + i.preco * i.qtd);
    }
  }
  const tabela = (obj, vazio) => {
    const linhas = Object.entries(obj).sort((a, b) => b[1].valor - a[1].valor);
    return linhas.length ? `<ul class="historico">${linhas.map(([nome, v]) => `
      <li><div class="linha-simples"><span>${v.qtd}×</span><span>${esc(nome)}</span><span>${reais(v.valor)}</span></div></li>`).join('')}</ul>` : `<p class="vazio">${vazio}</p>`;
  };
  const devendo = r.devedores.reduce((s, c) => s + c.saldoDevedor, 0);

  el.innerHTML = `
    <p class="nota">${esc(maiuscula(dataTexto(dataLocal(ini, '12:00'), { day: '2-digit', month: '2-digit' })))}${fim !== somarDias(ini, 1) ? ` a ${esc(dataTexto(dataLocal(somarDias(fim, -1), '12:00'), { day: '2-digit', month: '2-digit' }))}` : ''}</p>
    <div class="gaveta"><span>Faturamento</span><strong>${reais(faturamento)}</strong></div>
    <div class="numeros">
      <div><strong>${atendidos}</strong><span>atendidos</span></div>
      <div><strong>${reais(comandas.length ? arred(faturamento / comandas.length) : 0)}</strong><span>ticket médio</span></div>
      <div><strong>${faltas}</strong><span>${faltas === 1 ? 'falta' : 'faltas'}</span></div>
    </div>
    <p class="nota">${cancelados} ${cancelados === 1 ? 'cancelado' : 'cancelados'} no período${fiado ? ` · ${reais(fiado)} foi para o fiado` : ''}.</p>

    <h2>Como pagaram</h2>
    ${Object.keys(porForma).length ? `<div class="numeros quatro">${Object.entries(FORMAS).filter(([k]) => porForma[k]).map(([k, t]) => `<div><strong>${reais(porForma[k])}</strong><span>${t}</span></div>`).join('')}</div>` : '<p class="vazio">Nenhum pagamento no período.</p>'}

    <h2>Serviços</h2>
    ${tabela(porServico, 'Nenhum serviço recebido no período.')}

    <h2>Produtos vendidos</h2>
    ${tabela(porProduto, 'Nenhum produto vendido no período.')}

    <h2>Fiado em aberto (hoje)</h2>
    <p><a href="#/painel/fiado">${reais(devendo)} de ${r.devedores.length} ${r.devedores.length === 1 ? 'cliente' : 'clientes'}</a></p>`;
}

// ---------- menu "Mais" ----------

export async function telaMais() {
  app.innerHTML = `
    ${abas('#/painel/mais')}
    <div class="estreito">
      <h1>Mais</h1>
      <ul class="menu-mais">
        <li><a href="#/painel/resumo">${icone('grafico')}<span><strong>Resumo</strong><span class="det">Faturamento, atendimentos, faltas e mais vendidos</span></span></a></li>
        <li><a href="#/painel/fiado">${icone('alerta')}<span><strong>Quem deve</strong><span class="det" id="mais-fiado">Fiado em aberto</span></span></a></li>
        <li><a href="#/painel/produtos">${icone('caixa')}<span><strong>Produtos e estoque</strong><span class="det" id="mais-produtos">Cadastrar e repor</span></span></a></li>
        <li><a href="#/painel/servicos">${icone('tesoura')}<span><strong>Serviços</strong><span class="det">Nome, preço e duração</span></span></a></li>
        <li><a href="#/painel/horarios">${icone('relogio')}<span><strong>Horários</strong><span class="det">Expediente, horários extras e folgas</span></span></a></li>
      </ul>
    </div>`;
  // Avisos rápidos: quanto está no fiado e quantos produtos estão acabando
  const [devedores, produtos] = await Promise.all([dados.listarDevedores().catch(() => []), dados.listarProdutos().catch(() => [])]);
  const elFiado = app.querySelector('#mais-fiado');
  const elProd = app.querySelector('#mais-produtos');
  if (elFiado && devedores.length) elFiado.textContent = `${reais(devedores.reduce((s, c) => s + c.saldoDevedor, 0))} de ${devedores.length} ${devedores.length === 1 ? 'cliente' : 'clientes'}`;
  const acabando = produtos.filter((p) => p.estoque <= (p.estoqueMinimo ?? 0));
  if (elProd && acabando.length) { elProd.textContent = `${acabando.length} ${acabando.length === 1 ? 'produto acabando' : 'produtos acabando'}`; elProd.classList.add('negativo'); }
}
