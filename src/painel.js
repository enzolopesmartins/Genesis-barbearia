// Painel do dono (seções 8.2 e 11 do guia): agenda em linha do tempo, detalhe do
// atendimento, bloquear horário, serviços, horário de trabalho e horários extras.
// Só quem está em "donos" chega aqui; a proteção de verdade são as regras do Firestore.
import { diaISO, somarDias, dataLocal, diaDaSemana, horaTexto, dataTexto } from './agenda.js';
import {
  app, esc, reais, duracaoTexto, statusTexto, numeroWhats, telefoneTexto, enviar, erroTela,
  avisar, pegarAviso, toast, ir, aoSairDaTela, icone,
} from './ui.js';
import { seletorHorario, marcarDiasBloqueados } from './seletor.js';
import {
  abas, cabecaVoltar, maiuscula, quandoTexto, zapLembrete, zapCancelado, zapMarcado,
} from './painel-comum.js';
import { nomeForma } from './painel-caixa.js';
import * as dados from './dados.js';

// ---------- agenda ----------

// Guardado entre telas, para voltar ao mesmo dia depois de marcar ou remarcar
export const vistaAgenda = { dia: diaISO(new Date()) };
const vista = vistaAgenda;
let recorrenciasRenovadas = false;
// Observações das fichas dos clientes (ex.: "alergia a X"): mostradas com um aviso na agenda
let observacoes = new Map();
let observacoesCarregadas = false;
export const esquecerObservacoes = () => { observacoesCarregadas = false; };

// Semana do dia escolhido (domingo a sábado), com setas para a semana anterior e a próxima
function fileiraDeDias() {
  const hoje = diaISO(new Date());
  const domingo = somarDias(vista.dia, -dataLocal(vista.dia, '12:00').getUTCDay());
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(domingo, i));
  return `
    <div class="fileira-dias semana" role="tablist" aria-label="Escolher o dia">
      ${dias.map((d) => {
        const data = dataLocal(d, '12:00');
        const sel = d === vista.dia;
        return `<button type="button" role="tab" aria-selected="${sel}" class="fd-dia ${sel ? 'selecionada' : ''} ${d === hoje ? 'hoje' : ''}" data-dia="${d}">
          <span class="fd-sem">${maiuscula(dataTexto(data, { weekday: 'short' }).replace('.', ''))}</span>
          <span class="fd-num">${dataTexto(data, { day: 'numeric' })}</span>
        </button>`;
      }).join('')}
    </div>`;
}

export function telaAgenda() {
  const ini = vista.dia;
  const fim = somarDias(vista.dia, 1);
  const hoje = diaISO(new Date());
  // Mês e ano do dia escolhido, no topo (ex.: "Novembro 2026")
  const mesAno = maiuscula(dataTexto(dataLocal(vista.dia, '12:00'), { month: 'long', year: 'numeric' }).replace(' de ', ' '));

  app.innerHTML = `
    ${abas('#/painel')}
    ${pegarAviso()}
    <div id="avisos-agenda"></div>
    <div class="agenda-cabeca">
      <div class="agenda-mes-linha">
        <button type="button" class="seta-semana" data-semana="-7" aria-label="Semana anterior">‹</button>
        <h1 class="agenda-mes">${esc(mesAno)}</h1>
        <button type="button" class="seta-semana" data-semana="7" aria-label="Próxima semana">›</button>
      </div>
      ${fileiraDeDias()}
    </div>
    ${vista.dia !== hoje ? `<button type="button" class="btn-hoje" data-hoje>${icone('seta')} Hoje</button>` : ''}
    <div class="agenda-dia">
      <div id="bloqueios-dia"></div>
      <div id="agenda"><p class="carregando">Carregando…</p></div>
    </div>`;
  primeirosPassos();
  // Atendimento que passou do horário sem baixa: pergunta ao abrir e confere a cada minuto
  perguntarBaixa();
  const relogioBaixa = setInterval(perguntarBaixa, 60000);
  aoSairDaTela(() => clearInterval(relogioBaixa));
  if (!recorrenciasRenovadas) {
    recorrenciasRenovadas = true;
    renovarClientesFixos();
  }

  const fileira = app.querySelector('.fileira-dias');
  marcarDiasBloqueados(fileira);
  const irPara = (dia) => { vista.dia = dia; telaAgenda.recarregar(); };
  fileira.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => irPara(b.dataset.dia)));
  app.querySelectorAll('[data-semana]').forEach((b) => b.addEventListener('click', () => irPara(somarDias(vista.dia, Number(b.dataset.semana)))));
  app.querySelector('[data-hoje]')?.addEventListener('click', () => irPara(hoje));

  const elAgenda = app.querySelector('#agenda');
  const elBloqueios = app.querySelector('#bloqueios-dia');
  let ags = null;
  let dadosDia = null; // expediente, extras e bloqueios do dia
  let conhecidos = null; // IDs já vistos, para avisar de agendamento novo
  let primeiraVez = true; // só rola até o "agora" ao abrir, não a cada atualização

  // Horários bloqueados do dia, no topo, cada um com "Desbloquear"
  const desenharBloqueios = () => {
    const bls = dadosDia?.bloqueios ?? [];
    elBloqueios.innerHTML = bls.map((b) => `
      <div class="cartao-bloqueio">
        <span>${icone('cadeado')}</span>
        <span class="cb-info"><strong>Bloqueado · ${esc(textoBloqueioNoDia(b, vista.dia))}</strong>${b.motivo ? `<span class="det">${esc(b.motivo)}</span>` : ''}</span>
        <button type="button" class="btn-mini" data-desbloquear="${esc(b.id)}">Desbloquear</button>
      </div>`).join('');
    elBloqueios.querySelectorAll('[data-desbloquear]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!confirm('Desbloquear? Esses horários voltam a aparecer para os clientes.')) return;
      btn.disabled = true;
      try {
        await dados.removerBloqueio(btn.dataset.desbloquear);
        avisar('Desbloqueado. Os horários voltaram a aparecer para os clientes.');
      } catch (e) {
        console.error(e);
        avisar('Não foi possível desbloquear. Tente de novo.');
      }
      telaAgenda.recarregar();
    }));
  };

  const desenhar = () => {
    if (!ags || !dadosDia) return;
    // Cancelados não aparecem na grade
    const ativos = ags.filter((a) => a.status !== 'Cancelado');

    // Linha do tempo do dia (como no app antigo): o barbeiro rola pelas horas
    elAgenda.innerHTML = linhaDoTempo(vista.dia, ativos, dadosDia);
    ligarLinhaDoTempo(elAgenda, vista.dia, primeiraVez);
    primeiraVez = false;
  };

  if (!observacoesCarregadas) {
    observacoesCarregadas = true;
    dados.listarClientes()
      .then((cs) => { observacoes = new Map(cs.filter((c) => c.observacao).map((c) => [c.id, c.observacao])); desenhar(); })
      .catch(() => { observacoesCarregadas = false; });
  }

  dados.dadosDoDia(vista.dia)
    .then((d) => { dadosDia = d; desenharBloqueios(); desenhar(); })
    .catch((e) => { console.error(e); dadosDia = { barbeiro: { horarios: {} }, extras: [], bloqueios: [] }; desenhar(); });

  // Tempo real: a agenda atualiza sozinha quando um cliente marca ou cancela
  const parar = dados.observarAgenda(dataLocal(ini, '00:00'), dataLocal(fim, '00:00'), (lista) => {
    if (conhecidos) {
      for (const a of lista) {
        if (!conhecidos.has(a.id) && a.status === 'Agendado' && a.criadoPor !== 'dono') {
          toast(`Novo agendamento: ${a.clienteNome} · ${a.servicoNome} · ${horaTexto(a.inicio)}`);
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

// Para o dono não esquecer de dar baixa: quando um atendimento passa do horário e ainda
// está "Agendado", aparece a pergunta "Foi concluído?". Sim abre o Receber; Não abre o Cancelar.
// "Perguntar depois" só some até o site ser aberto de novo.
const baixaAdiada = new Set();
let buscandoBaixa = false;
async function perguntarBaixa() {
  if (buscandoBaixa || document.querySelector('.pergunta-baixa, .menu-horario, .tela-escolha')) return;
  let pendentes;
  buscandoBaixa = true;
  try {
    pendentes = (await dados.pendentesDeBaixa()).filter((a) => !baixaAdiada.has(a.id));
  } catch (e) {
    console.error(e);
    return;
  } finally {
    buscandoBaixa = false;
  }
  const ag = pendentes[0];
  if (!ag || location.hash !== '#/painel' || document.querySelector('.pergunta-baixa, .menu-horario')) return;

  const quando = maiuscula(dataTexto(ag.inicio, { weekday: 'long', day: '2-digit', month: '2-digit' }).replace('-feira', ''));
  const caixa = document.createElement('dialog');
  caixa.className = 'menu-horario pergunta-baixa';
  caixa.innerHTML = `
    <p class="mh-titulo">Esse atendimento já passou</p>
    <div class="pb-dados">
      <strong>${esc(ag.clienteNome)}</strong>
      <span>${esc(ag.servicoNome)} · ${reais(ag.preco)}</span>
      <span>${esc(quando)} · ${horaTexto(ag.inicio)} às ${horaTexto(ag.fim)}</span>
    </div>
    <p class="pb-pergunta">O atendimento foi concluído?</p>
    <a href="#/painel/receber/${esc(ag.id)}">${icone('check')} Sim, dar baixa</a>
    <a href="#/painel/atendimento/${esc(ag.id)}/cancelar" class="pb-nao">${icone('alerta')} Não, cancelar</a>
    <button type="button" class="link" data-depois>Perguntar depois${pendentes.length > 1 ? ` · mais ${pendentes.length - 1} sem baixa` : ''}</button>`;
  document.body.append(caixa);
  let proximo = false;
  const fechar = () => { if (caixa.open) caixa.close(); };
  caixa.addEventListener('close', () => {
    caixa.remove();
    if (proximo) perguntarBaixa(); // mostra o próximo sem baixa, se tiver
  });
  caixa.addEventListener('cancel', () => baixaAdiada.add(ag.id)); // botão voltar do celular
  caixa.querySelectorAll('a').forEach((a) => a.addEventListener('click', fechar));
  caixa.querySelector('[data-depois]').addEventListener('click', () => {
    baixaAdiada.add(ag.id);
    proximo = true;
    fechar();
  });
  addEventListener('hashchange', fechar, { once: true });
  caixa.showModal();
}

// Mantém reservadas as próximas semanas dos clientes fixos (uma vez por visita)
async function renovarClientesFixos() {
  let conflitos = [];
  try {
    conflitos = await dados.renovarRecorrencias();
  } catch (e) {
    console.warn('clientes fixos:', e);
    return;
  }
  const el = app.querySelector('#avisos-agenda');
  if (!conflitos.length || !el) return;
  el.innerHTML = `
    <div class="aviso-amarelo"><strong>${icone('repetir')} Clientes fixos que não couberam na agenda:</strong>
      <ul>${conflitos.map((c) => `<li>${esc(c.clienteNome)} · ${esc(maiuscula(dataTexto(c.data, { weekday: 'short', day: '2-digit', month: '2-digit' })))} ${horaTexto(c.data)}: ${c.motivo === 'folga' ? 'dia de folga' : 'horário já ocupado'}</li>`).join('')}</ul>
      Marque essas datas em outro horário, se precisar.
    </div>`;
}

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
  const el = app.querySelector('#avisos-agenda');
  if (!el) return; // já saiu da tela
  el.insertAdjacentHTML('afterbegin', `
    <div class="aviso-amarelo">
      <strong>Antes de abrir para os clientes:</strong>
      <ul>
        ${faltaServico ? '<li>Cadastre os serviços (nome, preço e duração). <a href="#/painel/servicos">Cadastrar serviços</a></li>' : ''}
        ${faltaHorario ? '<li>Confira e salve o horário de trabalho. <a href="#/painel/horarios">Abrir horários</a></li>' : ''}
      </ul>
      Enquanto isso, os clientes não conseguem marcar pelo site.
    </div>`);
}

// ---------- linha do tempo do dia ----------

const PX_MIN = 2; // altura de 1 minuto na tela (30 min = 60 px, cabem as duas linhas do atendimento)
const minutosDoDia = (dia, data) => Math.round((data.getTime() - dataLocal(dia, '00:00').getTime()) / 60000);
const hhmmParaMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const minParaHhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// Faixas abertas do dia (expediente + horários extras), em minutos desde a meia-noite
function faixasAbertas(dia, { barbeiro, extras = [] }) {
  const faixas = (barbeiro?.horarios?.[diaDaSemana(dia)] ?? []).map((p) => [hhmmParaMin(p.inicio), hhmmParaMin(p.fim)]);
  for (const e of extras) faixas.push([Math.max(0, minutosDoDia(dia, e.inicio)), Math.min(1440, minutosDoDia(dia, e.fim))]);
  return faixas.sort((a, b) => a[0] - b[0]);
}

function linhaDoTempo(dia, ags, dadosDia) {
  const abertas = faixasAbertas(dia, dadosDia);
  const folgas = (dadosDia.bloqueios ?? []).map((b) => ({
    id: b.id, de: Math.max(0, minutosDoDia(dia, b.inicio)), ate: Math.min(1440, minutosDoDia(dia, b.fim)), motivo: b.motivo,
  })).filter((f) => f.ate > f.de);

  // Mostra sempre das 06:00 às 22:00 (se tiver atendimento fora disso, estica até ele)
  const pontos = [...abertas.flat(), ...ags.flatMap((a) => [minutosDoDia(dia, a.inicio), minutosDoDia(dia, a.fim)])];
  const de = Math.max(0, Math.floor(Math.min(6 * 60, ...pontos) / 60) * 60);
  const ate = Math.min(1440, Math.ceil(Math.max(22 * 60, ...pontos) / 60) * 60);
  const y = (m) => (m - de) * PX_MIN;
  // Bloqueio do dia inteiro (00h às 24h): desenha só a parte que aparece na grade
  for (const f of folgas) {
    f.de = Math.max(f.de, de);
    f.ate = Math.min(f.ate, ate);
  }

  // Partes fechadas = tudo que não está aberto. A pausa entre dois turnos (ex.: 12h às 14h) é o almoço.
  const fechadas = [];
  let cursor = de;
  let jaAbriu = false;
  for (const [a, b] of abertas) {
    if (a > cursor) {
      const almoco = jaAbriu && cursor >= 10 * 60 && cursor < 16 * 60;
      fechadas.push([cursor, Math.min(a, ate), jaAbriu ? (almoco ? 'Almoço' : 'Intervalo') : 'Fechado']);
    }
    cursor = Math.max(cursor, b);
    jaAbriu = true;
  }
  if (cursor < ate) fechadas.push([cursor, ate, 'Fechado']);

  const agoraMin = minutosDoDia(dia, new Date());
  const ehHoje = dia === diaISO(new Date());
  const horas = [];
  for (let m = de; m <= ate; m += 60) horas.push(m);
  const meias = horas.slice(0, -1).map((m) => m + 30);

  return `
    <div class="linha-tempo" style="height:${(ate - de) * PX_MIN}px" data-de="${de}">
      ${horas.map((m) => `<div class="lt-hora" style="top:${y(m)}px"><span>${minParaHhmm(m)}</span></div>`).join('')}
      ${meias.map((m) => `<div class="lt-hora meia" style="top:${y(m)}px"></div>`).join('')}
      ${fechadas.filter(([a, b]) => b > a).map(([a, b, nome]) => `<div class="lt-fechado ${nome === 'Almoço' ? 'almoco' : ''}" style="top:${y(a)}px;height:${(b - a) * PX_MIN}px"><span>${nome}${nome === 'Fechado' ? '' : ` · ${minParaHhmm(a)} - ${minParaHhmm(b)}`}</span></div>`).join('')}
      ${folgas.filter((f) => f.ate > f.de).map((f) => `<div class="lt-fechado folga" data-de="${f.de}" data-ate="${f.ate}" data-id="${esc(f.id)}" data-motivo="${esc(f.motivo ?? '')}" style="top:${y(f.de)}px;height:${(f.ate - f.de) * PX_MIN}px"><span>Bloqueado${f.motivo ? ` · ${esc(f.motivo)}` : ''}</span></div>`).join('')}
      ${ags.map((a) => {
        const m1 = minutosDoDia(dia, a.inicio);
        const m2 = minutosDoDia(dia, a.fim);
        return `
          <a class="lt-bloco st-${esc(a.status)}" href="#/painel/atendimento/${esc(a.id)}" style="top:${y(m1)}px;height:${Math.max(28, (m2 - m1) * PX_MIN - 2)}px">
            <span class="lt-linha1">${horaTexto(a.inicio)} - ${horaTexto(a.fim)}
              ${a.confirmado ? `<span class="lt-ok" title="Confirmado">${icone('check')}</span>` : ''}
              ${a.recorrenciaId ? `<span title="Cliente fixo">${icone('repetir')}</span>` : ''}
              ${observacoes.has(a.clienteUid) ? `<span class="lt-obs" title="${esc(observacoes.get(a.clienteUid))}">${icone('alerta')}</span>` : ''}
              ${a.status !== 'Agendado' ? `<span class="etiqueta ${esc(a.status)}">${esc(statusTexto(a.status))}</span>` : ''}
            </span>
            <span class="lt-linha2">${esc(a.servicoNome)} - <strong>${esc(a.clienteNome)}</strong></span>
          </a>`;
      }).join('')}
      ${ehHoje && agoraMin >= de && agoraMin <= ate ? `<div class="lt-agora" style="top:${y(agoraMin)}px"><span>${horaTexto(new Date())}</span></div>` : ''}
    </div>`;
}

function ligarLinhaDoTempo(el, dia, rolar) {
  const linha = el.querySelector('.linha-tempo');
  if (!linha) return;
  // Toque num espaço vazio: pergunta se é para agendar ou bloquear aquele horário.
  // Num horário bloqueado, só avisa (e oferece desbloquear).
  linha.addEventListener('click', (ev) => {
    if (ev.target.closest('.lt-bloco')) return;
    const r = linha.getBoundingClientRect();
    const minuto = Number(linha.dataset.de) + (ev.clientY - r.top) / PX_MIN;
    const hora = minParaHhmm(Math.floor(minuto / 30) * 30);
    const folga = [...linha.querySelectorAll('.folga')].find((f) => minuto >= Number(f.dataset.de) && minuto < Number(f.dataset.ate));
    if (folga) avisoBloqueado(dia, hora, folga.dataset);
    else menuDoHorario(dia, hora);
  });
  // Hoje: se a linha do "agora" estiver fora da tela, rola até ela
  const agora = linha.querySelector('.lt-agora');
  if (rolar && agora && agora.getBoundingClientRect().top > innerHeight - 120) {
    requestAnimationFrame(() => agora.scrollIntoView({ block: 'center' }));
  }
}

// Janelinha no meio da tela, com a data e a hora em cima (como no app antigo)
function abrirMenu(dia, hora, corpo) {
  document.querySelector('.menu-horario')?.remove();
  const quando = `${dataTexto(dataLocal(dia, '12:00'), { day: '2-digit', month: '2-digit', year: 'numeric' })} ${hora}`.trim();
  const menu = document.createElement('dialog');
  menu.className = 'menu-horario';
  menu.innerHTML = `
    <p class="mh-titulo">${esc(quando)}</p>
    ${corpo}
    <button type="button" class="link" data-fechar>Fechar</button>`;
  document.body.append(menu);
  const fechar = () => { if (menu.open) menu.close(); };
  menu.addEventListener('close', () => menu.remove());
  menu.querySelector('[data-fechar]').addEventListener('click', fechar);
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', fechar));
  // Tocar fora do menu também fecha
  menu.addEventListener('click', (ev) => { if (ev.target === menu) fechar(); });
  addEventListener('hashchange', fechar, { once: true }); // botão "voltar" do celular
  menu.showModal();
  return { menu, fechar };
}

// Toque num horário vazio: "Agendar horário" ou "Bloquear horário"
function menuDoHorario(dia, hora) {
  abrirMenu(dia, hora, `
    <a href="#/painel/marcar/dia=${dia}&hora=${hora}">${icone('mais')} Agendar horário</a>
    <a href="#/painel/bloquear/dia=${dia}&hora=${hora}">${icone('cadeado')} Bloquear horário</a>`);
}

// Toque num horário bloqueado: não deixa agendar, só avisa (e oferece desbloquear)
function avisoBloqueado(dia, hora, { id, motivo }) {
  const { menu, fechar } = abrirMenu(dia, hora, `
    <p class="mh-aviso">${icone('cadeado')} Este horário está bloqueado${motivo ? ` (${esc(motivo)})` : ''}. Ninguém consegue agendar nele.</p>
    <button type="button" class="mh-acao" data-desbloquear>${icone('cadeado')} Desbloquear</button>`);
  menu.querySelector('[data-desbloquear]').addEventListener('click', async (ev) => {
    if (!confirm('Desbloquear? Esses horários voltam a aparecer para os clientes.')) return;
    ev.currentTarget.disabled = true;
    try {
      await dados.removerBloqueio(id);
      avisar('Desbloqueado. Os horários voltaram a aparecer para os clientes.');
    } catch (e) {
      console.error(e);
      avisar('Não foi possível desbloquear. Tente de novo.');
    }
    fechar();
    telaAgenda.recarregar();
  });
}

// ---------- detalhe do atendimento ----------

// param: ID do atendimento, ou "ID/cancelar" para já abrir o cancelar (vem da pergunta de baixa)
export async function telaAtendimento(_usuario, param) {
  const [id, acao] = String(param ?? '').split('/');
  app.innerHTML = `${abas('#/painel')}<div class="estreito"><p class="carregando">Carregando…</p></div>`;
  const caixa = app.querySelector('.estreito');
  const ag = await dados.getAgendamento(id).catch(() => null);
  if (!ag) {
    caixa.innerHTML = '<h1>Atendimento</h1><p class="vazio">Atendimento não encontrado.</p><div class="links"><a href="#/painel">Voltar à agenda</a></div>';
    return;
  }
  const [recorrencia, ficha, comanda] = await Promise.all([
    ag.recorrenciaId ? dados.getRecorrencia(ag.recorrenciaId).catch(() => null) : null,
    dados.getCliente(ag.clienteUid).catch(() => null),
    ag.comandaId ? dados.getComanda(ag.comandaId).catch(() => null) : null,
  ]);
  vista.dia = diaISO(ag.inicio);

  const agendado = ag.status === 'Agendado';
  const passou = ag.inicio <= new Date();
  const lembrete = zapLembrete(ag);

  caixa.innerHTML = `
    ${pegarAviso()}
    <p class="kicker">${esc(maiuscula(quandoTexto(ag.inicio)))} · ${horaTexto(ag.inicio)} às ${horaTexto(ag.fim)}</p>
    <h1>${esc(ag.clienteNome)}</h1>
    <p class="sub">${esc(ag.servicoNome)} · ${duracaoTexto(ag.duracaoMin)} · ${reais(ag.preco)}
      <span class="etiqueta ${esc(ag.status)}">${esc(statusTexto(ag.status))}</span></p>

    ${ficha?.observacao ? `<p class="obs-destaque">${icone('alerta')} ${esc(ficha.observacao)}</p>` : ''}
    ${comanda ? `<p class="sucesso">${icone('check')} Pago ${reais(comanda.total)} · ${comanda.pagamentos.map((p) => `${nomeForma(p.forma)} ${reais(p.valor)}`).join(' + ') || 'sem valor'}${comanda.itens.length > 1 ? ` · ${comanda.itens.map((i) => `${i.qtd > 1 ? `${i.qtd}× ` : ''}${esc(i.nome)}`).join(', ')}` : ''}</p>` : ''}
    ${ag.status === 'Cancelado' ? `<p class="aviso-amarelo">Cancelado pelo ${ag.canceladoPor === 'dono' ? 'dono' : 'cliente'}${ag.motivoCancelamento ? `: ${esc(ag.motivoCancelamento)}` : '.'}</p>` : ''}

    <div class="acoes-ficha">
      ${lembrete && agendado ? `<a class="btn whats" href="${lembrete}" target="_blank" rel="noopener">${icone('conversa')} Lembrete no WhatsApp</a>` : ''}
      ${ag.clienteTelefone ? `<a class="btn contorno" href="tel:+${numeroWhats(ag.clienteTelefone)}">${icone('telefone')} Ligar ${esc(telefoneTexto(ag.clienteTelefone))}</a>` : '<p class="nota">Cliente sem telefone cadastrado.</p>'}
      <a class="btn contorno" href="#/painel/cliente/${esc(ag.clienteUid)}">Ver ficha do cliente</a>
    </div>

    ${agendado ? `
      <label class="interruptor">
        <input type="checkbox" id="confirmado" ${ag.confirmado ? 'checked' : ''}>
        <span class="trilho" aria-hidden="true"></span>
        <span>Cliente confirmou que vem</span>
      </label>` : ''}

    ${agendado ? `
      <a class="btn grande" href="#/painel/receber/${esc(ag.id)}">${icone('check')} Atendido · Receber ${reais(ag.preco)}</a>
      <div class="acoes-secundarias">
        <button class="btn-mini" data-status="Faltou" ${passou ? '' : 'disabled title="Libera depois do horário marcado"'}>Faltou</button>
        <a class="btn-mini" href="#/painel/remarcar/${esc(ag.id)}">Remarcar</a>
        <button class="btn-mini perigo" id="abrir-cancelar">Cancelar</button>
      </div>
      <form class="cartao-form" id="form-cancelar" hidden>
        <strong>Cancelar horário</strong>
        <label>Motivo (opcional) <input name="motivo" maxlength="120" placeholder="Ex.: cliente pediu para desmarcar"></label>
        <p class="nota">O horário volta a ficar livre. Depois você pode avisar o cliente no WhatsApp.</p>
        <p class="erro" hidden></p>
        <div class="acoes">
          <button type="button" class="btn contorno" id="voltar-cancelar">Voltar</button>
          <button class="btn perigo">Cancelar horário</button>
        </div>
      </form>
      <button class="link pequeno" data-status="Concluido">Marcar como atendido sem receber agora</button>` : ''}
    ${ag.status === 'Concluido' && !comanda ? `<a class="btn grande" href="#/painel/receber/${esc(ag.id)}">${icone('check')} Receber ${reais(ag.preco)}</a>` : ''}
    ${(ag.status === 'Concluido' && !comanda) || ag.status === 'Faltou' ? '<button class="btn-mini" data-status="Agendado">Desfazer (voltar para agendado)</button>' : ''}

    <form class="obs-atendimento" id="form-obs">
      <label for="obs-ag">Observação deste horário</label>
      <div class="obs-linha">
        <textarea id="obs-ag" name="observacao" rows="1" maxlength="300" placeholder="Ex.: quer o degradê mais baixo">${esc(ag.observacao ?? '')}</textarea>
        <button class="btn-mini">Salvar</button>
      </div>
      <p class="erro" hidden></p>
    </form>

    ${recorrencia ? `
      <p class="destaque-linha">${icone('repetir')} ${recorrencia.ativo ? `Cliente fixo: repete ${recorrencia.intervaloSemanas === 1 ? 'toda semana' : 'a cada 15 dias'}.` : 'Não repete mais.'}
        ${recorrencia.ativo ? '<button class="link pequeno" id="parar-repetir">Parar de repetir</button>' : ''}</p>
      ${recorrencia.ativo ? `
        <div class="cartao-form" id="opcoes-parar" hidden>
          <p><strong>Parar de repetir.</strong> E os próximos horários que já estão reservados para ${esc(ag.clienteNome.split(' ')[0])}?</p>
          <div class="pilha">
            <button class="btn perigo" data-parar="cancelar">Cancelar os próximos também</button>
            <button class="btn contorno" data-parar="manter">Manter os que já estão marcados</button>
            <button class="btn contorno" data-parar="voltar">Voltar</button>
          </div>
        </div>` : ''}` : ''}
    ${!recorrencia && agendado ? `
      <div class="repetir-linha">
        <span>${icone('repetir')} Repetir:</span>
        <button class="chip" data-repetir="1">Toda semana</button>
        <button class="chip" data-repetir="2">A cada 15 dias</button>
      </div>` : ''}

    <div class="links"><a href="#/painel">Voltar à agenda</a></div>`;

  const recarregar = (texto) => { if (texto) avisar(texto); ir(`#/painel/atendimento/${ag.id}`); };

  caixa.querySelector('#confirmado')?.addEventListener('change', async (ev) => {
    try {
      await dados.atualizarAgendamento(ag.id, { confirmado: ev.target.checked });
      toast(ev.target.checked ? 'Marcado como confirmado.' : 'Confirmação desmarcada.');
    } catch (e) {
      console.error(e);
      ev.target.checked = !ev.target.checked;
      toast('Não foi possível salvar. Tente de novo.');
    }
  });

  enviar(caixa.querySelector('#form-obs'), async (f) => {
    await dados.atualizarAgendamento(ag.id, { observacao: f.observacao.value.trim() });
    toast('Observação salva.');
  });

  caixa.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      await dados.marcarStatus(ag, b.dataset.status);
      recarregar({ Concluido: 'Marcado como atendido.', Faltou: 'Marcado como falta.', Agendado: 'Voltou para agendado.' }[b.dataset.status]);
    } catch (e) {
      console.error(e);
      toast('Não foi possível salvar. Tente de novo.');
      b.disabled = false;
    }
  }));

  const formCancelar = caixa.querySelector('#form-cancelar');
  caixa.querySelector('#abrir-cancelar')?.addEventListener('click', (ev) => {
    ev.currentTarget.hidden = true;
    formCancelar.hidden = false;
    formCancelar.motivo.focus();
  });
  caixa.querySelector('#voltar-cancelar')?.addEventListener('click', () => {
    formCancelar.hidden = true;
    caixa.querySelector('#abrir-cancelar').hidden = false;
  });
  if (formCancelar) {
    enviar(formCancelar, async (f) => {
      const motivo = f.motivo.value.trim();
      await dados.cancelar(ag, 'dono', motivo);
      const zap = zapCancelado(ag, motivo);
      caixa.innerHTML = `
        <h1>Horário cancelado</h1>
        <p class="sucesso">${esc(ag.clienteNome)} · ${esc(ag.servicoNome)} · ${esc(quandoTexto(ag.inicio))} às ${horaTexto(ag.inicio)}. O horário ficou livre.</p>
        ${zap ? `<a class="btn whats grande" href="${zap}" target="_blank" rel="noopener">${icone('conversa')} Avisar o cliente no WhatsApp</a>` : ''}
        <div class="links"><a href="#/painel">Voltar à agenda</a></div>`;
    });
    if (acao === 'cancelar') {
      caixa.querySelector('#abrir-cancelar').click();
      formCancelar.scrollIntoView({ block: 'center' });
    }
  }

  const botaoParar = caixa.querySelector('#parar-repetir');
  const opcoesParar = caixa.querySelector('#opcoes-parar');
  botaoParar?.addEventListener('click', () => { botaoParar.hidden = true; opcoesParar.hidden = false; });
  opcoesParar?.querySelectorAll('[data-parar]').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.parar === 'voltar') { opcoesParar.hidden = true; botaoParar.hidden = false; return; }
    const cancelarFuturos = b.dataset.parar === 'cancelar';
    opcoesParar.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    try {
      const n = await dados.pararRecorrencia(recorrencia.id, cancelarFuturos);
      recarregar(cancelarFuturos ? `Não repete mais. ${n} ${n === 1 ? 'horário futuro cancelado' : 'horários futuros cancelados'}.` : 'Não repete mais. Os horários já marcados continuam.');
    } catch (e) {
      console.error(e);
      toast('Não foi possível salvar. Tente de novo.');
      opcoesParar.querySelectorAll('button').forEach((x) => { x.disabled = false; });
    }
  }));

  caixa.querySelectorAll('[data-repetir]').forEach((b) => b.addEventListener('click', async () => {
    const semanas = Number(b.dataset.repetir);
    caixa.querySelectorAll('[data-repetir]').forEach((x) => { x.disabled = true; });
    try {
      // A recorrência começa na próxima data; este atendimento passa a fazer parte dela
      const proximo = new Date(ag.inicio.getTime() + semanas * 7 * 86400000);
      const servico = { id: ag.servicoId, nome: ag.servicoNome, duracaoMin: ag.duracaoMin, preco: ag.preco };
      const cliente = { id: ag.clienteUid, nome: ag.clienteNome, telefone: ag.clienteTelefone };
      const r = await dados.criarRecorrencia({ cliente, servico, inicio: proximo, intervaloSemanas: semanas, observacao: ag.observacao ?? '' });
      await dados.atualizarAgendamento(ag.id, { recorrenciaId: r.id });
      const falhas = r.conflitos.length ? ` ${r.conflitos.length} ${r.conflitos.length === 1 ? 'data ficou de fora' : 'datas ficaram de fora'} (ocupada ou folga).` : '';
      recarregar(`Cliente fixo: ${r.criados.length} ${r.criados.length === 1 ? 'data reservada' : 'datas reservadas'}.${falhas}`);
    } catch (e) {
      console.error(e);
      toast('A próxima data já está ocupada. Marque o cliente fixo pelo botão "Marcar".');
      caixa.querySelectorAll('[data-repetir]').forEach((x) => { x.disabled = false; });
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
      <div class="links"><a href="#/painel/atendimento/${esc(ag.id)}">Voltar</a></div>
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
      const zap = zapMarcado({ ...ag, inicio: h });
      app.querySelector('.estreito').innerHTML = `
        <h1>Remarcado!</h1>
        <p class="sucesso">${esc(ag.clienteNome)} agora está marcado para ${esc(dataTexto(h))} às ${horaTexto(h)}. O horário antigo foi liberado.</p>
        ${zap ? `<a class="btn whats grande" href="${zap}" target="_blank" rel="noopener">${icone('conversa')} Avisar o cliente no WhatsApp</a>` : ''}
        <div class="links"><a href="#/painel">Voltar à agenda</a></div>`;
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
      ${cabecaVoltar('Serviços', '#/painel/cadastros')}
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
        <label>Nome <input name="nome" required maxlength="40" value="${esc(s?.nome ?? '')}" placeholder="Ex.: Corte degradê"></label>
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

// ---------- horários: expediente e extras ----------

const DIAS = [['seg', 'Segunda'], ['ter', 'Terça'], ['qua', 'Quarta'], ['qui', 'Quinta'], ['sex', 'Sexta'], ['sab', 'Sábado'], ['dom', 'Domingo']];

const ehMeiaHora = (hhmm) => /^\d{2}:(00|30)$/.test(hhmm);

const EXPEDIENTE = [{ inicio: '09:00', fim: '12:00' }, { inicio: '14:00', fim: '18:00' }];
const HORARIO_PADRAO = { seg: EXPEDIENTE, ter: EXPEDIENTE, qua: EXPEDIENTE, qui: EXPEDIENTE, sex: EXPEDIENTE, sab: EXPEDIENTE };

export async function telaHorarios() {
  app.innerHTML = `
    ${abas('#/painel/horarios')}
    <div class="estreito">
      ${pegarAviso()}
      ${cabecaVoltar('Horários', '#/painel/cadastros')}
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

      <p class="nota">Para bloquear um dia ou um horário (folga, consulta, férias), use o botão <strong>Bloquear</strong> na <a href="#/painel">Agenda</a>.</p>
    </div>`;

  semana();
  extras();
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
  listaPeriodos(app.querySelector('#lista-extras'), dados.listarExtras, dados.removerExtra, 'Nenhum horário extra aberto.', 'Fechar este horário extra?', '#/painel/horarios');
}

// ---------- bloquear horário (aberto pela agenda, já com o dia escolhido) ----------

export function telaBloquear(_usuario, param) {
  const hoje = diaISO(new Date());
  const pedido = new URLSearchParams(param ?? '');
  const dia = pedido.get('dia') >= hoje ? pedido.get('dia') : hoje;
  // Vindo do toque num horário da agenda: já abre em "Só um horário", com meia hora
  const hora = /^\d\d:\d\d$/.test(pedido.get('hora') ?? '') ? pedido.get('hora') : null;
  const ateHora = hora ? minParaHhmm(Math.min(hhmmParaMin(hora) + 30, 23 * 60 + 30)) : '';

  app.innerHTML = `
    ${abas('#/painel')}
    <div class="estreito">
      ${cabecaVoltar('Bloquear horários', '#/painel')}
      <p class="nota">Os clientes não conseguem marcar nos horários bloqueados.</p>
      <form id="form-bloqueio" class="cartao-form">
        <label>Dia <input name="de" type="date" required min="${hoje}" value="${dia}"></label>
        <div class="chips" role="radiogroup" aria-label="O que bloquear">
          <button type="button" class="chip ${hora ? '' : 'selecionada'}" data-tipo="inteiro" role="radio" aria-checked="${!hora}">Dia inteiro</button>
          <button type="button" class="chip ${hora ? 'selecionada' : ''}" data-tipo="periodo" role="radio" aria-checked="${Boolean(hora)}">Só um horário</button>
        </div>
        <div class="campos-linha" data-horas ${hora ? '' : 'hidden'}>
          <label>Das <input name="hDe" type="time" step="1800" value="${hora ?? ''}"></label>
          <label>Até <input name="hAte" type="time" step="1800" value="${ateHora}"></label>
        </div>
        <details class="mais-dias">
          <summary>Bloquear vários dias seguidos (férias)</summary>
          <label>Até o dia <input name="ate" type="date" min="${hoje}"></label>
        </details>
        <label>Motivo (opcional, os clientes não veem) <input name="motivo" maxlength="60" placeholder="Ex.: consulta médica"></label>
        <p class="nota">Quem já tinha marcado nesse horário continua marcado. Se precisar, cancele pela agenda e avise o cliente.</p>
        <p class="erro" hidden></p>
        <button class="btn">${icone('cadeado')} Bloquear</button>
      </form>
      <h2>Próximos bloqueios</h2>
      <div class="lista" id="lista-bloqueios"></div>
      <div class="links"><a href="#/painel">Voltar à agenda</a></div>
    </div>`;

  const form = app.querySelector('#form-bloqueio');
  let inteiro = !hora;
  form.querySelectorAll('[data-tipo]').forEach((b) => b.addEventListener('click', () => {
    inteiro = b.dataset.tipo === 'inteiro';
    form.querySelectorAll('[data-tipo]').forEach((x) => {
      x.classList.toggle('selecionada', x === b);
      x.setAttribute('aria-checked', String(x === b));
    });
    form.querySelector('[data-horas]').hidden = inteiro;
    if (!inteiro) form.hDe.focus();
  }));

  enviar(form, async (f) => {
    const ateDia = f.ate.value || f.de.value;
    if (ateDia < f.de.value) throw erroTela('O último dia precisa ser igual ou depois do primeiro.');
    let inicio;
    let fim;
    if (inteiro) {
      inicio = dataLocal(f.de.value, '00:00');
      fim = dataLocal(somarDias(ateDia, 1), '00:00');
    } else {
      if (!f.hDe.value || !f.hAte.value) throw erroTela('Preencha o horário (das… até…), ou escolha "Dia inteiro".');
      inicio = dataLocal(f.de.value, f.hDe.value);
      fim = dataLocal(ateDia, f.hAte.value);
      if (fim <= inicio) throw erroTela('O fim precisa ser depois do início.');
    }
    await dados.criarBloqueio({ inicio, fim, motivo: f.motivo.value.trim() });
    vista.dia = f.de.value;
    avisar('Bloqueado. Esses horários não aparecem mais para os clientes.');
    ir('#/painel');
  });
  listaPeriodos(app.querySelector('#lista-bloqueios'), dados.listarBloqueios, dados.removerBloqueio, 'Nenhum horário bloqueado.', 'Desbloquear? Esses horários voltam a aparecer para os clientes.', `#/painel/bloquear/dia=${dia}`, 'Desbloquear');
}

// Como o bloqueio aparece no dia escolhido da agenda: "dia inteiro" ou "14:00 às 16:00"
function textoBloqueioNoDia(b, dia) {
  const ini = dataLocal(dia, '00:00');
  const fimDia = dataLocal(somarDias(dia, 1), '00:00');
  const de = b.inicio > ini ? b.inicio : ini;
  const ate = b.fim < fimDia ? b.fim : fimDia;
  if (de.getTime() === ini.getTime() && ate.getTime() === fimDia.getTime()) return 'dia inteiro';
  return `${horaTexto(de)} às ${ate.getTime() === fimDia.getTime() ? '24:00' : horaTexto(ate)}`;
}

async function listaPeriodos(el, listar, remover, vazio, pergunta, voltar, rotulo = 'Remover') {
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
      <button class="btn-mini perigo" data-remover="${esc(p.id)}">${rotulo}</button>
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
    ir(voltar);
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
