// O dono marca horário para quem ligou ou mandou WhatsApp. Pode ser cliente da lista
// ou cadastrado na hora. Sem limite de antecedência e também fora do expediente.
import { BLOCO_MIN } from './config.js';
import { dataLocal, diaISO, diaDaSemana, somarDias, horaTexto, dataTexto, diaBloqueado } from './agenda.js';
import {
  app, esc, reais, duracaoTexto, telefoneTexto, formatarTelefone, enviar, erroTela, marcar, icone, ir,
} from './ui.js';
import { avisoDiaBloqueado, marcarDiasBloqueados } from './seletor.js';
import { abas, maiuscula, iniciais, semAcento, quandoTexto, zapMarcado } from './painel-comum.js';
import { vistaAgenda } from './painel.js';
import * as dados from './dados.js';

const BLOCO_MS = BLOCO_MIN * 60000;
const PRIMEIRO = '06:00'; // horários oferecidos ao dono (fora do expediente aparecem marcados)
const ULTIMO = '22:00';

// param: "cliente=ID&dia=2026-11-04&hora=09:30" (tudo opcional)
export async function telaMarcar(_usuario, param) {
  const pedido = new URLSearchParams(param ?? '');
  const escolha = { cliente: null, servico: null, dia: pedido.get('dia') ?? diaISO(new Date()), inicio: null, repetir: 0 };
  const horaPedida = pedido.get('hora');

  app.innerHTML = `
    ${abas('#/painel')}
    <div class="estreito" id="marcar">
      <h1>Marcar horário</h1>
      <p class="sub">Para cliente que ligou ou mandou mensagem. Aqui você pode marcar em cima da hora e fora do expediente.</p>
      <h2>1. Cliente</h2>
      <div id="passo-cliente"><p class="carregando">Carregando…</p></div>
      <h2>2. Serviço</h2>
      <div id="passo-servico"></div>
      <div id="passo-data"></div>
      <div id="passo-final"></div>
      <div class="links"><a href="#/painel">Voltar à agenda</a></div>
    </div>`;

  const elCliente = app.querySelector('#passo-cliente');
  const elServico = app.querySelector('#passo-servico');
  const elData = app.querySelector('#passo-data');
  const elFinal = app.querySelector('#passo-final');

  let clientes = [];
  let servicos = [];
  try {
    [clientes, servicos] = await Promise.all([dados.listarClientes(), dados.listarServicos()]);
  } catch (e) {
    console.error(e);
    elCliente.innerHTML = '<p class="erro">Não foi possível carregar. Confira a internet e tente de novo.</p>';
    return;
  }

  // ---------- 1. cliente (campo que abre a tela de escolha) ----------
  const linhaCliente = (c) => `
    <span class="avatar">${esc(iniciais(c.nome))}</span>
    <span class="cliente-info"><strong>${esc(c.nome)}</strong><span class="det">${c.telefone ? esc(telefoneTexto(c.telefone)) : 'Sem telefone'}</span></span>`;

  const desenharCliente = () => {
    const c = escolha.cliente;
    elCliente.innerHTML = `
      <button type="button" class="campo-escolha ${c ? 'escolhido' : ''}" id="campo-cliente">
        ${c ? linhaCliente(c) : `<span class="ce-icone">${icone('pessoas')}</span><span class="ce-vazio">Escolher cliente</span>`}
        <span class="ce-seta" aria-hidden="true">›</span>
      </button>`;
    elCliente.querySelector('#campo-cliente').addEventListener('click', escolherCliente);
  };

  const escolherCliente = () => telaEscolha({
    titulo: 'Escolher cliente',
    placeholder: 'Buscar pelo nome ou telefone',
    itens: clientes,
    filtrar: (c, termo, digitos) => semAcento(c.nome).includes(termo)
      || (digitos.length >= 3 && String(c.telefone ?? '').replace(/\D/g, '').includes(digitos)),
    linha: (c) => `<button type="button" class="cliente-linha" data-id="${esc(c.id)}">${linhaCliente(c)}</button>`,
    vazio: 'Ninguém com esse nome. Use "Cliente novo".',
    topo: `
      <button type="button" class="btn contorno" data-novo>${icone('mais')} Cliente novo</button>
      <form class="cartao-form" data-form-novo hidden>
        <label>Nome <input name="nome" maxlength="60" autocomplete="off"></label>
        <label>Celular (WhatsApp) <input name="telefone" type="tel" inputmode="tel" placeholder="(35) 99999-9999"></label>
        <p class="nota">O celular é para mandar lembrete e confirmação pelo WhatsApp. Se não tiver, pode deixar em branco.</p>
        <p class="erro" hidden></p>
        <button class="btn">Cadastrar e escolher</button>
      </form>`,
    aoAbrir: (tela, busca, escolher) => {
      const form = tela.querySelector('[data-form-novo]');
      tela.querySelector('[data-novo]').addEventListener('click', (ev) => {
        ev.currentTarget.hidden = true;
        form.hidden = false;
        // Aproveita o que já foi digitado na busca
        if (/\d{4}/.test(busca.value)) form.telefone.value = busca.value;
        else form.nome.value = busca.value.trim();
        (form.nome.value ? form.telefone : form.nome).focus();
      });
      enviar(form, async (f) => {
        const nome = f.nome.value.trim();
        if (!nome) throw erroTela('Digite o nome do cliente.');
        let telefone = '';
        if (f.telefone.value.trim()) {
          telefone = formatarTelefone(f.telefone.value);
          if (!telefone) throw erroTela('Digite o celular com DDD, por exemplo: (35) 99999-9999.');
        }
        const id = await dados.salvarCliente({ nome, telefone });
        const novo = { id, nome, telefone };
        clientes.push(novo);
        escolher(novo);
      });
    },
    aoEscolher: (c) => { escolha.cliente = c; desenharCliente(); atualizar(); },
  });

  const clientePedido = pedido.get('cliente') && clientes.find((c) => c.id === pedido.get('cliente'));
  if (clientePedido) escolha.cliente = clientePedido;
  desenharCliente();

  // ---------- 2. serviço (campo que abre a tela de escolha) ----------
  if (!servicos.length) {
    elServico.innerHTML = '<p class="vazio">Nenhum serviço cadastrado. <a href="#/painel/servicos">Cadastre os serviços</a> primeiro.</p>';
    return;
  }
  const linhaServico = (s) => `
    <span><span class="nome">${esc(s.nome)}</span><br><span class="det">${duracaoTexto(s.duracaoMin)}</span></span>
    <span class="preco">${reais(s.preco)}</span>`;

  const desenharServico = () => {
    const s = escolha.servico;
    elServico.innerHTML = `
      <button type="button" class="campo-escolha ${s ? 'escolhido' : ''}" id="campo-servico">
        ${s ? `<span class="ce-servico">${linhaServico(s)}</span>` : `<span class="ce-icone">${icone('tesoura')}</span><span class="ce-vazio">Escolher serviço</span>`}
        <span class="ce-seta" aria-hidden="true">›</span>
      </button>`;
    elServico.querySelector('#campo-servico').addEventListener('click', () => telaEscolha({
      titulo: 'Escolher serviço',
      placeholder: 'Buscar serviço',
      itens: servicos,
      filtrar: (sv, termo) => semAcento(sv.nome).includes(termo),
      linha: (sv) => `<button type="button" class="opcao ${sv === escolha.servico ? 'selecionada' : ''}" data-id="${esc(sv.id)}">${linhaServico(sv)}</button>`,
      vazio: 'Nenhum serviço com esse nome.',
      aoEscolher: (sv) => {
        escolha.servico = sv;
        desenharServico();
        desenharDias();
        atualizar();
      },
    }));
  };
  desenharServico();

  // ---------- 3. dia e horário ----------
  function desenharDias() {
    const hoje = diaISO(new Date());
    const dias = Array.from({ length: 60 }, (_, i) => somarDias(hoje, i));
    if (!dias.includes(escolha.dia)) escolha.dia = hoje;
    elData.innerHTML = `
      <h2>3. Dia</h2>
      <div class="dias">${dias.map((d) => {
        const data = dataLocal(d, '12:00');
        return `<button type="button" class="dia ${d === escolha.dia ? 'selecionada' : ''}" data-dia="${d}">
          <span class="sem">${d === hoje ? 'hoje' : dataTexto(data, { weekday: 'short' }).replace('.', '')}</span>
          <span class="num">${dataTexto(data, { day: '2-digit' })}</span>
          <span class="sem">${dataTexto(data, { month: 'short' }).replace('.', '')}</span>
        </button>`;
      }).join('')}</div>
      <h2>4. Horário</h2>
      <div id="horas"><p class="carregando">Buscando horários livres…</p></div>`;
    elData.querySelector('.dia.selecionada')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    marcarDiasBloqueados(elData.querySelector('.dias'));
    elData.querySelectorAll('.dia').forEach((b) => b.addEventListener('click', () => {
      escolha.dia = b.dataset.dia;
      escolha.inicio = null;
      marcar(elData.querySelector('.dias'), b);
      desenharHoras();
      atualizar();
    }));
    desenharHoras();
  }

  async function desenharHoras() {
    const el = elData.querySelector('#horas');
    const dia = escolha.dia;
    const servico = escolha.servico;
    el.innerHTML = '<p class="carregando">Buscando horários livres…</p>';
    let horarios;
    let bloqueado = false;
    try {
      const d = await dados.dadosDoDia(dia);
      bloqueado = diaBloqueado({ ...d, dia });
      horarios = horariosDoDono(dia, servico.duracaoMin, d);
    } catch (e) {
      console.error(e);
      el.innerHTML = '<p class="erro">Não foi possível carregar os horários. Tente de novo.</p>';
      return;
    }
    if (dia !== escolha.dia || servico !== escolha.servico) return; // trocou no meio do caminho
    if (bloqueado) {
      el.innerHTML = avisoDiaBloqueado(true);
      return;
    }

    const dentro = horarios.filter((h) => h.dentro);
    const fora = horarios.filter((h) => !h.dentro);
    const botao = (h) => `<button type="button" class="hora ${h.dentro ? '' : 'fora'}" data-ms="${h.inicio.getTime()}">${horaTexto(h.inicio)}</button>`;
    el.innerHTML = `
      ${dentro.length ? `<div class="horas">${dentro.map(botao).join('')}</div>` : '<p class="vazio">Nenhum horário livre no expediente deste dia.</p>'}
      ${fora.length ? `
        <details class="fora-expediente" ${dentro.length ? '' : 'open'}>
          <summary>Fora do expediente (${fora.length} horários)</summary>
          <div class="horas">${fora.map(botao).join('')}</div>
        </details>` : ''}`;
    el.querySelectorAll('.hora').forEach((b) => b.addEventListener('click', () => {
      escolha.inicio = new Date(Number(b.dataset.ms));
      el.querySelectorAll('.selecionada').forEach((x) => x.classList.remove('selecionada'));
      b.classList.add('selecionada');
      atualizar();
    }));
    // Veio da agenda tocando num horário vazio: já deixa escolhido
    if (horaPedida && dia === pedido.get('dia')) {
      const b = el.querySelector(`.hora[data-ms="${dataLocal(dia, horaPedida).getTime()}"]`);
      if (b) {
        b.closest('details')?.setAttribute('open', '');
        b.click();
      }
    }
  }

  // ---------- 5. repetir, observação e confirmar ----------
  function atualizar() {
    const { cliente, servico, inicio } = escolha;
    if (!cliente || !servico || !inicio) { elFinal.innerHTML = ''; return; }
    const fim = new Date(inicio.getTime() + servico.duracaoMin * 60000);
    elFinal.innerHTML = `
      <h2>5. Repetir?</h2>
      <div class="chips" role="radiogroup" aria-label="Repetir">
        ${[[0, 'Só desta vez'], [1, 'Toda semana'], [2, 'A cada 15 dias']].map(([v, t]) => `
          <button type="button" role="radio" class="chip ${escolha.repetir === v ? 'selecionada' : ''}" aria-checked="${escolha.repetir === v}" data-repetir="${v}">${t}</button>`).join('')}
      </div>
      ${escolha.repetir ? `<p class="nota">${icone('repetir')} Cliente fixo: o horário fica reservado ${escolha.repetir === 1 ? `toda ${dataTexto(inicio, { weekday: 'long' })}` : `a cada 15 dias, na ${dataTexto(inicio, { weekday: 'long' })}`} às ${horaTexto(inicio)}, sempre 12 semanas à frente.</p>` : ''}
      <form class="cartao-form" id="form-final">
        <label>Observação (opcional) <input name="observacao" maxlength="200" placeholder="Ex.: vai trazer o filho junto"></label>
        <div class="resumo">
          <div><span>Cliente</span><span>${esc(cliente.nome)}</span></div>
          <div><span>Serviço</span><span>${esc(servico.nome)}</span></div>
          <div><span>Quando</span><span>${esc(maiuscula(dataTexto(inicio)))}</span></div>
          <div><span>Horário</span><span>${horaTexto(inicio)} às ${horaTexto(fim)}</span></div>
          <div><span>Valor</span><span>${reais(servico.preco)}</span></div>
        </div>
        <p class="erro" hidden></p>
        <button class="btn grande">${icone('calendario')} Marcar horário</button>
      </form>`;
    elFinal.querySelectorAll('[data-repetir]').forEach((b) => b.addEventListener('click', () => {
      escolha.repetir = Number(b.dataset.repetir);
      const obs = elFinal.querySelector('[name=observacao]').value;
      atualizar();
      elFinal.querySelector('[name=observacao]').value = obs;
    }));
    enviar(elFinal.querySelector('#form-final'), async (f) => {
      const observacao = f.observacao.value.trim();
      let resultado;
      try {
        if (escolha.repetir) {
          resultado = await dados.criarRecorrencia({ cliente, servico, inicio, intervaloSemanas: escolha.repetir, observacao });
        } else {
          await dados.agendarPeloDono({ cliente, servico, inicio, observacao });
        }
      } catch (e) {
        console.error(e);
        desenharHoras();
        throw erroTela('Esse horário acabou de ser ocupado. Escolha outro.');
      }
      concluido({ cliente, servico, inicio, resultado });
    });
    elFinal.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function concluido({ cliente, servico, inicio, resultado }) {
    const ag = { clienteNome: cliente.nome, clienteTelefone: cliente.telefone, servicoNome: servico.nome, inicio };
    const zap = zapMarcado(ag);
    const conflitos = resultado?.conflitos ?? [];
    vistaAgenda.dia = diaISO(inicio);
    app.querySelector('#marcar').innerHTML = `
      <h1>Marcado!</h1>
      <p class="sucesso">${esc(cliente.nome)} · ${esc(servico.nome)} · ${esc(quandoTexto(inicio))} às ${horaTexto(inicio)}.</p>
      ${resultado ? `<p class="nota">${icone('repetir')} Cliente fixo: ${resultado.criados.length} ${resultado.criados.length === 1 ? 'data reservada' : 'datas reservadas'} nas próximas semanas.</p>` : ''}
      ${conflitos.length ? `
        <div class="aviso-amarelo"><strong>Não deu para reservar:</strong>
          <ul>${conflitos.map((c) => `<li>${esc(maiuscula(dataTexto(c.data, { weekday: 'short', day: '2-digit', month: '2-digit' })))}: ${c.motivo === 'folga' ? 'dia de folga' : 'horário já ocupado'}</li>`).join('')}</ul>
          Se quiser, marque essas datas em outro horário.
        </div>` : ''}
      ${zap ? `<a class="btn whats grande" href="${zap}" target="_blank" rel="noopener">${icone('conversa')} Avisar ${esc(cliente.nome.split(' ')[0])} no WhatsApp</a>` : ''}
      <div class="acoes">
        <a class="btn contorno" href="#/painel">Ver na agenda</a>
        <button type="button" class="btn contorno" id="outro">Marcar outro</button>
      </div>`;
    app.querySelector('#outro').addEventListener('click', () => ir('#/painel/marcar'));
  }
}

// Tela de escolha por cima da tela de marcar (cliente ou serviço): barra de busca e a
// lista toda. Escolheu, volta com o campo preenchido. O "voltar" do celular fecha.
function telaEscolha({ titulo, placeholder, itens, filtrar, linha, vazio, topo = '', aoAbrir, aoEscolher }) {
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

  // Entrada no histórico: o "voltar" do celular fecha esta tela, sem sair da de marcar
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

// Horários livres para o dono num dia: de 06:00 às 22:00, de 30 em 30 minutos.
// "dentro" = está no expediente (ou num horário extra aberto).
export function horariosDoDono(dia, duracaoMin, { barbeiro, extras = [], bloqueios = [], ocupadosMs = [] }) {
  const aberto = new Set();
  const marcarAberto = (ini, fim) => { for (let ms = ini; ms + BLOCO_MS <= fim; ms += BLOCO_MS) aberto.add(ms); };
  for (const p of barbeiro.horarios?.[diaDaSemana(dia)] ?? []) marcarAberto(dataLocal(dia, p.inicio).getTime(), dataLocal(dia, p.fim).getTime());
  for (const e of extras) marcarAberto(e.inicio.getTime(), e.fim.getTime());

  const ocupado = new Set(ocupadosMs);
  const precisa = Math.ceil(duracaoMin / BLOCO_MIN);
  const agora = Date.now();
  const lista = [];
  const fimDoDia = dataLocal(dia, ULTIMO).getTime();
  for (let ms = dataLocal(dia, PRIMEIRO).getTime(); ms + duracaoMin * 60000 <= fimDoDia; ms += BLOCO_MS) {
    if (ms < agora - 15 * 60000) continue; // já passou (deixa 15 min de folga para quem chegou agora)
    const blocos = Array.from({ length: precisa }, (_, i) => ms + i * BLOCO_MS);
    if (blocos.some((b) => ocupado.has(b))) continue;
    const fim = ms + duracaoMin * 60000;
    if (bloqueios.some((b) => b.inicio.getTime() < fim && b.fim.getTime() > ms)) continue; // folga
    lista.push({ inicio: new Date(ms), dentro: blocos.every((b) => aberto.has(b)) });
  }
  return lista;
}
