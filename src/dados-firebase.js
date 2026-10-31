// Acesso ao Firebase (Authentication + Firestore), seguindo as seções 8, 9 e 10 do guia.
// Tem as mesmas funções de dados-demo.js; as telas não sabem qual das duas está em uso.
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut, updateProfile,
} from 'firebase/auth';
import {
  collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, writeBatch, onSnapshot, Timestamp,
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
  return {
    uid: u.uid,
    email: u.email,
    nome: u.displayName ?? '',
    telefone: '',
    ...perfil?.data(),
    dono: Boolean(dono?.exists()),
  };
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
  } finally {
    criandoConta = false;
  }
  await avisar();
}

export const recuperarSenha = (email) => sendPasswordResetEmail(auth, email);
export const sair = () => signOut(auth);

export async function atualizarPerfil(uid, { nome, telefone }) {
  await updateDoc(doc(db, 'usuarios', uid), { nome, telefone });
  await updateProfile(auth.currentUser, { displayName: nome });
  await avisar();
}

// ---------- serviços ----------

export async function listarServicos({ todos = false } = {}) {
  const ref = collection(db, 'servicos');
  const snap = await getDocs(todos ? ref : query(ref, where('ativo', '==', true)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.nome.localeCompare(b.nome));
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
function criarNoLote(lote, cliente, servico, inicioMs, pular = new Set()) {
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
}

// Cancela no lote e libera os slots (menos os que o novo horário vai reaproveitar)
function cancelarNoLote(lote, ag, quem, manter = new Set()) {
  lote.update(doc(db, 'agendamentos', ag.id), { status: 'Cancelado', canceladoPor: quem });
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

export async function cancelar(ag, quem = 'cliente') {
  const lote = writeBatch(db);
  cancelarNoLote(lote, ag, quem);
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
  criarNoLote(lote, cliente, servico, novoMs, emComum);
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
