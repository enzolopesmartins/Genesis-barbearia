// Acesso ao Firebase (Authentication + Firestore), seguindo as seções 8, 9 e 10 do guia.
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut, updateProfile,
} from 'firebase/auth';
import {
  collection, doc, getDoc, getDocs, setDoc, query, where, orderBy, writeBatch, Timestamp,
} from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { BARBEIRO_ID, BLOCO_MIN } from './config.js';
import { dataLocal, somarDias } from './agenda.js';

const BLOCO_MS = BLOCO_MIN * 60 * 1000;
const slotId = (barbeiroId, ms) => `${barbeiroId}_${ms}`;

export function observarUsuario(cb) {
  return onAuthStateChanged(auth, async (u) => {
    if (!u) return cb(null);
    const perfil = await getDoc(doc(db, 'usuarios', u.uid));
    cb({ uid: u.uid, email: u.email, nome: u.displayName ?? '', telefone: '', ...perfil.data() });
  });
}

export async function entrar(email, senha) {
  await signInWithEmailAndPassword(auth, email, senha);
}

export async function criarConta({ nome, telefone, email, senha }) {
  const { user } = await createUserWithEmailAndPassword(auth, email, senha);
  await updateProfile(user, { displayName: nome });
  await setDoc(doc(db, 'usuarios', user.uid), { nome, telefone, email, criadoEm: Timestamp.now() });
}

export const recuperarSenha = (email) => sendPasswordResetEmail(auth, email);
export const sair = () => signOut(auth);

export async function listarServicos() {
  const snap = await getDocs(query(collection(db, 'servicos'), where('ativo', '==', true)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.nome.localeCompare(b.nome));
}

// Tudo o que a tela de horários precisa para um dia
export async function dadosDoDia(dia) {
  const ini = Timestamp.fromDate(dataLocal(dia, '00:00'));
  const fim = Timestamp.fromDate(dataLocal(somarDias(dia, 1), '00:00'));
  const noDia = (col) => getDocs(query(collection(db, col), where('inicio', '>=', ini), where('inicio', '<', fim)));

  const [barbeiro, slots, extras, bloqueios] = await Promise.all([
    getDoc(doc(db, 'barbeiros', BARBEIRO_ID)),
    noDia('slots'),
    noDia('horariosExtras'),
    // Bloqueio pode começar no dia anterior (ex.: férias), então lê os que terminam depois do início do dia
    getDocs(query(collection(db, 'bloqueios'), where('fim', '>', ini))),
  ]);
  const comDatas = (d) => ({ ...d.data(), inicio: d.data().inicio.toDate(), fim: d.data().fim.toDate() });
  return {
    barbeiro: barbeiro.data() ?? { horarios: {} },
    ocupadosMs: slots.docs.filter((d) => d.data().barbeiroId === BARBEIRO_ID).map((d) => d.data().inicio.toMillis()),
    extras: extras.docs.map(comDatas),
    bloqueios: bloqueios.docs.filter((d) => d.data().barbeiroId === BARBEIRO_ID).map(comDatas),
  };
}

export async function agendar(cliente, servico, inicio) {
  const inicioMs = inicio.getTime();
  const fimMs = inicioMs + servico.duracaoMin * 60 * 1000;
  const lote = writeBatch(db);
  const agRef = doc(collection(db, 'agendamentos'));
  lote.set(agRef, {
    clienteUid: cliente.uid,
    clienteNome: cliente.nome,
    clienteTelefone: cliente.telefone,
    barbeiroId: BARBEIRO_ID,
    servicoId: servico.id,
    servicoNome: servico.nome,
    duracaoMin: servico.duracaoMin,
    preco: servico.preco,
    inicio: Timestamp.fromMillis(inicioMs),
    fim: Timestamp.fromMillis(fimMs),
    status: 'Agendado',
    criadoEm: Timestamp.now(),
  });
  for (let ms = inicioMs; ms < fimMs; ms += BLOCO_MS) {
    lote.set(doc(db, 'slots', slotId(BARBEIRO_ID, ms)), {
      barbeiroId: BARBEIRO_ID,
      inicio: Timestamp.fromMillis(ms),
      clienteUid: cliente.uid,
      agendamentoId: agRef.id,
    });
  }
  await lote.commit(); // falha por inteiro se algum slot já existe
}

export async function meusAgendamentos(uid) {
  const snap = await getDocs(query(collection(db, 'agendamentos'), where('clienteUid', '==', uid), orderBy('inicio')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), inicio: d.data().inicio.toDate(), fim: d.data().fim.toDate() }));
}

export async function cancelar(ag) {
  const lote = writeBatch(db);
  lote.update(doc(db, 'agendamentos', ag.id), { status: 'Cancelado', canceladoPor: 'cliente' });
  for (let ms = ag.inicio.getTime(); ms < ag.fim.getTime(); ms += BLOCO_MS) {
    lote.delete(doc(db, 'slots', slotId(ag.barbeiroId, ms)));
  }
  await lote.commit();
}
