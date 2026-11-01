// Peças usadas por todas as telas do painel do dono: abas, textos de data e
// mensagens prontas de WhatsApp para o cliente.
import { BARBEARIA } from './config.js';
import { diaISO, somarDias, horaTexto, dataTexto } from './agenda.js';
import { linkWhats, numeroWhats, icone } from './ui.js';

// Barra de navegação do painel (embaixo no celular, onde o dedo alcança), com o "+"
// de marcar horário no meio. O resto das telas fica dentro de "Mais".
const DENTRO_DO_MAIS = ['#/painel/mais', '#/painel/resumo', '#/painel/fiado', '#/painel/produtos', '#/painel/servicos', '#/painel/horarios'];
export function abas(atual, linkMarcar = '#/painel/marcar') {
  const marcada = DENTRO_DO_MAIS.includes(atual) ? '#/painel/mais' : atual;
  const item = (h, ico, t) => `<a href="${h}" class="${h === marcada ? 'atual' : ''}"${h === marcada ? ' aria-current="page"' : ''}>${icone(ico)}<span>${t}</span></a>`;
  return `
    <nav class="abas" aria-label="Menu do painel">
      ${item('#/painel', 'calendario', 'Agenda')}
      ${item('#/painel/clientes', 'pessoas', 'Clientes')}
      <a href="${linkMarcar}" class="abas-marcar" aria-label="Marcar horário">${icone('mais')}<span>Marcar</span></a>
      ${item('#/painel/caixa', 'dinheiro', 'Caixa')}
      ${item('#/painel/mais', 'menu', 'Mais')}
    </nav>`;
}

export const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const primeiroNome = (nome) => String(nome ?? '').trim().split(/\s+/)[0] ?? '';
export const iniciais = (nome) => String(nome ?? '').trim().split(/\s+/).slice(0, 2).map((p) => p[0] ?? '').join('').toUpperCase();

// Para buscar sem se importar com acento e maiúscula: "José" acha "jose"
export const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// "hoje", "amanhã" ou "sexta, 07/11"
export function quandoTexto(data) {
  const dia = diaISO(data);
  const hoje = diaISO(new Date());
  if (dia === hoje) return 'hoje';
  if (dia === somarDias(hoje, 1)) return 'amanhã';
  return dataTexto(data, { weekday: 'long', day: '2-digit', month: '2-digit' }).replace('-feira', '');
}

// Links de WhatsApp com mensagem pronta para o cliente
const whats = (ag, texto) => (ag.clienteTelefone ? linkWhats(texto, numeroWhats(ag.clienteTelefone)) : null);

export const zapLembrete = (ag) => whats(ag,
  `Olá, ${primeiroNome(ag.clienteNome)}! Aqui é da ${BARBEARIA.nome} 💈 Passando para lembrar do seu horário de ${ag.servicoNome} ${quandoTexto(ag.inicio)} às ${horaTexto(ag.inicio)}. Te esperamos! Se não puder vir, é só avisar por aqui.`);

export const zapMarcado = (ag) => whats(ag,
  `Olá, ${primeiroNome(ag.clienteNome)}! Seu horário de ${ag.servicoNome} está marcado para ${quandoTexto(ag.inicio)} às ${horaTexto(ag.inicio)} na ${BARBEARIA.nome}. Endereço: ${BARBEARIA.endereco}. Até lá!`);

export const zapCancelado = (ag, motivo = '') => whats(ag,
  `Olá, ${primeiroNome(ag.clienteNome)}! Precisei cancelar seu horário de ${ag.servicoNome} ${quandoTexto(ag.inicio)} às ${horaTexto(ag.inicio)}.${motivo ? ` Motivo: ${motivo}.` : ''} Me chama aqui que a gente remarca!`);

export const zapConversa = (cliente) => (cliente.telefone
  ? linkWhats(`Olá, ${primeiroNome(cliente.nome)}! Aqui é da ${BARBEARIA.nome}. `, numeroWhats(cliente.telefone))
  : null);
