// Cálculo dos horários livres (seção 10 do guia). Funções puras, sem Firebase.
import { BLOCO_MIN, PARAMETROS, FUSO, FUSO_OFFSET } from './config.js';

const MIN_MS = 60 * 1000;
const BLOCO_MS = BLOCO_MIN * MIN_MS;
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

// '2026-11-03' + '09:00' -> Date no horário de São Paulo
export function dataLocal(diaISO, hhmm) {
  return new Date(`${diaISO}T${hhmm}:00${FUSO_OFFSET}`);
}

export function diaISO(data) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(data);
}

export function diaDaSemana(dia) {
  return DIAS[dataLocal(dia, '12:00').getUTCDay()];
}

export function somarDias(dia, n) {
  const d = dataLocal(dia, '12:00');
  d.setUTCDate(d.getUTCDate() + n);
  return diaISO(d);
}

export function horaTexto(data) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).format(data);
}

export function dataTexto(data, opcoes = { weekday: 'long', day: '2-digit', month: 'long' }) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, ...opcoes }).format(data);
}

export function limiteAntecedencia(agora) {
  return new Date(agora.getTime() + PARAMETROS.antecedenciaMin * MIN_MS);
}

// Devolve os horários de início para um serviço num dia:
//   { inicio: Date, situacao: 'livre' | 'contato' }
// 'contato' = horário livre, mas a menos de 3h30 de agora: só pelo WhatsApp.
export function calcularHorarios({ dia, barbeiro, extras = [], bloqueios = [], ocupadosMs, duracaoMin, agora = new Date() }) {
  const blocos = new Set();

  // 1 e 2. Blocos de 30 min do expediente normal
  for (const p of barbeiro.horarios?.[diaDaSemana(dia)] ?? []) {
    adicionarBlocos(blocos, dataLocal(dia, p.inicio).getTime(), dataLocal(dia, p.fim).getTime());
  }

  // Horários extras abertos pelo dono para este dia
  const iniDia = dataLocal(dia, '00:00').getTime();
  const fimDia = iniDia + 24 * 60 * MIN_MS;
  for (const e of extras) {
    adicionarBlocos(blocos, Math.max(e.inicio.getTime(), iniDia), Math.min(e.fim.getTime(), fimDia));
  }

  // 3. Tira os bloqueios (folgas)
  for (const b of bloqueios) {
    for (const ms of [...blocos]) {
      if (ms < b.fim.getTime() && ms + BLOCO_MS > b.inicio.getTime()) blocos.delete(ms);
    }
  }

  // 4. Tira os blocos já ocupados
  for (const ms of ocupadosMs) blocos.delete(ms);

  // 5 e 6. Precisa de todos os blocos seguidos livres e não pode ter passado
  const precisa = Math.ceil(duracaoMin / BLOCO_MIN);
  const limite = limiteAntecedencia(agora).getTime();
  const horarios = [];
  for (const ms of [...blocos].sort((a, b) => a - b)) {
    if (ms <= agora.getTime()) continue;
    let cabe = true;
    for (let i = 1; i < precisa; i++) {
      if (!blocos.has(ms + i * BLOCO_MS)) { cabe = false; break; }
    }
    if (!cabe) continue;
    horarios.push({ inicio: new Date(ms), situacao: ms >= limite ? 'livre' : 'contato' });
  }
  return horarios;
}

// Horário de funcionamento em texto, juntando dias seguidos iguais:
// [{ dias: 'Seg a Sex', horas: '9h às 12h · 14h às 18h' }, { dias: 'Dom', horas: 'Fechado' }]
export function textoHorarios(horarios = {}) {
  const ordem = [['seg', 'Seg'], ['ter', 'Ter'], ['qua', 'Qua'], ['qui', 'Qui'], ['sex', 'Sex'], ['sab', 'Sáb'], ['dom', 'Dom']];
  const hora = (hhmm) => {
    const [h, m] = hhmm.split(':');
    return `${Number(h)}h${m === '00' ? '' : m}`;
  };
  const linhas = [];
  for (const [k, nome] of ordem) {
    const p = horarios[k] ?? [];
    const horas = p.length ? p.map((x) => `${hora(x.inicio)} às ${hora(x.fim)}`).join(' · ') : 'Fechado';
    const ultima = linhas.at(-1);
    if (ultima && ultima.horas === horas) { ultima.fim = nome; ultima.qtd += 1; }
    else linhas.push({ inicio: nome, fim: null, qtd: 1, horas });
  }
  const dias = (l) => (l.qtd === 1 ? l.inicio : `${l.inicio} ${l.qtd === 2 ? 'e' : 'a'} ${l.fim}`);
  return linhas.map((l) => ({ dias: dias(l), horas: l.horas }));
}

// Dia bloqueado: os bloqueios cobrem todo o horário aberto do dia (ou o dia inteiro,
// se ele não tiver horário aberto). Aí nem o dono nem o cliente agendam nesse dia.
export function diaBloqueado({ dia, barbeiro, extras = [], bloqueios = [] }) {
  const iniDia = dataLocal(dia, '00:00').getTime();
  const fimDia = iniDia + 24 * 60 * MIN_MS;
  const doDia = bloqueios.filter((b) => b.inicio.getTime() < fimDia && b.fim.getTime() > iniDia);
  if (!doDia.length) return false;
  const blocos = new Set();
  for (const p of barbeiro?.horarios?.[diaDaSemana(dia)] ?? []) {
    adicionarBlocos(blocos, dataLocal(dia, p.inicio).getTime(), dataLocal(dia, p.fim).getTime());
  }
  for (const e of extras) adicionarBlocos(blocos, Math.max(e.inicio.getTime(), iniDia), Math.min(e.fim.getTime(), fimDia));
  if (!blocos.size) adicionarBlocos(blocos, iniDia, fimDia);
  return [...blocos].every((ms) => doDia.some((b) => b.inicio.getTime() <= ms && b.fim.getTime() >= ms + BLOCO_MS));
}

function adicionarBlocos(blocos, inicioMs, fimMs) {
  for (let ms = inicioMs; ms + BLOCO_MS <= fimMs; ms += BLOCO_MS) blocos.add(ms);
}
