// Coloca dados de exemplo no Firebase de TESTE (emulador), para testar o site no computador.
// Uso: com "npm run emulador" aberto em outro terminal, rode "npm run emulador:dados".
// Nunca roda no Firebase de verdade: só fala com 127.0.0.1.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';

const PROJETO = 'demo-genesis';
const DONO = { email: 'dono@barbearia.test', senha: 'dono123', nome: 'Dono da Barbearia' };

// Cria a conta no emulador do login (ou reaproveita, se já existir)
async function contaDono() {
  const url = (acao) => `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:${acao}?key=teste`;
  const corpo = JSON.stringify({ email: DONO.email, password: DONO.senha, displayName: DONO.nome, returnSecureToken: true });
  let r = await fetch(url('signUp'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo });
  if (!r.ok) r = await fetch(url('signInWithPassword'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo });
  const j = await r.json();
  if (!j.localId) throw new Error('Não consegui criar a conta do dono. O emulador está aberto? ' + JSON.stringify(j));
  return j.localId;
}

const EXPEDIENTE = [{ inicio: '09:00', fim: '12:00' }, { inicio: '14:00', fim: '18:00' }];

const env = await initializeTestEnvironment({
  projectId: PROJETO,
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});
const uid = await contaDono();
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'donos', uid), {});
  await setDoc(doc(db, 'usuarios', uid), { nome: DONO.nome, telefone: '', email: DONO.email });
  await setDoc(doc(db, 'barbeiros/b01'), {
    nome: 'Barbeiro', ativo: true,
    horarios: { seg: EXPEDIENTE, ter: EXPEDIENTE, qua: EXPEDIENTE, qui: EXPEDIENTE, sex: EXPEDIENTE, sab: EXPEDIENTE },
  });
  await setDoc(doc(db, 'servicos/barba'), { nome: 'Barba', duracaoMin: 30, preco: 45, ativo: true });
  await setDoc(doc(db, 'servicos/cabelo'), { nome: 'Cabelo', duracaoMin: 30, preco: 45, ativo: true });
  await setDoc(doc(db, 'servicos/combo'), { nome: 'Combo Barba + Cabelo', duracaoMin: 60, preco: 90, ativo: true });
  await setDoc(doc(db, 'servicos/penteado'), { nome: 'Penteado', duracaoMin: 30, preco: 15, ativo: true });
  await setDoc(doc(db, 'produtos/pomada'), { nome: 'Pomada modeladora', preco: 35, estoque: 6, estoqueMinimo: 2, ativo: true });
  await setDoc(doc(db, 'produtos/oleo'), { nome: 'Óleo para barba', preco: 30, estoque: 2, estoqueMinimo: 2, ativo: true });
  // Clientes de exemplo (nomes inventados)
  for (const [id, nome, telefone, aniversario, observacao = ''] of [
    ['c1', 'Carlos Teste', '(35) 99111-0001', '', 'Prefere degradê baixo'],
    ['c2', 'Marcos Exemplo', '(35) 99111-0002', '1990-' + new Date().toISOString().slice(5, 10)],
    ['c3', 'José da Silva', '', ''],
  ]) await setDoc(doc(db, 'clientes', id), { nome, telefone, aniversario, observacao, origem: 'painel', criadoEm: new Date() });
});
await env.cleanup();
console.log(`Pronto! Dono: ${DONO.email} / ${DONO.senha}`);
