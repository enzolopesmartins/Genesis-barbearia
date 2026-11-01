// Clientes no painel do dono: lista com busca e a ficha de cada um (dados, histórico,
// WhatsApp e "marcar horário").
import { horaTexto, dataTexto, diaISO } from './agenda.js';
import {
  app, esc, reais, statusTexto, numeroWhats, telefoneTexto, formatarTelefone, enviar, erroTela,
  avisar, pegarAviso, ir, icone,
} from './ui.js';
import { abas, maiuscula, iniciais, semAcento, zapConversa } from './painel-comum.js';
import { FORMAS, lerValor } from './painel-caixa.js';
import { esquecerObservacoes } from './painel.js';
import * as dados from './dados.js';

// Aniversário guardado como "AAAA-MM-DD" (ano opcional: "0000-MM-DD")
const mesDia = (aniversario) => String(aniversario ?? '').slice(5);

export async function telaClientes() {
  app.innerHTML = `
    ${abas('#/painel/clientes')}
    <div class="estreito">
      ${pegarAviso()}
      <div class="cabeca-tela">
        <h1>Clientes</h1>
        <a class="btn-mini ativo" href="#/painel/cliente/novo">+ Novo cliente</a>
      </div>
      <label class="busca">
        <span class="sr">Buscar cliente</span>
        ${icone('lupa')}
        <input id="busca" type="search" placeholder="Buscar pelo nome ou telefone" autocomplete="off">
      </label>
      <div id="aniversarios"></div>
      <p class="nota" id="contagem"></p>
      <div id="lista-clientes"><p class="carregando">Carregando…</p></div>
    </div>
    <a class="fab" href="#/painel/marcar">${icone('calendario')} Marcar</a>`;

  const elLista = app.querySelector('#lista-clientes');
  let clientes;
  try {
    clientes = await dados.listarClientes();
  } catch (e) {
    console.error(e);
    elLista.innerHTML = '<p class="erro">Não foi possível carregar os clientes.</p>';
    return;
  }

  // Aniversariantes de hoje: dá para mandar um parabéns
  const hoje = diaISO(new Date()).slice(5);
  const aniversariantes = clientes.filter((c) => c.aniversario && mesDia(c.aniversario) === hoje);
  if (aniversariantes.length) {
    app.querySelector('#aniversarios').innerHTML = `
      <div class="aviso-amarelo">🎂 <strong>Aniversário hoje:</strong>
        ${aniversariantes.map((c) => `<a href="#/painel/cliente/${esc(c.id)}">${esc(c.nome)}</a>`).join(', ')}
      </div>`;
  }

  const busca = app.querySelector('#busca');
  const desenhar = () => {
    const termo = semAcento(busca.value.trim());
    const digitos = busca.value.replace(/\D/g, '');
    const achados = clientes.filter((c) => !termo
      || semAcento(c.nome).includes(termo)
      || (digitos.length >= 3 && String(c.telefone ?? '').replace(/\D/g, '').includes(digitos)));
    app.querySelector('#contagem').textContent = termo
      ? `${achados.length} de ${clientes.length} clientes`
      : `${clientes.length} ${clientes.length === 1 ? 'cliente' : 'clientes'}`;
    elLista.innerHTML = achados.length
      ? `<ul class="lista-clientes">${achados.slice(0, 200).map(linhaCliente).join('')}</ul>`
      : `<p class="vazio">${clientes.length ? 'Nenhum cliente com esse nome.' : 'Nenhum cliente cadastrado ainda.'}</p>`;
  };
  busca.addEventListener('input', desenhar);
  desenhar();
  busca.focus({ preventScroll: true });
}

function linhaCliente(c) {
  const zap = zapConversa(c);
  return `
    <li>
      <a class="cliente-linha" href="#/painel/cliente/${esc(c.id)}">
        <span class="avatar">${esc(iniciais(c.nome))}</span>
        <span class="cliente-info">
          <strong>${esc(c.nome)}</strong>
          <span class="det">${c.telefone ? esc(telefoneTexto(c.telefone)) : 'Sem telefone'}</span>
        </span>
      </a>
      ${zap ? `<a class="btn-icone whats" href="${zap}" target="_blank" rel="noopener" aria-label="WhatsApp de ${esc(c.nome)}">${icone('conversa')}</a>` : ''}
    </li>`;
}

// ---------- ficha do cliente ----------

const linhaHistorico = (a) => `
  <li><a href="#/painel/atendimento/${esc(a.id)}">
    <span>${esc(dataTexto(a.inicio, { day: '2-digit', month: '2-digit', year: '2-digit' }))} · ${horaTexto(a.inicio)}</span>
    <span>${esc(a.servicoNome)}</span>
    <span class="etiqueta ${esc(a.status)}">${esc(statusTexto(a.status))}</span>
  </a></li>`;

export async function telaCliente(_usuario, id) {
  const novo = id === 'novo';
  app.innerHTML = `${abas('#/painel/clientes')}<div class="estreito"><p class="carregando">Carregando…</p></div>`;
  const caixa = app.querySelector('.estreito');

  let cliente = { nome: '', telefone: '', aniversario: '', observacao: '' };
  let historico = [];
  let fiados = [];
  if (!novo) {
    try {
      [cliente, historico, fiados] = await Promise.all([dados.getCliente(id), dados.historicoCliente(id), dados.historicoFiado(id).catch(() => [])]);
    } catch (e) {
      console.error(e);
    }
    if (!cliente) {
      caixa.innerHTML = '<h1>Cliente</h1><p class="vazio">Cliente não encontrado.</p><div class="links"><a href="#/painel/clientes">Voltar aos clientes</a></div>';
      return;
    }
  }

  const agora = new Date();
  const concluidos = historico.filter((a) => a.status === 'Concluido');
  const faltas = historico.filter((a) => a.status === 'Faltou').length;
  const futuros = historico.filter((a) => a.status === 'Agendado' && a.fim > agora).reverse();
  const passados = historico.filter((a) => !futuros.includes(a) && !(a.status === 'Cancelado' && a.inicio > agora));
  const proximo = futuros[0];
  const ultimo = concluidos[0];
  const zap = zapConversa(cliente);

  caixa.innerHTML = `
    ${pegarAviso()}
    ${novo ? '<h1>Novo cliente</h1>' : `
      <div class="ficha-topo">
        <span class="avatar grande">${esc(iniciais(cliente.nome))}</span>
        <div>
          <h1>${esc(cliente.nome)}</h1>
          <p class="dados-curto">
            <span>${cliente.telefone ? esc(telefoneTexto(cliente.telefone)) : 'Sem telefone'}</span>
            ${cliente.aniversario ? `<span>🎂 ${esc(cliente.aniversario.slice(8, 10))}/${esc(cliente.aniversario.slice(5, 7))}</span>` : ''}
            ${cliente.origem === 'site' ? '<span>Tem conta no site</span>' : ''}
          </p>
        </div>
      </div>
      ${cliente.observacao ? `<p class="obs-destaque">${icone('alerta')} ${esc(cliente.observacao)}</p>` : ''}
      <div class="acoes-ficha">
        <a class="btn" href="#/painel/marcar/cliente=${encodeURIComponent(id)}">${icone('calendario')} Marcar horário</a>
        ${zap ? `<a class="btn whats" href="${zap}" target="_blank" rel="noopener">${icone('conversa')} WhatsApp</a>` : ''}
        ${cliente.telefone ? `<a class="btn contorno" href="tel:+${numeroWhats(cliente.telefone)}">${icone('telefone')} Ligar</a>` : ''}
      </div>
      <div class="numeros">
        <div><strong>${concluidos.length}</strong><span>atendimentos</span></div>
        <div><strong>${reais(concluidos.reduce((s, a) => s + a.preco, 0))}</strong><span>já gastou</span></div>
        <div><strong>${faltas}</strong><span>${faltas === 1 ? 'falta' : 'faltas'}</span></div>
      </div>
      ${cliente.saldoDevedor > 0 ? `
        <div class="cartao-form fiado">
          <div class="gaveta"><span>Deve no fiado</span><strong>${reais(cliente.saldoDevedor)}</strong></div>
          <form id="form-fiado">
            <div class="campos-linha">
              <label>Recebi (R$) <input name="valor" inputmode="decimal" value="${String(cliente.saldoDevedor).replace('.', ',')}"></label>
              <label>Como pagou
                <select name="forma">${['dinheiro', 'pix', 'debito', 'credito'].map((f) => `<option value="${f}">${FORMAS[f]}</option>`).join('')}</select>
              </label>
            </div>
            <p class="erro" hidden></p>
            <button class="btn">${icone('check')} Recebi o pagamento</button>
          </form>
        </div>` : ''}
      ${proximo ? `<p class="destaque-linha">${icone('calendario')} Próximo horário: <a href="#/painel/atendimento/${esc(proximo.id)}">${esc(maiuscula(dataTexto(proximo.inicio)))} às ${horaTexto(proximo.inicio)}</a> · ${esc(proximo.servicoNome)}</p>` : ''}
      ${ultimo ? `<p class="nota">Última vez: ${esc(dataTexto(ultimo.inicio, { day: '2-digit', month: '2-digit', year: 'numeric' }))} · ${esc(ultimo.servicoNome)}</p>` : ''}
      <details class="dobra"><summary>Editar dados e observações</summary>`}
    <form class="cartao-form" id="form-dados">
      <label>Nome <input name="nome" required maxlength="60" autocomplete="off" value="${esc(cliente.nome)}"></label>
      <label>Celular (WhatsApp) <input name="telefone" type="tel" inputmode="tel" placeholder="(35) 99999-9999" value="${esc(cliente.telefone ? telefoneTexto(cliente.telefone) : '')}"></label>
      <label>Aniversário (opcional) <input name="aniversario" type="date" value="${esc(cliente.aniversario ?? '')}"></label>
      <label>Observações (opcional) <textarea name="observacao" rows="2" maxlength="300" placeholder="Ex.: prefere degradê baixo, tem alergia a pomada...">${esc(cliente.observacao ?? '')}</textarea></label>
      <p class="erro" hidden></p>
      <button class="btn">${novo ? 'Cadastrar cliente' : 'Salvar alterações'}</button>
    </form>
    ${novo ? '' : '</details>'}
    ${novo ? '' : `
      ${futuros.length ? `
        <h2>Próximos horários</h2>
        <ul class="historico">${futuros.slice(0, 3).map(linhaHistorico).join('')}</ul>
        ${futuros.length > 3 ? `<p class="nota">E mais ${futuros.length - 3} ${futuros.length - 3 === 1 ? 'horário marcado' : 'horários marcados'} depois desses.</p>` : ''}` : ''}
      <h2>Histórico</h2>
      ${passados.length ? `<ul class="historico">${passados.map(linhaHistorico).join('')}</ul>` : '<p class="vazio">Ainda não tem atendimentos.</p>'}
      ${fiados.length ? `
        <h2>Fiado</h2>
        <ul class="historico">${fiados.slice(0, 15).map((f) => `
          <li><div class="linha-simples">
            <span>${esc(dataTexto(f.criadoEm, { day: '2-digit', month: '2-digit', year: '2-digit' }))}</span>
            <span>${f.tipo === 'divida' ? 'Ficou devendo' : `Pagou (${FORMAS[f.forma] ?? ''})`}</span>
            <span class="${f.tipo === 'divida' ? 'negativo' : 'positivo'}">${f.tipo === 'divida' ? '+' : '−'}${reais(f.valor)}</span>
          </div></li>`).join('')}</ul>` : ''}`}
    <div class="links"><a href="#/painel/clientes">Voltar aos clientes</a></div>`;

  const formFiado = caixa.querySelector('#form-fiado');
  if (formFiado) {
    enviar(formFiado, async (f) => {
      const valor = lerValor(f.valor.value);
      if (!Number.isFinite(valor) || valor <= 0) throw erroTela('Valor inválido. Use números, como 20 ou 12,50.');
      if (valor > cliente.saldoDevedor + 0.001) throw erroTela(`O cliente deve só ${reais(cliente.saldoDevedor)}.`);
      await dados.receberFiado({ id, nome: cliente.nome }, valor, f.forma.value);
      const resta = Math.round((cliente.saldoDevedor - valor) * 100) / 100;
      avisar(resta > 0 ? `Recebido ${reais(valor)}. Ainda deve ${reais(resta)}.` : `Recebido ${reais(valor)}. Fiado quitado!`);
      ir(`#/painel/cliente/${id}`);
    });
  }

  enviar(caixa.querySelector('#form-dados'), async (f) => {
    const nome = f.nome.value.trim();
    if (!nome) throw erroTela('Digite o nome do cliente.');
    let telefone = '';
    if (f.telefone.value.trim()) {
      telefone = formatarTelefone(f.telefone.value);
      if (!telefone) throw erroTela('Digite o celular com DDD, por exemplo: (35) 99999-9999.');
    }
    const novoId = await dados.salvarCliente({
      id: novo ? null : id, nome, telefone, aniversario: f.aniversario.value, observacao: f.observacao.value.trim(),
    });
    esquecerObservacoes();
    avisar(novo ? `${nome} cadastrado.` : 'Dados salvos.');
    ir(`#/painel/cliente/${novoId}`);
  });
}
