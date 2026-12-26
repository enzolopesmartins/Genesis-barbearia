// Testes das regras de segurança do Firestore (seção 13 do guia).
// Rodam no Firebase de teste local: npm run testar:regras
import { test, before, beforeEach, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc, collection, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  query, where, writeBatch, Timestamp,
} from 'firebase/firestore';

const BLOCO = 30 * 60 * 1000;
const B = 'b01';
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-genesis',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
after(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'donos/dono'), {});
    await setDoc(doc(db, 'servicos/barba'), { nome: 'Barba', duracaoMin: 30, preco: 40, ativo: true });
    await setDoc(doc(db, 'servicos/combo'), { nome: 'Barba + Cabelo', duracaoMin: 60, preco: 70, ativo: true });
    await setDoc(doc(db, `barbeiros/${B}`), { nome: 'Pai', ativo: true, horarios: {} });
  });
});

const ana = () => env.authenticatedContext('ana').firestore();
const beto = () => env.authenticatedContext('beto').firestore();
const dono = () => env.authenticatedContext('dono').firestore();
const SERV = {
  barba: { id: 'barba', nome: 'Barba', duracaoMin: 30, preco: 40 },
  combo: { id: 'combo', nome: 'Barba + Cabelo', duracaoMin: 60, preco: 70 },
};

// Um horário redondo (bloco de 30 min) daqui a "horas" horas
function daqui(horas) {
  return Math.ceil((Date.now() + horas * 3600 * 1000) / BLOCO) * BLOCO;
}

// Mesmo lote que o site grava (src/dados-firebase.js)
function lotar(db, uid, servico, inicioMs, { pularSlots = new Set(), lote = writeBatch(db), extra = {} } = {}) {
  const fimMs = inicioMs + servico.duracaoMin * 60 * 1000;
  const ref = doc(collection(db, 'agendamentos'));
  lote.set(ref, {
    clienteUid: uid, clienteNome: uid, clienteTelefone: '11999999999', barbeiroId: B,
    servicoId: servico.id, servicoNome: servico.nome, duracaoMin: servico.duracaoMin, preco: servico.preco,
    inicio: Timestamp.fromMillis(inicioMs), fim: Timestamp.fromMillis(fimMs),
    status: 'Agendado', criadoEm: Timestamp.now(), ...extra,
  });
  for (let ms = inicioMs; ms < fimMs; ms += BLOCO) {
    if (pularSlots.has(ms)) continue;
    lote.set(doc(db, 'slots', `${B}_${ms}`), { barbeiroId: B, inicio: Timestamp.fromMillis(ms), clienteUid: uid, agendamentoId: ref.id });
  }
  return { lote, id: ref.id, inicioMs, fimMs };
}

function loteCancelar(db, ag, quem, manter = new Set(), lote = writeBatch(db)) {
  lote.update(doc(db, 'agendamentos', ag.id), { status: 'Cancelado', canceladoPor: quem });
  for (let ms = ag.inicioMs; ms < ag.fimMs; ms += BLOCO) {
    if (!manter.has(ms)) lote.delete(doc(db, 'slots', `${B}_${ms}`));
  }
  return lote;
}

async function anaAgenda(servico = SERV.barba, horas = 5) {
  const ag = lotar(ana(), 'ana', servico, daqui(horas));
  await assertSucceeds(ag.lote.commit());
  return ag;
}

// ---------- antecedência de 3h30 ----------

test('cliente agenda com mais de 3h30 de antecedência', async () => {
  await anaAgenda(SERV.barba, 4);
});

test('cliente NÃO agenda com menos de 3h30 de antecedência', async () => {
  await assertFails(lotar(ana(), 'ana', SERV.barba, daqui(3)).lote.commit());
});

test('cliente NÃO agenda no passado', async () => {
  await assertFails(lotar(ana(), 'ana', SERV.barba, daqui(-2)).lote.commit());
});

test('dono pode marcar em cima da hora (remarcar sem limite)', async () => {
  await assertSucceeds(lotar(dono(), 'ana', SERV.barba, daqui(1)).lote.commit());
});

// ---------- horário duplicado ----------

test('dois clientes no mesmo horário: só o primeiro consegue', async () => {
  const ms = daqui(6);
  await assertSucceeds(lotar(ana(), 'ana', SERV.barba, ms).lote.commit());
  await assertFails(lotar(beto(), 'beto', SERV.barba, ms).lote.commit());
});

test('serviço de 1h não entra onde só há 30 min livres', async () => {
  const ms = daqui(6);
  await assertSucceeds(lotar(beto(), 'beto', SERV.barba, ms + BLOCO).lote.commit());
  await assertFails(lotar(ana(), 'ana', SERV.combo, ms).lote.commit());
});

test('agendamento sem os slots é recusado', async () => {
  const db = ana();
  const lote = writeBatch(db);
  const ms = daqui(6);
  lote.set(doc(collection(db, 'agendamentos')), {
    clienteUid: 'ana', barbeiroId: B, servicoId: 'barba', servicoNome: 'Barba', duracaoMin: 30, preco: 40,
    inicio: Timestamp.fromMillis(ms), fim: Timestamp.fromMillis(ms + BLOCO), status: 'Agendado',
  });
  await assertFails(lote.commit());
});

test('serviço de 1h com só um dos dois slots é recusado', async () => {
  const ms = daqui(6);
  await assertFails(lotar(ana(), 'ana', SERV.combo, ms, { pularSlots: new Set([ms + BLOCO]) }).lote.commit());
});

test('slot sem agendamento é recusado', async () => {
  const ms = daqui(6);
  await assertFails(setDoc(doc(ana(), 'slots', `${B}_${ms}`), {
    barbeiroId: B, inicio: Timestamp.fromMillis(ms), clienteUid: 'ana', agendamentoId: 'nao-existe',
  }));
});

// ---------- preço e serviço ----------

test('cliente que envia preço diferente do cadastrado é recusado', async () => {
  await assertFails(lotar(ana(), 'ana', { ...SERV.barba, preco: 1 }, daqui(6)).lote.commit());
});

test('cliente não agenda serviço desativado', async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'servicos/barba'), { ativo: false }));
  await assertFails(lotar(ana(), 'ana', SERV.barba, daqui(6)).lote.commit());
});

test('cliente não agenda em nome de outra pessoa', async () => {
  await assertFails(lotar(ana(), 'beto', SERV.barba, daqui(6)).lote.commit());
});

// ---------- leitura ----------

test('cliente A não lê o agendamento do cliente B', async () => {
  const ag = await anaAgenda();
  await assertSucceeds(getDoc(doc(ana(), 'agendamentos', ag.id)));
  await assertFails(getDoc(doc(beto(), 'agendamentos', ag.id)));
});

test('"meus agendamentos" só funciona com o filtro do próprio cliente', async () => {
  await anaAgenda();
  await assertSucceeds(getDocs(query(collection(ana(), 'agendamentos'), where('clienteUid', '==', 'ana'))));
  await assertFails(getDocs(collection(ana(), 'agendamentos')));
});

test('dono vê todos os agendamentos', async () => {
  await anaAgenda();
  await assertSucceeds(getDocs(collection(dono(), 'agendamentos')));
});

test('visitante sem login vê serviços e horário de funcionamento, mas não a agenda', async () => {
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDocs(collection(anon, 'servicos')));
  await assertSucceeds(getDoc(doc(anon, `barbeiros/${B}`)));
  await assertFails(setDoc(doc(anon, `barbeiros/${B}`), { horarios: {} }));
  await assertFails(getDocs(collection(anon, 'slots')));
  await assertFails(getDocs(collection(anon, 'agendamentos')));
  await assertFails(getDocs(collection(anon, 'bloqueios')));
});

// ---------- cancelar ----------

test('cliente cancela o próprio horário e ele volta a ficar livre', async () => {
  const ag = await anaAgenda();
  await assertSucceeds(loteCancelar(ana(), ag, 'cliente').commit());
  await assertSucceeds(lotar(beto(), 'beto', SERV.barba, ag.inicioMs).lote.commit());
});

test('cliente não apaga o slot sem cancelar o agendamento', async () => {
  const ag = await anaAgenda();
  await assertFails(deleteDoc(doc(ana(), 'slots', `${B}_${ag.inicioMs}`)));
});

test('cliente não cancela o horário de outra pessoa', async () => {
  const ag = await anaAgenda();
  await assertFails(loteCancelar(beto(), ag, 'cliente').commit());
});

test('cliente não muda preço, horário nem marca como concluído', async () => {
  const ag = await anaAgenda();
  const ref = doc(ana(), 'agendamentos', ag.id);
  await assertFails(updateDoc(ref, { preco: 1 }));
  await assertFails(updateDoc(ref, { inicio: Timestamp.fromMillis(ag.inicioMs + BLOCO) }));
  await assertFails(updateDoc(ref, { status: 'Concluido' }));
  await assertFails(updateDoc(ref, { status: 'Cancelado', canceladoPor: 'dono' }));
});

test('ninguém apaga agendamentos (só cancela)', async () => {
  const ag = await anaAgenda();
  await assertFails(deleteDoc(doc(ana(), 'agendamentos', ag.id)));
  await assertFails(deleteDoc(doc(dono(), 'agendamentos', ag.id)));
});

// ---------- remarcar ----------

test('cliente remarca para outro horário', async () => {
  const ag = await anaAgenda(SERV.barba, 5);
  const db = ana();
  const lote = loteCancelar(db, ag, 'cliente');
  lotar(db, 'ana', SERV.barba, daqui(8), { lote });
  await assertSucceeds(lote.commit());
});

test('cliente remarca 1h para meia hora depois (horários encostados)', async () => {
  const ag = await anaAgenda(SERV.combo, 5);
  const db = ana();
  const novo = ag.inicioMs + BLOCO;
  const emComum = new Set([novo]);
  const lote = loteCancelar(db, ag, 'cliente', emComum);
  lotar(db, 'ana', SERV.combo, novo, { lote, pularSlots: emComum });
  await assertSucceeds(lote.commit());
});

test('cliente NÃO remarca para menos de 3h30', async () => {
  const ag = await anaAgenda(SERV.barba, 5);
  const db = ana();
  const lote = loteCancelar(db, ag, 'cliente');
  lotar(db, 'ana', SERV.barba, daqui(2), { lote });
  await assertFails(lote.commit());
});

test('dono remarca o horário de um cliente e marca concluído/faltou', async () => {
  const ag = await anaAgenda();
  const db = dono();
  const lote = loteCancelar(db, ag, 'dono');
  const novo = lotar(db, 'ana', SERV.barba, daqui(10), { lote });
  await assertSucceeds(lote.commit());
  await assertSucceeds(updateDoc(doc(db, 'agendamentos', novo.id), { status: 'Concluido' }));
  await assertSucceeds(updateDoc(doc(db, 'agendamentos', novo.id), { status: 'Faltou' }));
});

// ---------- cadastros do dono ----------

test('cliente não cria serviço, folga nem horário extra', async () => {
  const db = ana();
  await assertFails(addDoc(collection(db, 'servicos'), { nome: 'X', duracaoMin: 30, preco: 0, ativo: true }));
  await assertFails(addDoc(collection(db, 'bloqueios'), { barbeiroId: B, inicio: Timestamp.now(), fim: Timestamp.now() }));
  await assertFails(addDoc(collection(db, 'horariosExtras'), { barbeiroId: B, inicio: Timestamp.now(), fim: Timestamp.now() }));
  await assertFails(updateDoc(doc(db, `barbeiros/${B}`), { horarios: {} }));
});

test('dono cadastra, edita e desativa serviço', async () => {
  const db = dono();
  const ref = await assertSucceeds(addDoc(collection(db, 'servicos'), { nome: 'Sobrancelha', duracaoMin: 30, preco: 15.5, ativo: true }));
  await assertSucceeds(updateDoc(ref, { nome: 'Sobrancelha', duracaoMin: 30, preco: 20, ativo: false }));
});

test('serviço com preço em texto ou duração fora de 30/60/90 é recusado', async () => {
  const db = dono();
  await assertFails(addDoc(collection(db, 'servicos'), { nome: 'X', duracaoMin: 30, preco: 'R$ 40', ativo: true }));
  await assertFails(addDoc(collection(db, 'servicos'), { nome: 'X', duracaoMin: 45, preco: 40, ativo: true }));
});

test('dono abre horário extra e fecha folga', async () => {
  const db = dono();
  await assertSucceeds(addDoc(collection(db, 'horariosExtras'), { barbeiroId: B, inicio: Timestamp.now(), fim: Timestamp.now(), motivo: '' }));
  const f = await assertSucceeds(addDoc(collection(db, 'bloqueios'), { barbeiroId: B, inicio: Timestamp.now(), fim: Timestamp.now(), motivo: '' }));
  await assertSucceeds(deleteDoc(f));
});

test('ninguém se promove a dono pelo site', async () => {
  await assertFails(setDoc(doc(ana(), 'donos/ana'), {}));
  await assertFails(getDoc(doc(ana(), 'donos/dono')));
  await assertSucceeds(getDoc(doc(ana(), 'donos/ana')));
});

test('cliente só lê e altera o próprio perfil', async () => {
  await assertSucceeds(setDoc(doc(ana(), 'usuarios/ana'), { nome: 'Ana', telefone: '1', email: 'a@a.test' }));
  await assertFails(getDoc(doc(beto(), 'usuarios/ana')));
  await assertFails(setDoc(doc(beto(), 'usuarios/ana'), { nome: 'Hacker' }));
});

// ---------- clientes e clientes fixos ----------

test('cliente do site cria a própria ficha só com nome, telefone e e-mail', async () => {
  await assertSucceeds(setDoc(doc(ana(), 'clientes/ana'), { nome: 'Ana', telefone: '(35) 99999-0000', email: 'a@a.test', origem: 'site', criadoEm: Timestamp.now() }));
  await assertSucceeds(updateDoc(doc(ana(), 'clientes/ana'), { nome: 'Ana Maria' }));
  await assertFails(updateDoc(doc(ana(), 'clientes/ana'), { observacao: 'cliente vip' }));
  await assertFails(setDoc(doc(beto(), 'clientes/beto'), { nome: 'Beto', origem: 'painel' }));
  await assertFails(setDoc(doc(beto(), 'clientes/ana'), { nome: 'Hacker', telefone: '1', email: 'x', origem: 'site', criadoEm: Timestamp.now() }));
});

test('cliente não vê a lista de clientes nem a ficha de outra pessoa', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'clientes/ana'), { nome: 'Ana', telefone: '1' }));
  await assertSucceeds(getDoc(doc(ana(), 'clientes/ana')));
  await assertFails(getDoc(doc(beto(), 'clientes/ana')));
  await assertFails(getDocs(collection(beto(), 'clientes')));
  await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), 'clientes')));
});

test('dono cadastra, edita e lista clientes', async () => {
  const db = dono();
  const ref = await assertSucceeds(addDoc(collection(db, 'clientes'), { nome: 'Cliente do balcão', telefone: '(35) 98888-0000', origem: 'painel' }));
  await assertSucceeds(updateDoc(ref, { aniversario: '1990-05-10', observacao: 'gosta de degradê baixo' }));
  await assertSucceeds(getDocs(collection(db, 'clientes')));
});

test('cliente que trocou o e-mail leva só o e-mail do login para a ficha', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'clientes/ana'), { nome: 'Ana', telefone: '1', email: 'velho@a.test', origem: 'site' }));
  const anaNova = env.authenticatedContext('ana', { email: 'novo@a.test' }).firestore();
  await assertSucceeds(updateDoc(doc(anaNova, 'clientes/ana'), { email: 'novo@a.test' }));
  await assertFails(updateDoc(doc(anaNova, 'clientes/ana'), { email: 'qualquer@x.test' }));
});

test('o e-mail da ficha é só do cliente: o dono não coloca nem muda', async () => {
  const db = dono();
  await assertFails(addDoc(collection(db, 'clientes'), { nome: 'Sem conta', telefone: '1', email: 'x@x.test', origem: 'painel' }));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'clientes/ana'), { nome: 'Ana', telefone: '1', email: 'a@a.test', origem: 'site' }));
  await assertSucceeds(updateDoc(doc(db, 'clientes/ana'), { nome: 'Ana Maria', observacao: 'prefere tesoura' }));
  await assertFails(updateDoc(doc(db, 'clientes/ana'), { email: 'outro@x.test' }));
});

test('dono marca horário para cliente sem conta (sem limite de 3h30)', async () => {
  const db = dono();
  const ag = lotar(db, 'cliente-do-balcao', SERV.barba, daqui(1), { extra: { criadoPor: 'dono', observacao: 'ligou' } });
  await assertSucceeds(ag.lote.commit());
  await assertSucceeds(updateDoc(doc(db, 'agendamentos', ag.id), { confirmado: true, observacao: 'confirmou no zap' }));
});

test('só o dono mexe nos clientes fixos (recorrência)', async () => {
  await assertSucceeds(setDoc(doc(dono(), 'recorrencias/r1'), { clienteId: 'x', ativo: true }));
  await assertFails(getDoc(doc(ana(), 'recorrencias/r1')));
  await assertFails(setDoc(doc(ana(), 'recorrencias/r2'), { clienteId: 'ana', ativo: true }));
});

// ---------- dinheiro e estoque: só o dono ----------

test('cliente não vê nem mexe em produtos, comandas, caixa e movimentos', async () => {
  for (const col of ['produtos', 'comandas', 'caixas', 'movimentos']) {
    await assertFails(getDocs(collection(ana(), col)));
    await assertFails(addDoc(collection(ana(), col), { valor: 1 }));
    await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), col)));
  }
});

test('dono registra comanda, caixa, movimento e produto', async () => {
  const db = dono();
  for (const col of ['produtos', 'comandas', 'caixas', 'movimentos']) {
    await assertSucceeds(addDoc(collection(db, col), { valor: 1 }));
    await assertSucceeds(getDocs(collection(db, col)));
  }
});

// ---------- empresa e parâmetros (Mais > Empresa / Parâmetros) ----------

const CONFIG = 'config/barbearia';
const comParametros = (parametros) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), CONFIG), { parametros }));

test('visitante lê os dados da barbearia; só o dono salva', async () => {
  await assertSucceeds(setDoc(doc(dono(), CONFIG), { empresa: { nome: 'Gênesis', whatsapp: '5535999999999' } }));
  await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), CONFIG)));
  await assertFails(setDoc(doc(ana(), CONFIG), { empresa: { nome: 'Outra' } }));
  await assertFails(setDoc(doc(dono(), 'config/outro'), { empresa: { nome: 'Gênesis' } }));
});

test('dono não salva nome vazio, WhatsApp com letra nem parâmetro fora das opções', async () => {
  await assertFails(setDoc(doc(dono(), CONFIG), { empresa: { nome: '' } }));
  await assertFails(setDoc(doc(dono(), CONFIG), { empresa: { nome: 'G', whatsapp: 'abc' } }));
  await assertFails(setDoc(doc(dono(), CONFIG), { parametros: { antecedenciaMin: 5 } }));
  await assertFails(setDoc(doc(dono(), CONFIG), { parametros: { diasAFrente: 365 } }));
  await assertFails(setDoc(doc(dono(), CONFIG), { outraCoisa: 1 }));
  await assertSucceeds(setDoc(doc(dono(), CONFIG), { parametros: { antecedenciaMin: 60, cancelarAteMin: 120, diasAFrente: 30 } }));
});

test('com antecedência de 1h, cliente agenda para daqui a 2h', async () => {
  await assertFails(lotar(ana(), 'ana', SERV.barba, daqui(2)).lote.commit());
  await comParametros({ antecedenciaMin: 60 });
  await assertSucceeds(lotar(ana(), 'ana', SERV.barba, daqui(2)).lote.commit());
});

test('com prazo de 6h para cancelar, cliente não cancela 5h antes; o dono cancela', async () => {
  const ag = await anaAgenda(SERV.barba, 5);
  await comParametros({ cancelarAteMin: 360 });
  await assertFails(loteCancelar(ana(), ag, 'cliente').commit());
  await assertSucceeds(loteCancelar(dono(), ag, 'dono').commit());
});

test('com prazo de 1h para cancelar, cliente cancela 5h antes', async () => {
  const ag = await anaAgenda(SERV.barba, 5);
  await comParametros({ cancelarAteMin: 60 });
  await assertSucceeds(loteCancelar(ana(), ag, 'cliente').commit());
});

// ---------- Gênesis Afiações: só o dono ----------

test('cliente e visitante não leem nem gravam nada das afiações', async () => {
  for (const col of ['afiacaoClientes', 'afiacaoServicos', 'afiacaoPedidos']) {
    await assertFails(getDocs(collection(ana(), col)));
    await assertFails(addDoc(collection(ana(), col), { nome: 'x' }));
    await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), col)));
  }
});

test('dono grava as afiações e só não apaga serviço', async () => {
  const db = dono();
  for (const col of ['afiacaoClientes', 'afiacaoServicos', 'afiacaoPedidos']) {
    const ref = await assertSucceeds(addDoc(collection(db, col), { nome: 'x' }));
    await assertSucceeds(updateDoc(ref, { nome: 'y' }));
    if (col === 'afiacaoServicos') await assertFails(deleteDoc(ref));
    else await assertSucceeds(deleteDoc(ref));
  }
  for (const col of ['afiacaoClientes', 'afiacaoPedidos']) {
    const ref = await addDoc(collection(db, col), { nome: 'x' });
    await assertFails(deleteDoc(doc(ana(), col, ref.id)));
  }
});
