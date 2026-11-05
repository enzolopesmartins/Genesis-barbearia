// Escolha de dia e horário livre. Usado no novo agendamento, no remarcar do cliente
// e no remarcar do painel.
import { BARBEARIA, BLOCO_MIN, PARAMETROS } from './config.js';
import {
  calcularHorarios, diaISO, somarDias, dataLocal, horaTexto, dataTexto, limiteAntecedencia, diaBloqueado,
} from './agenda.js';
import { esc, linkWhats, antecedenciaTexto, marcar, icone } from './ui.js';
import * as dados from './dados.js';

const BLOCO_MS = BLOCO_MIN * 60 * 1000;

// opcoes:
//   duracaoMin   duração do serviço
//   servicoNome  para a mensagem do WhatsApp
//   dono         o dono não tem limite de antecedência e vê mais dias
//   ignorar      agendamento sendo remarcado: os horários dele contam como livres
//   numero       prefixo dos títulos (ex.: 2 -> "2. Dia", "3. Horário")
//   onEscolher(Date | null)
export function seletorHorario(el, opcoes) {
  const { duracaoMin, servicoNome, dono = false, ignorar = null, numero = 1, onEscolher } = opcoes;
  const hoje = diaISO(new Date());
  const qtd = dono ? 60 : PARAMETROS.diasAFrente;
  const dias = Array.from({ length: qtd }, (_, i) => somarDias(hoje, i));
  let diaEscolhido = opcoes.dia ?? null;

  el.innerHTML = `
    <h2>${numero}. Dia</h2>
    <div class="dias">${dias.map((d) => {
      const data = dataLocal(d, '12:00');
      return `<button type="button" class="dia ${d === diaEscolhido ? 'selecionada' : ''}" data-dia="${d}">
        <span class="sem">${d === hoje ? 'hoje' : dataTexto(data, { weekday: 'short' }).replace('.', '')}</span>
        <span class="num">${dataTexto(data, { day: '2-digit' })}</span>
        <span class="sem">${dataTexto(data, { month: 'short' }).replace('.', '')}</span>
      </button>`;
    }).join('')}</div>
    <div class="passo-hora"></div>`;
  marcarDiasBloqueados(el.querySelector('.dias'));

  const elHora = el.querySelector('.passo-hora');
  el.querySelectorAll('.dia').forEach((b) => b.addEventListener('click', () => {
    diaEscolhido = b.dataset.dia;
    marcar(el.querySelector('.dias'), b);
    onEscolher(null);
    carregarHoras();
  }));

  async function carregarHoras() {
    const dia = diaEscolhido;
    elHora.innerHTML = `<h2>${numero + 1}. Horário</h2><p class="carregando">Buscando horários livres…</p>`;
    let horarios;
    let bloqueado = false;
    try {
      const d = await dados.dadosDoDia(dia);
      bloqueado = diaBloqueado({ ...d, dia });
      let ocupados = d.ocupadosMs;
      if (ignorar) {
        const meus = new Set();
        for (let ms = ignorar.inicio.getTime(); ms < ignorar.fim.getTime(); ms += BLOCO_MS) meus.add(ms);
        ocupados = ocupados.filter((ms) => !meus.has(ms));
      }
      horarios = calcularHorarios({ ...d, dia, duracaoMin, ocupadosMs: ocupados });
    } catch (e) {
      console.error(e);
      elHora.innerHTML = `<h2>${numero + 1}. Horário</h2><p class="erro">Não foi possível carregar os horários. Tente de novo.</p>`;
      return;
    }
    if (dia !== diaEscolhido) return; // já trocou de dia
    if (bloqueado) {
      elHora.innerHTML = `<h2>${numero + 1}. Horário</h2>${avisoDiaBloqueado(dono)}`;
      return;
    }

    if (ignorar) horarios = horarios.filter((h) => h.inicio.getTime() !== ignorar.inicio.getTime());
    const livres = horarios.filter((h) => dono || h.situacao === 'livre');
    const emCima = dono ? [] : horarios.filter((h) => h.situacao === 'contato');

    elHora.innerHTML = `
      <h2>${numero + 1}. Horário</h2>
      ${livres.length
        ? `<div class="horas">${livres.map((h) => `<button type="button" class="hora" data-ms="${h.inicio.getTime()}">${horaTexto(h.inicio)}</button>`).join('')}</div>`
        : `<p class="vazio">${emCima.length ? 'Não há mais horários para agendar pelo site neste dia.' : 'Nenhum horário livre neste dia. Tente outra data.'}</p>`}
      ${emCima.length ? blocoContato(servicoNome, emCima) : ''}`;

    elHora.querySelectorAll('.hora').forEach((b) => b.addEventListener('click', () => {
      marcar(elHora, b);
      onEscolher(new Date(Number(b.dataset.ms)));
    }));
    elHora.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (diaEscolhido) carregarHoras();
  return { recarregar: () => diaEscolhido && carregarHoras() };
}

// Aviso no lugar dos horários quando o dia todo está bloqueado (folga, férias)
export function avisoDiaBloqueado(dono) {
  return `
    <div class="aviso-bloqueado">
      ${icone('cadeado')}
      <p><strong>A agenda deste dia está bloqueada.</strong><br>
      ${dono ? 'Para agendar, desbloqueie o dia na agenda ou escolha outra data.' : 'Escolha outra data.'}</p>
    </div>`;
}

// Põe um cadeado, na fileira de dias, nos dias que estão todo bloqueados
export async function marcarDiasBloqueados(elDias) {
  let barbeiro;
  let bloqueios;
  let extras;
  try {
    [barbeiro, bloqueios, extras] = await Promise.all([dados.getBarbeiro(), dados.listarBloqueios(), dados.listarExtras()]);
  } catch (e) {
    console.warn('dias bloqueados:', e);
    return;
  }
  if (!bloqueios.length) return;
  elDias.querySelectorAll('[data-dia]').forEach((b) => {
    if (!diaBloqueado({ dia: b.dataset.dia, barbeiro, extras, bloqueios })) return;
    b.classList.add('bloqueado');
    b.title = 'Dia bloqueado';
  });
}

// Horários a menos de 3h30: só falando direto com o dono
function blocoContato(servicoNome, emCima) {
  const limite = limiteAntecedencia(new Date());
  const horas = emCima.map((h) => horaTexto(h.inicio)).join(', ');
  const texto = `Olá! Queria marcar ${servicoNome} no dia ${dataTexto(emCima[0].inicio, { day: '2-digit', month: '2-digit' })}. Tem horário? (vi livre: ${horas})`;
  return `
    <div class="contato">
      <p><strong>Precisa para antes das ${horaTexto(limite)}?</strong><br>
      Pelo site, os horários são marcados com pelo menos ${antecedenciaTexto()} de antecedência.
      Para ${emCima.length === 1 ? 'o horário' : 'os horários'} ${esc(horas)}, fale direto com ${esc(BARBEARIA.nomeDono)}.</p>
      <a class="btn whats" href="${linkWhats(texto)}" target="_blank" rel="noopener">Chamar no WhatsApp</a>
    </div>`;
}
