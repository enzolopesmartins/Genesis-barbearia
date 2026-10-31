// Modo demonstração: mesmas funções que dados-firebase.js, mas guardando tudo
// no navegador (localStorage). Serve para ver e testar as telas antes do back-end.
// Conta de dono para testar o painel: dono@barbearia.test / dono123
import { BARBEIRO_ID, BLOCO_MIN, ANTECEDENCIA_MIN } from './config.js';
import { dataLocal, somarDias } from './agenda.js';

const BLOCO_MS = BLOCO_MIN * 60 * 1000;
const CHAVE = 'barbearia-demo-v2';

const EXPEDIENTE = [{ inicio: '09:00', fim: '12:00' }, { inicio: '14:00', fim: '18:00' }];

function estadoInicial() {
  return {
    contas: {
      'dono@barbearia.test': { uid: 'dono1', nome: 'Dono da Barbearia', telefone: '', email: 'dono@barbearia.test', senha: 'dono123' },
    },
    donos: ['dono1'],
    sessao: null,
    servicos: [
      { id: 's1', nome: 'Barba', duracaoMin: 30, preco: 40, ativo: true },
      { id: 's2', nome: 'Cabelo', duracaoMin: 30, preco: 40, ativo: true },
      { id: 's3', nome: 'Barba + Cabelo', duracaoMin: 60, preco: 70, ativo: true },
    ],
    barbeiro: {
      nome: 'Barbeiro', ativo: true,
      horarios: { seg: EXPEDIENTE, ter: EXPEDIENTE, qua: EXPEDIENTE, qui: EXPEDIENTE, sex: EXPEDIENTE, sab: EXPEDIENTE },
    },
    bloqueios: [],
    extras: [],
    agendamentos: [],
    slots: {},
  };
}

let memoria = null; // usado se o navegador não deixar gravar
function ler() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE));
    if (salvo) return { ...estadoInicial(), ...salvo };
  } catch { /* segue */ }
  return memoria ?? estadoInicial();
}
function salvar(e) {
  memoria = e;
  try { localStorage.setItem(CHAVE, JSON.stringify(e)); } catch { /* fica só na memória */ }
  mudou();
}

// "Tempo real": avisa quem está ouvindo, nesta aba e nas outras abertas
const ouvintesDados = new Set();
const mudou = () => ouvintesDados.forEach((f) => f());
window.addEventListener('storage', (ev) => {
  if (ev.key === CHAVE) { mudou(); avisarUsuario(); }
});

const ouvintesUsuario = new Set();
function usuarioAtual(e = ler()) {
  const c = e.sessao && Object.values(e.contas).find((x) => x.uid === e.sessao);
  return c ? { uid: c.uid, nome: c.nome, telefone: c.telefone, email: c.email, dono: e.donos.includes(c.uid) } : null;
}
function avisarUsuario() {
  const u = usuarioAtual();
  ouvintesUsuario.forEach((cb) => cb(u));
}

const atraso = () => new Promise((r) => setTimeout(r, 200));
const erro = (code) => Object.assign(new Error(code), { code });
const novoId = (prefixo) => prefixo + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const comDatas = (x) => ({ ...x, inicio: new Date(x.inicio), fim: new Date(x.fim) });
const ehDono = (e) => e.donos.includes(e.sessao);

function exigirDono(e) {
  if (!ehDono(e)) throw erro('permission-denied');
}

// ---------- conta ----------

export function observarUsuario(cb) {
  ouvintesUsuario.add(cb);
  setTimeout(() => cb(usuarioAtual()), 0);
  return () => ouvintesUsuario.delete(cb);
}

export async function entrar(email, senha) {
  await atraso();
  const e = ler();
  const conta = e.contas[email.toLowerCase()];
  if (!conta || conta.senha !== senha) throw erro('auth/invalid-credential');
  e.sessao = conta.uid;
  salvar(e);
  avisarUsuario();
}

export async function criarConta({ nome, telefone, email, senha }) {
  await atraso();
  const e = ler();
  const chave = email.toLowerCase();
  if (e.contas[chave]) throw erro('auth/email-already-in-use');
  if (senha.length < 6) throw erro('auth/weak-password');
  const uid = novoId('u');
  e.contas[chave] = { uid, nome, telefone, email: chave, senha };
  e.sessao = uid;
  salvar(e);
  avisarUsuario();
}

export async function recuperarSenha() {
  await atraso();
}

export async function sair() {
  const e = ler();
  e.sessao = null;
  salvar(e);
  avisarUsuario();
}

export async function atualizarPerfil(uid, { nome, telefone }) {
  await atraso();
  const e = ler();
  const conta = Object.values(e.contas).find((c) => c.uid === uid);
  if (!conta || e.sessao !== uid) throw erro('permission-denied');
  Object.assign(conta, { nome, telefone });
  salvar(e);
  avisarUsuario();
}

// ---------- serviços ----------

export async function listarServicos({ todos = false } = {}) {
  await atraso();
  return ler().servicos.filter((s) => todos || s.ativo).sort((a, b) => a.nome.localeCompare(b.nome));
}

export async function salvarServico({ id, nome, preco, duracaoMin, ativo }) {
  await atraso();
  const e = ler();
  exigirDono(e);
  if (![30, 60, 90].includes(duracaoMin) || typeof preco !== 'number' || preco < 0) throw erro('permission-denied');
  const s = id && e.servicos.find((x) => x.id === id);
  if (s) Object.assign(s, { nome, preco, duracaoMin, ativo });
  else e.servicos.push({ id: novoId('s'), nome, preco, duracaoMin, ativo: true });
  salvar(e);
}

// ---------- horários ----------

export async function dadosDoDia(dia) {
  await atraso();
  const e = ler();
  const ini = dataLocal(dia, '00:00').getTime();
  const fim = dataLocal(somarDias(dia, 1), '00:00').getTime();
  const noDia = (x) => x.inicio < fim && x.fim > ini;
  return {
    barbeiro: e.barbeiro,
    ocupadosMs: Object.values(e.slots).map((s) => s.inicio).filter((ms) => ms >= ini && ms < fim),
    extras: e.extras.filter(noDia).map(comDatas),
    bloqueios: e.bloqueios.filter(noDia).map(comDatas),
  };
}

export async function getBarbeiro() {
  await atraso();
  return ler().barbeiro;
}

export async function salvarHorarios(horarios) {
  await atraso();
  const e = ler();
  exigirDono(e);
  e.barbeiro.horarios = horarios;
  salvar(e);
}

// bloqueios (folgas) e extras têm o mesmo formato: { id, inicio, fim, motivo }
function listarPeriodos(colecao) {
  return async () => {
    await atraso();
    const agora = Date.now();
    return ler()[colecao].filter((x) => x.fim > agora).sort((a, b) => a.inicio - b.inicio).map(comDatas);
  };
}
function criarPeriodo(colecao) {
  return async ({ inicio, fim, motivo }) => {
    await atraso();
    const e = ler();
    exigirDono(e);
    e[colecao].push({ id: novoId('p'), barbeiroId: BARBEIRO_ID, inicio: inicio.getTime(), fim: fim.getTime(), motivo: motivo ?? '' });
    salvar(e);
  };
}
function removerPeriodo(colecao) {
  return async (id) => {
    await atraso();
    const e = ler();
    exigirDono(e);
    e[colecao] = e[colecao].filter((x) => x.id !== id);
    salvar(e);
  };
}
export const listarBloqueios = listarPeriodos('bloqueios');
export const criarBloqueio = criarPeriodo('bloqueios');
export const removerBloqueio = removerPeriodo('bloqueios');
export const listarExtras = listarPeriodos('extras');
export const criarExtra = criarPeriodo('extras');
export const removerExtra = removerPeriodo('extras');

// ---------- agendamentos ----------

// Imita o lote do Firestore e as regras: ou grava tudo, ou nada.
function criarNoEstado(e, cliente, servico, inicioMs) {
  const fimMs = inicioMs + servico.duracaoMin * 60 * 1000;
  if (!ehDono(e)) {
    if (cliente.uid !== e.sessao) throw erro('permission-denied');
    if (inicioMs < Date.now() + ANTECEDENCIA_MIN * 60 * 1000) throw erro('permission-denied');
  }
  const ids = [];
  for (let ms = inicioMs; ms < fimMs; ms += BLOCO_MS) ids.push(`${BARBEIRO_ID}_${ms}`);
  if (ids.some((id) => e.slots[id])) throw erro('permission-denied');

  const id = novoId('a');
  e.agendamentos.push({
    id, clienteUid: cliente.uid, clienteNome: cliente.nome, clienteTelefone: cliente.telefone,
    barbeiroId: BARBEIRO_ID, servicoId: servico.id, servicoNome: servico.nome,
    duracaoMin: servico.duracaoMin, preco: servico.preco,
    inicio: inicioMs, fim: fimMs, status: 'Agendado', criadoEm: Date.now(),
  });
  ids.forEach((sid, i) => { e.slots[sid] = { inicio: inicioMs + i * BLOCO_MS, agendamentoId: id, clienteUid: cliente.uid }; });
  return id;
}

function cancelarNoEstado(e, agId, quem) {
  const a = e.agendamentos.find((x) => x.id === agId);
  if (!a) throw erro('not-found');
  if (!ehDono(e) && (a.clienteUid !== e.sessao || a.status !== 'Agendado' || Date.now() >= a.inicio)) throw erro('permission-denied');
  a.status = 'Cancelado';
  a.canceladoPor = quem;
  for (const [id, s] of Object.entries(e.slots)) if (s.agendamentoId === a.id) delete e.slots[id];
  return a;
}

export async function agendar(cliente, servico, inicio) {
  await atraso();
  const e = ler();
  criarNoEstado(e, cliente, servico, inicio.getTime());
  salvar(e);
}

export async function meusAgendamentos(uid) {
  await atraso();
  return ler().agendamentos
    .filter((a) => a.clienteUid === uid)
    .sort((a, b) => a.inicio - b.inicio)
    .map(comDatas);
}

export async function getAgendamento(id) {
  await atraso();
  const e = ler();
  const a = e.agendamentos.find((x) => x.id === id);
  if (!a || (!ehDono(e) && a.clienteUid !== e.sessao)) return null;
  return comDatas(a);
}

export async function cancelar(ag, quem = 'cliente') {
  await atraso();
  const e = ler();
  cancelarNoEstado(e, ag.id, quem);
  salvar(e);
}

// Remarcar = cancelar o antigo e criar um novo, no mesmo lote (seção 10)
export async function remarcar(ag, novoInicio, quem = 'cliente') {
  await atraso();
  const e = structuredClone(ler());
  const antigo = cancelarNoEstado(e, ag.id, quem);
  const cliente = { uid: antigo.clienteUid, nome: antigo.clienteNome, telefone: antigo.clienteTelefone };
  const servico = { id: antigo.servicoId, nome: antigo.servicoNome, duracaoMin: antigo.duracaoMin, preco: antigo.preco };
  criarNoEstado(e, cliente, servico, novoInicio.getTime());
  salvar(e);
}

export async function marcarStatus(ag, status) {
  await atraso();
  const e = ler();
  exigirDono(e);
  const a = e.agendamentos.find((x) => x.id === ag.id);
  if (!a || a.status === 'Cancelado') throw erro('permission-denied');
  a.status = status;
  salvar(e);
}

// Agenda do dono em "tempo real" (como onSnapshot): chama cb agora e a cada mudança
export function observarAgenda(inicio, fim, cb) {
  const enviar = () => {
    const e = ler();
    if (!ehDono(e)) return;
    cb(e.agendamentos
      .filter((a) => a.inicio >= inicio.getTime() && a.inicio < fim.getTime())
      .sort((a, b) => a.inicio - b.inicio)
      .map(comDatas));
  };
  ouvintesDados.add(enviar);
  setTimeout(enviar, 0);
  return () => ouvintesDados.delete(enviar);
}
