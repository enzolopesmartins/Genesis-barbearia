// Acesso ao Firebase (Authentication + Firestore), seguindo as seções 8, 9 e 10 do guia.
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut, updateProfile,
} from 'firebase/auth';
import {
  collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, writeBatch, onSnapshot, Timestamp, increment,
} from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { BARBEIRO_ID, BLOCO_MIN } from './config.js';
import { dataLocal, somarDias } from './agenda.js';

const BLOCO_MS = BLOCO_MIN * 60 * 1000;
const slotId = (barbeiroId, ms) => `${barbeiroId}_${ms}`;
const ts = (data) => Timestamp.fromMillis(data.getTime());
// Documento do Firestore -> objeto com Date no lugar de Timestamp
const comDatas = (d) => ({ id: d.id, ...d.data(), inicio: d.data().inicio.toDate(), fim: d.data().fim.toDate() });

// ---------- conta ----------

const ouvintes = new Set();

async function montarUsuario(u) {
  if (!u) return null;
  const [perfil, dono] = await Promise.all([
    getDoc(doc(db, 'usuarios', u.uid)).catch(() => null),
    getDoc(doc(db, 'donos', u.uid)).catch(() => null),
  ]);
  const usuario = {
    uid: u.uid,
    email: u.email,
    nome: u.displayName ?? '',
    telefone: '',
    ...perfil?.data(),
    dono: Boolean(dono?.exists()),
  };
  if (!usuario.dono) garantirFicha(usuario);
  return usuario;
}

// Todo cliente do site tem uma ficha em "clientes" (o dono vê na lista de clientes).
// Contas criadas antes da lista existir ganham a ficha no próximo acesso.
async function garantirFicha({ uid, nome, telefone, email }) {
  if (!nome) return;
  try {
    const ficha = await getDoc(doc(db, 'clientes', uid));
    if (!ficha.exists()) await setDoc(doc(db, 'clientes', uid), { nome, telefone, email, origem: 'site', criadoEm: Timestamp.now() });
  } catch (e) {
    console.warn('ficha do cliente:', e);
  }
}

async function avisar() {
  const usuario = await montarUsuario(auth.currentUser);
  ouvintes.forEach((cb) => cb(usuario));
}

let criandoConta = false;

export function observarUsuario(cb) {
  ouvintes.add(cb);
  const parar = onAuthStateChanged(auth, async (u) => {
    // Durante o cadastro o perfil ainda não foi gravado: criarConta avisa no fim
    if (criandoConta) return;
    cb(await montarUsuario(u));
  });
  return () => { ouvintes.delete(cb); parar(); };
}

export async function entrar(email, senha) {
  await signInWithEmailAndPassword(auth, email, senha);
}

export async function criarConta({ nome, telefone, email, senha }) {
  criandoConta = true;
  try {
    const { user } = await createUserWithEmailAndPassword(auth, email, senha);
    await updateProfile(user, { displayName: nome });
    await setDoc(doc(db, 'usuarios', user.uid), { nome, telefone, email, criadoEm: Timestamp.now() });
    await setDoc(doc(db, 'clientes', user.uid), { nome, telefone, email, origem: 'site', criadoEm: Timestamp.now() });
  } finally {
    criandoConta = false;
  }
  await avisar();
}

export const recuperarSenha = (email) => sendPasswordResetEmail(auth, email);
export const sair = () => signOut(auth);

export async function atualizarPerfil(uid, { nome, telefone }) {
  await updateDoc(doc(db, 'usuarios', uid), { nome, telefone });
  await updateDoc(doc(db, 'clientes', uid), { nome, telefone }).catch((e) => console.warn('ficha do cliente:', e));
  await updateProfile(auth.currentUser, { displayName: nome });
  await avisar();
}

// ---------- serviços ----------

export async function listarServicos({ todos = false } = {}) {
  const ref = collection(db, 'servicos');
  const snap = await getDocs(todos ? ref : query(ref, where('ativo', '==', true)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nome ?? '').localeCompare(String(b.nome ?? '')));
}

export async function salvarServico({ id, nome, preco, duracaoMin, ativo }) {
  // Preço sempre como número (40, não "R$ 40"), senão as regras recusam
  const dados = { nome, preco: Number(preco), duracaoMin: Number(duracaoMin), ativo: Boolean(ativo) };
  if (id) await updateDoc(doc(db, 'servicos', id), dados);
  else await addDoc(collection(db, 'servicos'), { ...dados, ativo: true });
}

// ---------- horários ----------

// Tudo o que a tela de horários livres precisa para um dia
export async function dadosDoDia(dia) {
  const ini = Timestamp.fromDate(dataLocal(dia, '00:00'));
  const fim = Timestamp.fromDate(dataLocal(somarDias(dia, 1), '00:00'));
  const noDia = (col) => getDocs(query(collection(db, col), where('inicio', '>=', ini), where('inicio', '<', fim)));

  const [barbeiro, slots, extras, bloqueios] = await Promise.all([
    getDoc(doc(db, 'barbeiros', BARBEIRO_ID)),
    noDia('slots'),
    noDia('horariosExtras'),
    // Uma folga pode começar antes deste dia (ex.: férias): lê as que ainda não acabaram
    getDocs(query(collection(db, 'bloqueios'), where('fim', '>', ini))),
  ]);
  const doBarbeiro = (d) => (d.data().barbeiroId ?? BARBEIRO_ID) === BARBEIRO_ID;
  return {
    barbeiro: barbeiro.data() ?? { horarios: {} },
    ocupadosMs: slots.docs.filter(doBarbeiro).map((d) => d.data().inicio.toMillis()),
    extras: extras.docs.filter(doBarbeiro).map(comDatas),
    bloqueios: bloqueios.docs.filter(doBarbeiro).map(comDatas).filter((b) => b.inicio < fim.toDate()),
  };
}

export async function getBarbeiro() {
  const snap = await getDoc(doc(db, 'barbeiros', BARBEIRO_ID));
  return snap.data() ?? { horarios: {} };
}

export async function salvarHorarios(horarios) {
  await setDoc(doc(db, 'barbeiros', BARBEIRO_ID), { horarios, ativo: true }, { merge: true });
}

// Folgas (bloqueios) e horários extras têm o mesmo formato: { inicio, fim, motivo }
function periodos(colecao) {
  return {
    listar: async () => {
      const snap = await getDocs(query(collection(db, colecao), where('fim', '>', Timestamp.now()), orderBy('fim')));
      return snap.docs.map(comDatas).sort((a, b) => a.inicio - b.inicio);
    },
    criar: ({ inicio, fim, motivo }) => addDoc(collection(db, colecao), {
      barbeiroId: BARBEIRO_ID, inicio: ts(inicio), fim: ts(fim), motivo: motivo ?? '',
    }),
    remover: (id) => deleteDoc(doc(db, colecao, id)),
  };
}
const bloqueios = periodos('bloqueios');
const extras = periodos('horariosExtras');
export const listarBloqueios = bloqueios.listar;
export const criarBloqueio = bloqueios.criar;
export const removerBloqueio = bloqueios.remover;
export const listarExtras = extras.listar;
export const criarExtra = extras.criar;
export const removerExtra = extras.remover;

// ---------- agendamentos ----------

const blocosDe = (inicioMs, fimMs) => {
  const lista = [];
  for (let ms = inicioMs; ms < fimMs; ms += BLOCO_MS) lista.push(ms);
  return lista;
};

// Coloca no lote o agendamento novo e um slot para cada bloco de 30 min.
// "pular" = blocos que já são deste cliente (remarcar para um horário que encosta no antigo)
// "extras" = campos a mais (observação, recorrência...)
function criarNoLote(lote, cliente, servico, inicioMs, pular = new Set(), extras = {}) {
  const fimMs = inicioMs + servico.duracaoMin * 60 * 1000;
  const agRef = doc(collection(db, 'agendamentos'));
  lote.set(agRef, {
    clienteUid: cliente.uid,
    clienteNome: cliente.nome,
    clienteTelefone: cliente.telefone,
    barbeiroId: BARBEIRO_ID,
    servicoId: servico.id,
    servicoNome: servico.nome, // copiados do serviço: as regras conferem
    duracaoMin: servico.duracaoMin,
    preco: servico.preco,
    inicio: Timestamp.fromMillis(inicioMs),
    fim: Timestamp.fromMillis(fimMs),
    status: 'Agendado',
    criadoEm: Timestamp.now(),
    ...extras,
  });
  for (const ms of blocosDe(inicioMs, fimMs)) {
    if (pular.has(ms)) continue;
    lote.set(doc(db, 'slots', slotId(BARBEIRO_ID, ms)), {
      barbeiroId: BARBEIRO_ID,
      inicio: Timestamp.fromMillis(ms),
      clienteUid: cliente.uid,
      agendamentoId: agRef.id,
    });
  }
  return agRef;
}

// Cancela no lote e libera os slots (menos os que o novo horário vai reaproveitar)
function cancelarNoLote(lote, ag, quem, manter = new Set(), motivo = '') {
  lote.update(doc(db, 'agendamentos', ag.id), { status: 'Cancelado', canceladoPor: quem, ...(motivo ? { motivoCancelamento: motivo } : {}) });
  for (const ms of blocosDe(ag.inicio.getTime(), ag.fim.getTime())) {
    if (!manter.has(ms)) lote.delete(doc(db, 'slots', slotId(ag.barbeiroId, ms)));
  }
}

export async function agendar(cliente, servico, inicio) {
  const lote = writeBatch(db);
  criarNoLote(lote, cliente, servico, inicio.getTime());
  await lote.commit(); // falha por inteiro se algum slot já existe
}

export async function meusAgendamentos(uid) {
  const snap = await getDocs(query(collection(db, 'agendamentos'), where('clienteUid', '==', uid), orderBy('inicio')));
  return snap.docs.map(comDatas);
}

export async function getAgendamento(id) {
  const snap = await getDoc(doc(db, 'agendamentos', id));
  return snap.exists() ? comDatas(snap) : null;
}

export async function cancelar(ag, quem = 'cliente', motivo = '') {
  const lote = writeBatch(db);
  cancelarNoLote(lote, ag, quem, new Set(), motivo);
  await lote.commit();
}

// Remarcar = cancelar o antigo e criar o novo no mesmo lote (seção 10).
// Se o novo horário encosta no antigo (ex.: 9h -> 9h30 num serviço de 1h), os blocos
// em comum não são apagados nem recriados: continuam reservados para o mesmo cliente.
export async function remarcar(ag, novoInicio, quem = 'cliente') {
  const novoMs = novoInicio.getTime();
  const antigos = new Set(blocosDe(ag.inicio.getTime(), ag.fim.getTime()));
  const emComum = new Set(blocosDe(novoMs, novoMs + ag.duracaoMin * 60 * 1000).filter((ms) => antigos.has(ms)));

  const lote = writeBatch(db);
  cancelarNoLote(lote, ag, quem, emComum);
  const cliente = { uid: ag.clienteUid, nome: ag.clienteNome, telefone: ag.clienteTelefone };
  const servico = { id: ag.servicoId, nome: ag.servicoNome, duracaoMin: ag.duracaoMin, preco: ag.preco };
  // Observação e cliente fixo continuam valendo no horário novo
  const extras = Object.fromEntries(Object.entries({ observacao: ag.observacao, recorrenciaId: ag.recorrenciaId, criadoPor: ag.criadoPor })
    .filter(([, v]) => v !== undefined && v !== null && v !== ''));
  criarNoLote(lote, cliente, servico, novoMs, emComum, extras);
  await lote.commit();
}

export async function marcarStatus(ag, status) {
  await updateDoc(doc(db, 'agendamentos', ag.id), { status });
}

// Agenda do dono em tempo real (onSnapshot): chama cb agora e a cada mudança
export function observarAgenda(inicio, fim, cb) {
  const q = query(collection(db, 'agendamentos'),
    where('inicio', '>=', ts(inicio)), where('inicio', '<', ts(fim)), orderBy('inicio'));
  return onSnapshot(q, (snap) => cb(snap.docs.map(comDatas)), (e) => console.error('agenda:', e));
}

// Observação, "confirmado" e outros detalhes do atendimento (só o dono)
export async function atualizarAgendamento(id, campos) {
  await updateDoc(doc(db, 'agendamentos', id), campos);
}

// O dono marca para quem ligou ou mandou WhatsApp: sem limite de antecedência
// e em qualquer horário livre (as regras deixam o dono criar para qualquer cliente)
export async function agendarPeloDono({ cliente, servico, inicio, observacao = '', recorrenciaId = null }) {
  const lote = writeBatch(db);
  const extras = { criadoPor: 'dono', confirmado: false };
  if (observacao) extras.observacao = observacao;
  if (recorrenciaId) extras.recorrenciaId = recorrenciaId;
  const ref = criarNoLote(lote, { uid: cliente.id, nome: cliente.nome, telefone: cliente.telefone ?? '' }, servico, inicio.getTime(), new Set(), extras);
  await lote.commit(); // falha se o horário já estiver ocupado
  return ref.id;
}

// ---------- clientes ----------

export async function listarClientes() {
  const snap = await getDocs(collection(db, 'clientes'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nome ?? '').localeCompare(String(b.nome ?? ''), 'pt-BR'));
}

export async function getCliente(id) {
  const snap = await getDoc(doc(db, 'clientes', id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Cria (sem id) ou atualiza a ficha. Devolve o id.
export async function salvarCliente({ id, nome, telefone, aniversario = '', observacao = '' }) {
  const dados = { nome, telefone, aniversario, observacao };
  if (id) {
    await updateDoc(doc(db, 'clientes', id), dados);
    return id;
  }
  const ref = await addDoc(collection(db, 'clientes'), { ...dados, origem: 'painel', criadoEm: Timestamp.now() });
  return ref.id;
}

export async function historicoCliente(id) {
  const snap = await getDocs(query(collection(db, 'agendamentos'), where('clienteUid', '==', id), orderBy('inicio')));
  return snap.docs.map(comDatas).reverse();
}

// ---------- clientes fixos (recorrência) ----------

const SEMANA_MS = 7 * 24 * 60 * 60 * 1000;
const RESERVAR_DIAS = 84; // deixa reservadas as próximas 12 semanas

// Reserva as datas de um cliente fixo entre "desde" e "ate". Datas ocupadas ou em folga
// são puladas e devolvidas em "conflitos" para o dono ver.
async function gerarOcorrencias(rec, desde, ate) {
  const [jaMarcados, folgas] = await Promise.all([
    getDocs(query(collection(db, 'agendamentos'), where('recorrenciaId', '==', rec.id))),
    listarBloqueios(),
  ]);
  const existentes = new Set(jaMarcados.docs.filter((d) => d.data().status !== 'Cancelado').map((d) => d.data().inicio.toMillis()));
  const passo = rec.intervaloSemanas * SEMANA_MS;
  const criados = [];
  const conflitos = [];
  let ultimo = null;
  for (let t = desde.getTime(); t <= ate.getTime(); t += passo) {
    ultimo = t;
    if (existentes.has(t)) continue;
    const inicio = new Date(t);
    const fim = new Date(t + rec.servico.duracaoMin * 60000);
    if (folgas.some((b) => b.inicio < fim && b.fim > inicio)) {
      conflitos.push({ data: inicio, motivo: 'folga' });
      continue;
    }
    try {
      await agendarPeloDono({
        cliente: { id: rec.clienteId, nome: rec.clienteNome, telefone: rec.clienteTelefone },
        servico: rec.servico, inicio, observacao: rec.observacao, recorrenciaId: rec.id,
      });
      criados.push(inicio);
    } catch {
      conflitos.push({ data: inicio, motivo: 'ocupado' });
    }
  }
  if (ultimo !== null) await updateDoc(doc(db, 'recorrencias', rec.id), { geradoAte: Timestamp.fromMillis(ultimo) });
  return { criados, conflitos };
}

export async function criarRecorrencia({ cliente, servico, inicio, intervaloSemanas, observacao = '' }) {
  const ref = doc(collection(db, 'recorrencias'));
  const rec = {
    clienteId: cliente.id,
    clienteNome: cliente.nome,
    clienteTelefone: cliente.telefone ?? '',
    servico: { id: servico.id, nome: servico.nome, duracaoMin: servico.duracaoMin, preco: servico.preco },
    primeiro: ts(inicio),
    intervaloSemanas,
    observacao,
    ativo: true,
    criadoEm: Timestamp.now(),
  };
  await setDoc(ref, rec);
  // O primeiro horário precisa dar certo; se já estiver ocupado, nada fica criado pela metade
  try {
    await agendarPeloDono({ cliente, servico, inicio, observacao, recorrenciaId: ref.id });
  } catch (e) {
    await deleteDoc(ref);
    throw e;
  }
  const resultado = await gerarOcorrencias({ id: ref.id, ...rec }, inicio, new Date(Date.now() + RESERVAR_DIAS * 86400000));
  resultado.criados.unshift(inicio);
  return { id: ref.id, ...resultado };
}

// Chamado ao abrir a agenda: mantém sempre ~12 semanas reservadas para cada cliente fixo
export async function renovarRecorrencias() {
  const snap = await getDocs(query(collection(db, 'recorrencias'), where('ativo', '==', true)));
  const limite = new Date(Date.now() + RESERVAR_DIAS * 86400000);
  const conflitos = [];
  for (const d of snap.docs) {
    const rec = { id: d.id, ...d.data() };
    const passo = rec.intervaloSemanas * SEMANA_MS;
    let proximo = (rec.geradoAte ?? rec.primeiro).toMillis() + passo;
    // Se ficou muito tempo sem abrir a agenda, recomeça a partir de hoje, no mesmo ritmo
    while (proximo < Date.now()) proximo += passo;
    if (proximo > limite.getTime()) continue;
    const r = await gerarOcorrencias(rec, new Date(proximo), limite);
    conflitos.push(...r.conflitos.map((c) => ({ ...c, clienteNome: rec.clienteNome })));
  }
  return conflitos;
}

export async function getRecorrencia(id) {
  const snap = await getDoc(doc(db, 'recorrencias', id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Para de repetir e, se pedido, cancela os horários futuros já reservados
export async function pararRecorrencia(id, cancelarFuturos) {
  await updateDoc(doc(db, 'recorrencias', id), { ativo: false });
  if (!cancelarFuturos) return 0;
  const snap = await getDocs(query(collection(db, 'agendamentos'), where('recorrenciaId', '==', id)));
  const futuros = snap.docs.map(comDatas).filter((a) => a.status === 'Agendado' && a.inicio > new Date());
  for (const a of futuros) await cancelar(a, 'dono', 'Cliente fixo encerrado');
  return futuros.length;
}

// ---------- produtos e estoque ----------

export async function listarProdutos({ todos = false } = {}) {
  const snap = await getDocs(collection(db, 'produtos'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((p) => p.nome && (todos || p.ativo !== false))
    .sort((a, b) => String(a.nome ?? '').localeCompare(String(b.nome ?? ''), 'pt-BR'));
}

export async function salvarProduto({ id, nome, preco, estoque, estoqueMinimo, ativo = true }) {
  const dados = { nome, preco: Number(preco), estoque: Number(estoque), estoqueMinimo: Number(estoqueMinimo), ativo: Boolean(ativo) };
  if (id) await updateDoc(doc(db, 'produtos', id), dados);
  else await addDoc(collection(db, 'produtos'), { ...dados, criadoEm: Timestamp.now() });
}

// ---------- caixa ----------
// Um caixa aberto por vez. Cada dinheiro que entra ou sai vira um "movimento" do caixa.

export async function getCaixaAberto() {
  const snap = await getDocs(query(collection(db, 'caixas'), where('status', '==', 'aberto')));
  const d = snap.docs[0];
  return d ? { id: d.id, ...d.data(), abertoEm: d.data().abertoEm.toDate() } : null;
}

export async function abrirCaixa({ valorInicial = 0, automatico = false } = {}) {
  const ref = await addDoc(collection(db, 'caixas'), {
    status: 'aberto', valorInicial: Number(valorInicial), abertoEm: Timestamp.now(), automatico,
  });
  return { id: ref.id, status: 'aberto', valorInicial: Number(valorInicial), abertoEm: new Date(), automatico };
}

// Se esqueceu de abrir o caixa, abre sozinho (com R$ 0) na hora de receber
async function garantirCaixa() {
  return (await getCaixaAberto()) ?? abrirCaixa({ valorInicial: 0, automatico: true });
}

export async function listarMovimentos(caixaId) {
  const snap = await getDocs(query(collection(db, 'movimentos'), where('caixaId', '==', caixaId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), criadoEm: d.data().criadoEm.toDate() }))
    .sort((a, b) => b.criadoEm - a.criadoEm);
}

// Entrada ou retirada de dinheiro feita à mão (ex.: "comprei lâminas")
export async function registrarMovimento({ tipo, valor, descricao }) {
  const caixa = await garantirCaixa();
  await addDoc(collection(db, 'movimentos'), {
    caixaId: caixa.id, tipo, forma: 'dinheiro', valor: Number(valor), descricao, criadoEm: Timestamp.now(),
  });
}

export async function fecharCaixa(caixaId, { resumo, valorContado = null }) {
  await updateDoc(doc(db, 'caixas', caixaId), { status: 'fechado', fechadoEm: Timestamp.now(), resumo, valorContado });
}

export async function listarCaixasFechados() {
  const snap = await getDocs(query(collection(db, 'caixas'), where('status', '==', 'fechado')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), abertoEm: d.data().abertoEm.toDate(), fechadoEm: d.data().fechadoEm.toDate() }))
    .sort((a, b) => b.fechadoEm - a.fechadoEm).slice(0, 15);
}

// ---------- comanda (receber) ----------
// Tudo num lote só: comanda, baixa no estoque, dinheiro no caixa, fiado e atendimento concluído.
// itens: [{ tipo: 'servico'|'produto', id, nome, preco, qtd }]
// pagamentos: [{ forma: 'dinheiro'|'pix'|'debito'|'credito'|'fiado', valor }]
export async function fecharComanda({ ag = null, cliente = null, itens, desconto = 0, pagamentos }) {
  const caixa = await garantirCaixa();
  const subtotal = itens.reduce((s, i) => s + i.preco * i.qtd, 0);
  const total = Math.max(0, Math.round((subtotal - desconto) * 100) / 100);
  const agora = Timestamp.now();
  const lote = writeBatch(db);
  const comandaRef = doc(collection(db, 'comandas'));
  const fiado = pagamentos.filter((p) => p.forma === 'fiado').reduce((s, p) => s + p.valor, 0);

  lote.set(comandaRef, {
    agendamentoId: ag?.id ?? null,
    clienteId: cliente?.id ?? null,
    clienteNome: cliente?.nome ?? 'Venda avulsa',
    itens, subtotal, desconto, total, pagamentos, fiado,
    caixaId: caixa.id,
    status: 'fechada',
    criadaEm: agora,
  });
  for (const i of itens.filter((x) => x.tipo === 'produto')) {
    lote.update(doc(db, 'produtos', i.id), { estoque: increment(-i.qtd) });
  }
  for (const p of pagamentos) {
    if (p.forma === 'fiado') {
      lote.set(doc(collection(db, 'fiados')), { clienteId: cliente.id, clienteNome: cliente.nome, tipo: 'divida', valor: p.valor, comandaId: comandaRef.id, criadoEm: agora });
      lote.update(doc(db, 'clientes', cliente.id), { saldoDevedor: increment(p.valor) });
    } else {
      lote.set(doc(collection(db, 'movimentos')), {
        caixaId: caixa.id, tipo: 'comanda', forma: p.forma, valor: p.valor, comandaId: comandaRef.id,
        descricao: cliente?.nome ?? 'Venda avulsa', criadoEm: agora,
      });
    }
  }
  if (ag) lote.update(doc(db, 'agendamentos', ag.id), { status: 'Concluido', comandaId: comandaRef.id });
  await lote.commit();
  return { id: comandaRef.id, total, caixaAbertoAgora: Boolean(caixa.automatico && caixa.abertoEm > new Date(Date.now() - 5000)) };
}

export async function getComanda(id) {
  const snap = await getDoc(doc(db, 'comandas', id));
  return snap.exists() ? { id: snap.id, ...snap.data(), criadaEm: snap.data().criadaEm.toDate() } : null;
}

export async function listarComandas(inicio, fim) {
  const snap = await getDocs(query(collection(db, 'comandas'), where('criadaEm', '>=', ts(inicio)), where('criadaEm', '<', ts(fim))));
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), criadaEm: d.data().criadaEm.toDate() }));
}

// ---------- fiado ----------

export async function listarDevedores() {
  const snap = await getDocs(query(collection(db, 'clientes'), where('saldoDevedor', '>', 0)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.saldoDevedor - a.saldoDevedor);
}

export async function historicoFiado(clienteId) {
  const snap = await getDocs(query(collection(db, 'fiados'), where('clienteId', '==', clienteId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), criadoEm: d.data().criadoEm.toDate() })).sort((a, b) => b.criadoEm - a.criadoEm);
}

// Cliente pagou (tudo ou parte) do que devia: abate o saldo e o dinheiro entra no caixa
export async function receberFiado(cliente, valor, forma) {
  const caixa = await garantirCaixa();
  const agora = Timestamp.now();
  const lote = writeBatch(db);
  lote.set(doc(collection(db, 'fiados')), { clienteId: cliente.id, clienteNome: cliente.nome, tipo: 'pagamento', valor, forma, criadoEm: agora });
  lote.update(doc(db, 'clientes', cliente.id), { saldoDevedor: increment(-valor) });
  lote.set(doc(collection(db, 'movimentos')), {
    caixaId: caixa.id, tipo: 'fiado', forma, valor, descricao: `Fiado pago · ${cliente.nome}`, criadoEm: agora,
  });
  await lote.commit();
}

// ---------- resumo (levantamentos) ----------

export async function dadosResumo(inicio, fim) {
  const [comandas, ags, devedores] = await Promise.all([
    listarComandas(inicio, fim),
    getDocs(query(collection(db, 'agendamentos'), where('inicio', '>=', ts(inicio)), where('inicio', '<', ts(fim)))),
    listarDevedores(),
  ]);
  return { comandas, agendamentos: ags.docs.map(comDatas), devedores };
}
