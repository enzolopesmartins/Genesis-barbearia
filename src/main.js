// Rotas do site. Visitante vê a página inicial (vitrine); depois do login, quem está
// em "donos" vai para o painel e os demais para a área do cliente (seção 9 do guia).
import './style.css';
import './visual.css';
import { BARBEARIA, FOTOS } from './config.js';
import { textoHorarios } from './agenda.js';
import { esc, linkWhats, limparTela, guardarDestino, pegarDestino, icone } from './ui.js';
import { telaVitrine } from './vitrine.js';
import * as cliente from './cliente.js';
import * as painel from './painel.js';
import * as marcar from './painel-marcar.js';
import * as clientesPainel from './painel-clientes.js';
import * as caixaPainel from './painel-caixa.js';
import * as vendaPainel from './painel-venda.js';
import * as maisPainel from './painel-mais.js';
import * as afiacoes from './painel-afiacoes.js';
import * as dados from './dados.js';
import { iniciarAtualizacao } from './atualizacao.js';

let usuario = null;
let usuarioCarregado = false;

const PUBLICAS = {
  '#/': telaVitrine,
  '#/entrar': cliente.telaEntrar,
  '#/criar-conta': cliente.telaCriarConta,
  '#/recuperar': cliente.telaRecuperar,
};
const SEMPRE = {
  '#/privacidade': cliente.telaPrivacidade,
};
const DO_CLIENTE = {
  '#/': cliente.telaInicio,
  '#/novo': cliente.telaNovo,
  '#/novo/': cliente.telaNovo,
  '#/perfil': cliente.telaPerfil,
  '#/remarcar/': cliente.telaRemarcar,
};
const DO_DONO = {
  '#/painel': painel.telaAgenda,
  '#/painel/atendimento/': painel.telaAtendimento,
  '#/painel/marcar': marcar.telaMarcar,
  '#/painel/marcar/': marcar.telaMarcar,
  '#/painel/clientes': clientesPainel.telaClientes,
  '#/painel/cliente/': clientesPainel.telaCliente,
  '#/painel/receber/': caixaPainel.telaReceber,
  '#/painel/venda': vendaPainel.telaVenda,
  '#/painel/caixa': caixaPainel.telaCaixa,
  '#/painel/comandas': caixaPainel.telaComandas,
  '#/painel/comandas/': caixaPainel.telaComandas,
  '#/painel/produtos': caixaPainel.telaProdutos,
  '#/painel/resumo': caixaPainel.telaResumo,
  '#/painel/mais': maisPainel.telaMais,
  '#/painel/empresa': maisPainel.telaEmpresa,
  '#/painel/cadastros': maisPainel.telaCadastros,
  '#/painel/financeiro': maisPainel.telaFinanceiro,
  '#/painel/parametros': maisPainel.telaParametros,
  '#/painel/aniversariantes': maisPainel.telaAniversariantes,
  '#/painel/divulgacao': maisPainel.telaDivulgacao,
  '#/painel/links': maisPainel.telaLinks,
  '#/painel/afiacoes': afiacoes.telaAfiacoes,
  '#/painel/afiacoes/': afiacoes.telaAfiacoes,
  '#/painel/servicos': painel.telaServicos,
  '#/painel/horarios': painel.telaHorarios,
  '#/painel/bloquear': painel.telaBloquear,
  '#/painel/bloquear/': painel.telaBloquear,
  '#/painel/remarcar/': painel.telaRemarcar,
};

// Rotas que terminam em "/" recebem o resto do endereço como parâmetro (ex.: o ID)
function achar(tabela, hash) {
  if (tabela[hash]) return [tabela[hash], null];
  const prefixo = Object.keys(tabela).find((r) => r.endsWith('/') && r.length > 2 && hash.startsWith(r));
  return prefixo ? [tabela[prefixo], decodeURIComponent(hash.slice(prefixo.length))] : [null, null];
}

function render() {
  if (!usuarioCarregado) return;
  limparTela();
  const hash = location.hash || '#/';
  const inicio = usuario?.dono ? '#/painel' : '#/';

  let [tela, param] = achar(SEMPRE, hash);
  if (!tela && !usuario) {
    [tela, param] = achar(PUBLICAS, hash);
    if (!tela) {
      // Página da área do cliente sem login: entra primeiro e depois volta para ela
      if (achar(DO_CLIENTE, hash)[0]) {
        guardarDestino(hash);
        return trocar('#/entrar');
      }
      return trocar('#/');
    }
  }
  if (!tela && usuario) {
    // Cliente que digita /painel volta para a área dele, sem mensagem (seção 8.2)
    [tela, param] = achar(usuario.dono ? DO_DONO : DO_CLIENTE, hash);
    if (!tela) return trocar(inicio);
  }
  // Entrou com Google e ainda não tem telefone: primeiro completa o perfil
  if (usuario && !usuario.dono && !usuario.telefone && tela !== cliente.telaPerfil && !achar(SEMPRE, hash)[0]) {
    return trocar('#/perfil');
  }

  const vitrine = tela === telaVitrine;
  const areaCliente = Boolean(usuario && !usuario.dono);
  document.body.classList.toggle('modo-painel', Boolean(usuario?.dono));
  document.body.classList.toggle('modo-cliente', areaCliente);
  document.body.classList.toggle('modo-vitrine', vitrine);
  document.getElementById('marca').href = inicio;
  document.getElementById('menu').innerHTML = menu(hash);
  abasDoCliente(areaCliente ? hash : null);
  document.getElementById('btn-sair')?.addEventListener('click', () => dados.sair());
  window.scrollTo(0, 0);
  tela(usuario, param);
}

function menu(hash) {
  if (!usuario) {
    return ['#/entrar', '#/criar-conta', '#/recuperar'].includes(hash) ? '' : '<a class="btn-topo" href="#/entrar">Entrar</a>';
  }
  // Dono e cliente: só o "Sair" em cima; o resto fica na barra de baixo
  return '<button class="link" id="btn-sair">Sair</button>';
}

// Barra embaixo da área do cliente (igual à do painel), com o "Agendar" no meio.
// Fica fora do <main> para não sumir quando a tela se redesenha.
function abasDoCliente(hash) {
  let nav = document.getElementById('abas-cliente');
  if (hash === null) { nav?.remove(); return; }
  if (!nav) {
    nav = document.createElement('nav');
    nav.id = 'abas-cliente';
    nav.className = 'abas abas-cliente';
    nav.setAttribute('aria-label', 'Menu');
    document.body.append(nav);
  }
  const atual = hash.startsWith('#/novo') ? '#/novo' : hash.startsWith('#/perfil') ? '#/perfil' : '#/';
  const item = (h, ico, t) => `<a href="${h}" class="${h === atual ? 'atual' : ''}"${h === atual ? ' aria-current="page"' : ''}>${icone(ico)}<span>${t}</span></a>`;
  nav.innerHTML = `
    ${item('#/', 'calendario', 'Meus horários')}
    <a href="#/novo" class="abas-marcar ${atual === '#/novo' ? 'atual' : ''}" aria-label="Agendar horário">${icone('mais')}<span>Agendar</span></a>
    ${item('#/perfil', 'pessoas', 'Perfil')}`;
}

const trocar = (rota) => location.replace(rota);

async function rodape() {
  const el = document.getElementById('rodape');
  const linha = (horas) => `
    <div class="rodape-marca">${esc(BARBEARIA.nome)}</div>
    <div>${esc(BARBEARIA.endereco)}</div>
    ${horas ? `<div>${horas}</div>` : ''}
    <div><a href="${linkWhats('Olá!')}" target="_blank" rel="noopener">WhatsApp ${esc(BARBEARIA.telefone ?? '')}</a> · <a href="#/privacidade">Política de privacidade</a></div>`;
  el.innerHTML = linha('');
  const barbeiro = await dados.getBarbeiro().catch(() => null);
  const linhas = textoHorarios(barbeiro?.horarios).filter((l) => l.horas !== 'Fechado');
  if (linhas.length) el.innerHTML = linha(linhas.map((l) => `${l.dias}: ${l.horas}`).join(' · '));
}

// ---------- início do site ----------

// Nome, logo e título no topo (de novo quando o dono muda o nome em Mais > Empresa)
function desenharMarca() {
  const [primeiro, ...resto] = BARBEARIA.nome.split(' ');
  const logo = FOTOS.logo ? `<img class="marca-logo" src="${encodeURI(FOTOS.logo)}" alt="" width="34" height="34" onerror="this.remove()">` : '';
  document.getElementById('marca').innerHTML = `${logo}<span>${esc(primeiro)}${resto.length ? ` <small>${esc(resto.join(' '))}</small>` : ''}</span>`;
  document.title = `${BARBEARIA.nome} | Agende seu horário`;
  rodape();
}
addEventListener('empresa-salva', desenharMarca);

window.addEventListener('hashchange', render);
iniciarAtualizacao();
// Primeiro os dados da barbearia (nome, endereço, parâmetros), depois o login e a tela
dados.carregarConfig().finally(() => {
  desenharMarca();
  dados.observarUsuario(aoMudarUsuario);
});

function aoMudarUsuario(u) {
  const mudouPessoa = u?.uid !== usuario?.uid;
  usuario = u;
  usuarioCarregado = true;
  if (mudouPessoa && u) {
    // Quem clicou em "Agendar" antes de entrar volta direto para o agendamento.
    // O dono sempre começa pela agenda.
    const destino = u.dono ? null : pegarDestino();
    if (destino) location.replace(destino);
    else if (u.dono) location.replace('#/painel');
    else if (['', '#/', '#/entrar', '#/criar-conta', '#/recuperar'].includes(location.hash)) {
      location.replace(u.dono ? '#/painel' : '#/');
    }
  }
  render();
}
