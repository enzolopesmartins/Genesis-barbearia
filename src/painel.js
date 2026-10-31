// Painel do dono (seções 8.2 e 11 do guia): agenda do dia e da semana, serviços,
// horário de trabalho, horários extras e folgas. Só quem está em "donos" chega aqui;
// a proteção de verdade são as regras do Firestore.
import { BARBEARIA } from './config.js';
import { diaISO, somarDias, dataLocal, diaDaSemana, horaTexto, dataTexto } from './agenda.js';
import {
  app, esc, reais, duracaoTexto, statusTexto, linkWhats, numeroWhats, telefoneTexto, enviar, erroTela,
  avisar, pegarAviso, toast, ir, aoSairDaTela,
} from './ui.js';
import { seletorHorario } from './seletor.js';
import * as dados from './dados.js';

function abas(atual) {
  const itens = [['#/painel', 'Agenda'], ['#/painel/servicos', 'Serviços'], ['#/painel/horarios', 'Horários']];
  return `<nav class="abas">${itens.map(([h, t]) => `<a href="${h}" class="${h === atual ? 'atual' : ''}">${t}</a>`).join('')}</nav>`;
}

// ---------- agenda ----------

// Guardado entre telas, para voltar ao mesmo dia depois de remarcar
const vista = { modo: 'dia', dia: diaISO(new Date()), cancelados: false };

function intervalo() {
  if (vista.modo === 'dia') return [vista.dia, somarDias(vista.dia, 1)];
  // Semana de segunda a domingo
  const seg = somarDias(vista.dia, -((['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'].indexOf(diaDaSemana(vista.dia)) + 6) % 7));
  return [seg, somarDias(seg, 7)];
}

export function telaAgenda() {
  const [ini, fim] = intervalo();
  const hoje = diaISO(new Date());
  const titulo = vista.modo === 'dia'
    ? (vista.dia === hoje ? 'Hoje, ' : '') + dataTexto(dataLocal(vista.dia, '12:00'))
    : `Semana de ${dataTexto(dataLocal(ini, '12:00'), { day: '2-digit', month: '2-digit' })} a ${dataTexto(dataLocal(somarDias(fim, -1), '12:00'), { day: '2-digit', month: '2-digit' })}`;

  app.innerHTML = `
    ${abas('#/painel')}
    ${pegarAviso()}
    <div class="barra-agenda">
      <div class="grupo">
        <button class="btn-mini" data-mover="-1" aria-label="Anterior">‹</button>
        <button class="btn-mini" data-hoje>Hoje</button>
        <button class="btn-mini" data-mover="1" aria-label="Próximo">›</button>
      </div>
      <div class="grupo alternar">
        <button class="btn-mini ${vista.modo === 'dia' ? 'ativo' : ''}" data-modo="dia">Dia</button>
        <button class="btn-mini ${vista.modo === 'semana' ? 'ativo' : ''}" data-modo="semana">Semana</button>
      </div>
    </div>
    <h1 class="titulo-agenda">${esc(maiuscula(titulo))}</h1>
    <div class="resumo-dia" id="resumo"></div>
    <label class="check"><input type="checkbox" id="ver-cancelados" ${vista.cancelados ? 'checked' : ''}> Mostrar cancelados</label>
    <div id="agenda"><p class="carregando">Carregando…</p></div>`;
  primeirosPassos();

  app.querySelectorAll('[data-mover]').forEach((b) => b.addEventListener('click', () => {
    vista.dia = somarDias(vista.dia, Number(b.dataset.mover) * (vista.modo === 'dia' ? 1 : 7));
    telaAgenda.recarregar();
  }));
  app.querySelector('[data-hoje]').addEventListener('click', () => { vista.dia = hoje; telaAgenda.recarregar(); });
  app.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => { vista.modo = b.dataset.modo; telaAgenda.recarregar(); }));

  const elAgenda = app.querySelector('#agenda');
  const elResumo = app.querySelector('#resumo');
  let ags = [];
  let conhecidos = null; // IDs já vistos, para avisar de agendamento novo
  const desenhar = () => {
    const visiveis = ags.filter((a) => vista.cancelados || a.status !== 'Cancelado');
    const validos = ags.filter((a) => a.status === 'Agendado' || a.status === 'Concluido');
    elResumo.innerHTML = `
      <div><strong>${validos.length}</strong> ${validos.length === 1 ? 'atendimento' : 'atendimentos'}</div>
      <div><strong>${reais(validos.reduce((s, a) => s + a.preco, 0))}</strong> previsto</div>
      <div><strong>${ags.filter((a) => a.status === 'Concluido').length}</strong> concluídos</div>`;

    if (vista.modo === 'dia') {
      elAgenda.innerHTML = visiveis.length
        ? `<div class="lista">${visiveis.map(itemAgenda).join('')}</div>`
        : '<p class="vazio">Nenhum agendamento neste dia.</p>';
    } else {
      elAgenda.innerHTML = `<div class="semana">${Array.from({ length: 7 }, (_, i) => {
        const d = somarDias(ini, i);
        const doDia = visiveis.filter((a) => diaISO(a.inicio) === d);
        return `
          <section class="dia-semana ${d === hoje ? 'hoje' : ''}">
            <h2><button class="link" data-abrir-dia="${d}">${esc(maiuscula(dataTexto(dataLocal(d, '12:00'), { weekday: 'long', day: '2-digit', month: '2-digit' })))}</button></h2>
            ${doDia.length ? `<div class="lista">${doDia.map(itemAgenda).join('')}</div>` : '<p class="vazio">—</p>'}
          </section>`;
      }).join('')}</div>`;
      elAgenda.querySelectorAll('[data-abrir-dia]').forEach((b) => b.addEventListener('click', () => {
        vista.modo = 'dia';
        vista.dia = b.dataset.abrirDia;
        telaAgenda.recarregar();
      }));
    }
    ligarAcoes(elAgenda, ags);
  };

  app.querySelector('#ver-cancelados').addEventListener('change', (ev) => { vista.cancelados = ev.target.checked; desenhar(); });

  // Tempo real: a lista atualiza sozinha quando um cliente marca ou cancela
  const parar = dados.observarAgenda(dataLocal(ini, '00:00'), dataLocal(fim, '00:00'), (lista) => {
    if (conhecidos) {
      for (const a of lista) {
        if (!conhecidos.has(a.id) && a.status === 'Agendado') {
          toast(`Novo agendamento: ${a.clienteNome} · ${a.servicoNome} · ${dataTexto(a.inicio, { day: '2-digit', month: '2-digit' })} ${horaTexto(a.inicio)}`);
        }
      }
    }
    conhecidos = new Set(lista.map((a) => a.id));
    ags = lista;
    desenhar();
  });
  aoSairDaTela(parar);
}
telaAgenda.recarregar = () => ir('#/painel');

// Enquanto faltar serviço ou horário de trabalho, o cliente não consegue marcar: avisa no topo
async function primeirosPassos() {
  const [servicos, barbeiro] = await Promise.all([
    dados.listarServicos().catch(() => null),
    dados.getBarbeiro().catch(() => null),
  ]);
  if (!servicos || !barbeiro) return;
  const faltaServico = !servicos.length;
  const faltaHorario = !Object.keys(barbeiro.horarios ?? {}).length;
  if (!faltaServico && !faltaHorario) return;
  const abas = app.querySelector('.abas');
  if (!abas) return; // já saiu da tela
  abas.insertAdjacentHTML('afterend', `
    <div class="aviso-amarelo">
      <strong>Antes de abrir para os clientes:</strong>
      <ul>
        ${faltaServico ? '<li>Cadastre os serviços (nome, preço e duração). <a href="#/painel/servicos">Cadastrar serviços</a></li>' : ''}
        ${faltaHorario ? '<li>Confira e salve o horário de trabalho. <a href="#/painel/horarios">Abrir horários</a></li>' : ''}
      </ul>
      Enquanto isso, os clientes não conseguem marcar pelo site.
    </div>`);
}

const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function itemAgenda(a) {
  const passou = a.inicio <= new Date();
  const zap = linkWhats(
    `Olá, ${a.clienteNome.split(' ')[0]}! Aqui é da ${BARBEARIA.nome}. Sobre o seu horário de ${a.servicoNome} em ${dataTexto(a.inicio, { day: '2-digit', month: '2-digit' })} às ${horaTexto(a.inicio)}: `,
    numeroWhats(a.clienteTelefone),
  );
  let acoes = '';
  if (a.status === 'Agendado') {
    acoes = `
      <button class="btn-mini ok" data-status="Concluido" data-id="${esc(a.id)}">Concluído</button>
      <button class="btn-mini" data-status="Faltou" data-id="${esc(a.id)}" ${passou ? '' : 'disabled title="Disponível depois do horário"'}>Faltou</button>
      <a class="btn-mini" href="#/painel/remarcar/${esc(a.id)}">Remarcar</a>
      <button class="btn-mini perigo" data-cancelar="${esc(a.id)}">Cancelar</button>`;
  } else if (a.status !== 'Cancelado') {
    acoes = `<button class="btn-mini" data-status="Agendado" data-id="${esc(a.id)}">Desfazer</button>`;
  }
  const quemCancelou = a.status === 'Cancelado' ? ` pelo ${a.canceladoPor === 'dono' ? 'dono' : 'cliente'}` : '';
  return `
    <div class="item-agenda st-${esc(a.status)}">
      <div class="horario">${horaTexto(a.inicio)}<small>${horaTexto(a.fim)}</small></div>
      <div class="info">
        <div><strong>${esc(a.clienteNome)}</strong> <span class="etiqueta ${esc(a.status)}">${esc(statusTexto(a.status))}${quemCancelou}</span></div>
        <div class="det">${esc(a.servicoNome)} · ${duracaoTexto(a.duracaoMin)} · ${reais(a.preco)}</div>
        ${a.clienteTelefone ? `<div class="det"><a class="tel" href="tel:+${numeroWhats(a.clienteTelefone)}">📞 ${esc(telefoneTexto(a.clienteTelefone))}</a></div>` : ''}
      </div>
      <div class="acoes-item">
        ${acoes}
        ${a.clienteTelefone ? `<a class="btn-mini whats" href="${zap}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      </div>
    </div>`;
}

function ligarAcoes(el, ags) {
  const achar = (id) => ags.find((a) => a.id === id);
  el.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      await dados.marcarStatus(achar(b.dataset.id), b.dataset.status);
    } catch (e) {
      console.error(e);
      toast('Não foi possível atualizar. Tente de novo.');
      b.disabled = false;
    }
  }));
  el.querySelectorAll('[data-cancelar]').forEach((b) => b.addEventListener('click', async () => {
    const a = achar(b.dataset.cancelar);
    if (!confirm(`Cancelar o horário de ${a.clienteNome} (${a.servicoNome}, ${horaTexto(a.inicio)})? O horário volta a ficar livre.`)) return;
    b.disabled = true;
    try {
      await dados.cancelar(a, 'dono');
      toast('Agendamento cancelado. Avise o cliente pelo WhatsApp.');
    } catch (e) {
      console.error(e);
      toast('Não foi possível cancelar. Tente de novo.');
      b.disabled = false;
    }
  }));
}

// ---------- remarcar (dono) ----------

export async function telaRemarcar(_usuario, id) {
  app.innerHTML = `${abas('#/painel')}<p class="carregando">Carregando…</p>`;
  const ag = await dados.getAgendamento(id).catch(() => null);
  if (!ag || ag.status !== 'Agendado') {
    app.innerHTML = `${abas('#/painel')}<h1>Remarcar</h1><p class="vazio">Esse agendamento não pode ser remarcado.</p><div class="links"><a href="#/painel">Voltar à agenda</a></div>`;
    return;
  }
  app.innerHTML = `
    ${abas('#/painel')}
    <div class="estreito">
      <h1>Remarcar</h1>
      <p class="sub">${esc(ag.clienteNome)} · ${esc(ag.servicoNome)} · hoje marcado para ${esc(dataTexto(ag.inicio, { day: '2-digit', month: '2-digit' }))} às ${horaTexto(ag.inicio)}.</p>
      <p class="nota">Aqui não há limite de antecedência. Para usar um horário fora do expediente, abra antes um horário extra na aba Horários.</p>
      <div id="passo-data"></div>
      <div id="passo-resumo"></div>
      <div class="links"><a href="#/painel">Voltar à agenda</a></div>
    </div>`;
  const elResumo = app.querySelector('#passo-resumo');
  const seletor = seletorHorario(app.querySelector('#passo-data'), {
    duracaoMin: ag.duracaoMin, servicoNome: ag.servicoNome, dono: true, ignorar: ag, dia: diaISO(ag.inicio), onEscolher: escolher,
  });

  function escolher(h) {
    if (!h) { elResumo.innerHTML = ''; return; }
    elResumo.innerHTML = `
      <div class="resumo">
        <div><span>De</span><span>${esc(dataTexto(ag.inicio, { day: '2-digit', month: '2-digit' }))} às ${horaTexto(ag.inicio)}</span></div>
        <div><span>Para</span><span>${esc(dataTexto(h))} às ${horaTexto(h)}</span></div>
      </div>
      <form><p class="erro" hidden></p><button class="btn">Confirmar novo horário</button></form>`;
    enviar(elResumo.querySelector('form'), async () => {
      try {
        await dados.remarcar(ag, h, 'dono');
      } catch (e) {
        seletor.recarregar();
        throw erroTela('Esse horário acabou de ser ocupado. Escolha outro.');
      }
      const texto = `Olá, ${ag.clienteNome.split(' ')[0]}! Aqui é da ${BARBEARIA.nome}. Seu horário de ${ag.servicoNome} foi remarcado para ${dataTexto(h)} às ${horaTexto(h)}. Qualquer coisa, é só chamar!`;
      app.querySelector('.estreito').innerHTML = `
        <h1>Remarcado!</h1>
        <p class="sucesso">${esc(ag.clienteNome)} agora está marcado para ${esc(dataTexto(h))} às ${horaTexto(h)}. O horário antigo foi liberado.</p>
        ${ag.clienteTelefone ? `<a class="btn whats" href="${linkWhats(texto, numeroWhats(ag.clienteTelefone))}" target="_blank" rel="noopener">Avisar o cliente no WhatsApp</a>` : ''}
        <div class="links"><a href="#/painel">Voltar à agenda</a></div>`;
      vista.modo = 'dia';
      vista.dia = diaISO(h);
    });
  }
}

// ---------- serviços ----------

export async function telaServicos() {
  app.innerHTML = `
    ${abas('#/painel/servicos')}
    <div class="estreito">
      ${pegarAviso()}
      <h1>Serviços</h1>
      <p class="sub">O que aparece para o cliente escolher. Mudar preço ou duração vale só para os próximos agendamentos.</p>
      <button class="btn" id="novo">Novo serviço</button>
      <div id="form-servico"></div>
      <h2>Cadastrados</h2>
      <div class="lista" id="lista"><p class="carregando">Carregando…</p></div>
    </div>`;

  const elForm = app.querySelector('#form-servico');
  const elLista = app.querySelector('#lista');
  let servicos = [];
  try {
    servicos = await dados.listarServicos({ todos: true });
  } catch (e) {
    console.error(e);
    elLista.innerHTML = '<p class="erro">Não foi possível carregar os serviços.</p>';
    return;
  }
  elLista.innerHTML = servicos.length ? servicos.map((s) => `
    <div class="ag ${s.ativo ? '' : 'passado'}">
      <div class="linha">
        <div><strong>${esc(s.nome)}</strong><div class="det">${duracaoTexto(s.duracaoMin)} · ${reais(s.preco)}</div></div>
        <span class="etiqueta ${s.ativo ? 'Concluido' : ''}">${s.ativo ? 'No site' : 'Desativado'}</span>
      </div>
      <div class="acoes">
        <button class="btn secundario" data-editar="${esc(s.id)}">Editar</button>
        <button class="btn ${s.ativo ? 'perigo' : 'secundario'}" data-ativo="${esc(s.id)}">${s.ativo ? 'Desativar' : 'Ativar'}</button>
      </div>
    </div>`).join('') : '<p class="vazio">Nenhum serviço ainda. Cadastre o primeiro.</p>';

  app.querySelector('#novo').addEventListener('click', () => formulario(null));
  elLista.querySelectorAll('[data-editar]').forEach((b) => b.addEventListener('click', () => formulario(servicos.find((s) => s.id === b.dataset.editar))));
  elLista.querySelectorAll('[data-ativo]').forEach((b) => b.addEventListener('click', async () => {
    const s = servicos.find((x) => x.id === b.dataset.ativo);
    b.disabled = true;
    try {
      await dados.salvarServico({ ...s, ativo: !s.ativo });
      avisar(`${s.nome} ${s.ativo ? 'saiu do site' : 'voltou para o site'}.`);
    } catch (e) {
      console.error(e);
      avisar('Não foi possível salvar. Tente de novo.');
    }
    ir('#/painel/servicos');
  }));

  function formulario(s) {
    elForm.innerHTML = `
      <form class="cartao-form">
        <h2>${s ? 'Editar serviço' : 'Novo serviço'}</h2>
        <label>Nome <input name="nome" required maxlength="40" value="${esc(s?.nome ?? '')}" placeholder="Ex.: Barba + Cabelo"></label>
        <label>Preço (R$) <input name="preco" required inputmode="decimal" value="${s ? String(s.preco).replace('.', ',') : ''}" placeholder="40,00"></label>
        <label>Duração
          <select name="duracao">${[30, 60, 90].map((m) => `<option value="${m}" ${s?.duracaoMin === m ? 'selected' : ''}>${duracaoTexto(m)}</option>`).join('')}</select>
        </label>
        <p class="erro" hidden></p>
        <div class="acoes">
          <button type="button" class="btn secundario" data-fechar>Cancelar</button>
          <button class="btn">Salvar</button>
        </div>
      </form>`;
    elForm.querySelector('[data-fechar]').addEventListener('click', () => { elForm.innerHTML = ''; });
    elForm.querySelector('input').focus();
    enviar(elForm.querySelector('form'), async (f) => {
      const texto = f.preco.value.replace(/R\$|\s/g, '');
      if (!/^\d+([.,]\d{1,2})?$/.test(texto)) throw erroTela('Preço inválido. Use só números, como 40 ou 45,50.');
      const preco = Number(texto.replace(',', '.'));
      // Grava o preço como número (40, não "R$ 40"), senão as regras recusam
      await dados.salvarServico({
        id: s?.id, nome: f.nome.value.trim(), preco, duracaoMin: Number(f.duracao.value), ativo: s?.ativo ?? true,
      });
      avisar(s ? 'Serviço atualizado.' : 'Serviço cadastrado e já aparece no site.');
      ir('#/painel/servicos');
    });
  }
}

// ---------- horários: expediente, extras e folgas ----------

const DIAS = [['seg', 'Segunda'], ['ter', 'Terça'], ['qua', 'Quarta'], ['qui', 'Quinta'], ['sex', 'Sexta'], ['sab', 'Sábado'], ['dom', 'Domingo']];

const ehMeiaHora = (hhmm) => /^\d{2}:(00|30)$/.test(hhmm);

const EXPEDIENTE = [{ inicio: '09:00', fim: '12:00' }, { inicio: '14:00', fim: '18:00' }];
const HORARIO_PADRAO = { seg: EXPEDIENTE, ter: EXPEDIENTE, qua: EXPEDIENTE, qui: EXPEDIENTE, sex: EXPEDIENTE, sab: EXPEDIENTE };

export async function telaHorarios() {
  app.innerHTML = `
    ${abas('#/painel/horarios')}
    <div class="estreito">
      ${pegarAviso()}
      <h1>Horários</h1>
      <h2>Horário de trabalho</h2>
      <p class="nota">Os horários vão de 30 em 30 minutos. Deixe o 2º período vazio se não tiver intervalo.</p>
      <form id="form-semana" class="cartao-form"><p class="carregando">Carregando…</p></form>

      <h2>Abrir horário extra</h2>
      <p class="nota">Para atender fora do expediente num dia específico (ex.: antes das 9h).</p>
      <form id="form-extra" class="cartao-form">
        <div class="campos-linha">
          <label>Dia <input name="dia" type="date" required></label>
          <label>Das <input name="de" type="time" step="1800" required></label>
          <label>Até <input name="ate" type="time" step="1800" required></label>
        </div>
        <label>Observação (opcional) <input name="motivo" maxlength="60"></label>
        <p class="erro" hidden></p>
        <button class="btn">Abrir horário</button>
      </form>
      <div class="lista" id="lista-extras"></div>

      <h2>Fechar dia ou período (folga)</h2>
      <p class="nota">Os agendamentos já marcados nesse período continuam. Se precisar, cancele pela agenda e avise o cliente.</p>
      <form id="form-folga" class="cartao-form">
        <div class="campos-linha">
          <label>De <input name="de" type="date" required></label>
          <label>Até <input name="ate" type="date"></label>
        </div>
        <label class="check"><input type="checkbox" name="inteiro" checked> Dia inteiro</label>
        <div class="campos-linha" data-horas hidden>
          <label>Das <input name="hDe" type="time" step="1800"></label>
          <label>Até <input name="hAte" type="time" step="1800"></label>
        </div>
        <label>Motivo (opcional, os clientes não veem) <input name="motivo" maxlength="60"></label>
        <p class="erro" hidden></p>
        <button class="btn">Fechar período</button>
      </form>
      <div class="lista" id="lista-folgas"></div>
    </div>`;

  semana();
  extras();
  folgas();
}

async function semana() {
  const form = app.querySelector('#form-semana');
  let barbeiro;
  try {
    barbeiro = await dados.getBarbeiro();
  } catch (e) {
    console.error(e);
    form.innerHTML = '<p class="erro">Não foi possível carregar o horário de trabalho.</p>';
    return;
  }
  // Primeira vez: já vem preenchido com o horário combinado, é só conferir e salvar
  const primeiraVez = !Object.keys(barbeiro.horarios ?? {}).length;
  const horarios = primeiraVez ? HORARIO_PADRAO : barbeiro.horarios;
  form.innerHTML = `
    ${primeiraVez ? '<p class="aviso-amarelo">O horário de trabalho ainda não foi salvo. Confira os dias abaixo e clique em <strong>Salvar</strong>: só assim os clientes conseguem marcar.</p>' : ''}
    <div class="tabela-semana">
      ${DIAS.map(([k, nome]) => {
        const p = horarios[k] ?? [];
        const campo = (i, lado) => `<input type="time" step="1800" name="${k}-${i}-${lado}" value="${p[i]?.[lado] ?? ''}" aria-label="${nome} ${i + 1}º período ${lado}">`;
        return `
          <div class="linha-dia" data-dia="${k}">
            <label class="check"><input type="checkbox" name="${k}-on" ${p.length ? 'checked' : ''}> ${nome}</label>
            <div class="periodos">
              <span>${campo(0, 'inicio')} – ${campo(0, 'fim')}</span>
              <span>${campo(1, 'inicio')} – ${campo(1, 'fim')}</span>
            </div>
          </div>`;
      }).join('')}
    </div>
    <p class="erro" hidden></p>
    <button class="btn">Salvar horário de trabalho</button>`;

  const atualizar = () => form.querySelectorAll('.linha-dia').forEach((l) => {
    const on = l.querySelector('[type=checkbox]').checked;
    l.classList.toggle('folga', !on);
    l.querySelectorAll('[type=time]').forEach((i) => { i.disabled = !on; });
  });
  form.addEventListener('change', atualizar);
  atualizar();

  enviar(form, async (f) => {
    const horarios = {};
    for (const [k, nome] of DIAS) {
      if (!f[`${k}-on`].checked) continue;
      const periodos = [];
      for (const i of [0, 1]) {
        const inicio = f[`${k}-${i}-inicio`].value;
        const fim = f[`${k}-${i}-fim`].value;
        if (!inicio && !fim) continue;
        if (!inicio || !fim) throw erroTela(`${nome}: preencha início e fim do ${i + 1}º período.`);
        if (!ehMeiaHora(inicio) || !ehMeiaHora(fim)) throw erroTela(`${nome}: use horários em hora cheia ou meia hora (ex.: 09:00, 09:30).`);
        if (fim <= inicio) throw erroTela(`${nome}: o fim precisa ser depois do início.`);
        periodos.push({ inicio, fim });
      }
      if (periodos.length === 2 && periodos[1].inicio < periodos[0].fim) throw erroTela(`${nome}: o 2º período precisa começar depois do 1º.`);
      if (!periodos.length) throw erroTela(`${nome}: preencha um período ou desmarque o dia.`);
      horarios[k] = periodos;
    }
    await dados.salvarHorarios(horarios);
    avisar('Horário de trabalho salvo.');
    ir('#/painel/horarios');
  });
}

async function extras() {
  const form = app.querySelector('#form-extra');
  form.dia.min = diaISO(new Date());
  enviar(form, async (f) => {
    if (!ehMeiaHora(f.de.value) || !ehMeiaHora(f.ate.value)) throw erroTela('Use horários em hora cheia ou meia hora (ex.: 07:30).');
    if (f.ate.value <= f.de.value) throw erroTela('O fim precisa ser depois do início.');
    await dados.criarExtra({ inicio: dataLocal(f.dia.value, f.de.value), fim: dataLocal(f.dia.value, f.ate.value), motivo: f.motivo.value.trim() });
    avisar('Horário extra aberto. Já aparece para os clientes.');
    ir('#/painel/horarios');
  });
  listaPeriodos(app.querySelector('#lista-extras'), dados.listarExtras, dados.removerExtra, 'Nenhum horário extra aberto.', 'Fechar este horário extra?');
}

async function folgas() {
  const form = app.querySelector('#form-folga');
  form.de.min = diaISO(new Date());
  form.inteiro.addEventListener('change', () => { form.querySelector('[data-horas]').hidden = form.inteiro.checked; });
  enviar(form, async (f) => {
    const ateDia = f.ate.value || f.de.value;
    if (ateDia < f.de.value) throw erroTela('A data final precisa ser igual ou depois da inicial.');
    let inicio;
    let fim;
    if (f.inteiro.checked) {
      inicio = dataLocal(f.de.value, '00:00');
      fim = dataLocal(somarDias(ateDia, 1), '00:00');
    } else {
      if (!f.hDe.value || !f.hAte.value) throw erroTela('Preencha o horário, ou marque "Dia inteiro".');
      inicio = dataLocal(f.de.value, f.hDe.value);
      fim = dataLocal(ateDia, f.hAte.value);
      if (fim <= inicio) throw erroTela('O fim precisa ser depois do início.');
    }
    await dados.criarBloqueio({ inicio, fim, motivo: f.motivo.value.trim() });
    avisar('Período fechado. Esses horários não aparecem mais para os clientes.');
    ir('#/painel/horarios');
  });
  listaPeriodos(app.querySelector('#lista-folgas'), dados.listarBloqueios, dados.removerBloqueio, 'Nenhuma folga marcada.', 'Reabrir este período?');
}

async function listaPeriodos(el, listar, remover, vazio, pergunta) {
  el.innerHTML = '<p class="carregando">Carregando…</p>';
  let itens;
  try {
    itens = await listar();
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível carregar.</p>';
    return;
  }
  el.innerHTML = itens.length ? itens.map((p) => `
    <div class="ag linha">
      <div>
        <strong>${esc(textoPeriodo(p))}</strong>
        ${p.motivo ? `<div class="det">${esc(p.motivo)}</div>` : ''}
      </div>
      <button class="btn-mini perigo" data-remover="${esc(p.id)}">Remover</button>
    </div>`).join('') : `<p class="vazio">${vazio}</p>`;
  el.querySelectorAll('[data-remover]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm(pergunta)) return;
    b.disabled = true;
    try {
      await remover(b.dataset.remover);
      avisar('Removido.');
    } catch (e) {
      console.error(e);
      avisar('Não foi possível remover. Tente de novo.');
    }
    ir('#/painel/horarios');
  }));
}

// "sáb, 07/11, 07:00 às 09:00" ou "07/11 a 10/11 (dias inteiros)"
function textoPeriodo(p) {
  const curto = (d) => dataTexto(d, { weekday: 'short', day: '2-digit', month: '2-digit' });
  const fimMenos = new Date(p.fim.getTime() - 1);
  const diasInteiros = horaTexto(p.inicio) === '00:00' && horaTexto(p.fim) === '00:00';
  if (diasInteiros) {
    return diaISO(p.inicio) === diaISO(fimMenos) ? `${curto(p.inicio)} (dia inteiro)` : `${curto(p.inicio)} a ${curto(fimMenos)} (dias inteiros)`;
  }
  return diaISO(p.inicio) === diaISO(p.fim)
    ? `${curto(p.inicio)}, ${horaTexto(p.inicio)} às ${horaTexto(p.fim)}`
    : `${curto(p.inicio)} ${horaTexto(p.inicio)} a ${curto(p.fim)} ${horaTexto(p.fim)}`;
}
