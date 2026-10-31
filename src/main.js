// Rotas do site. Depois do login, quem está em "donos" vai para o painel
// e os demais para a área do cliente (seção 9 do guia).
import './style.css';
import { BARBEARIA } from './config.js';
import { esc, linkWhats, limparTela } from './ui.js';
import * as cliente from './cliente.js';
import * as painel from './painel.js';
import * as dados from './dados.js';

let usuario = null;
let usuarioCarregado = false;

const PUBLICAS = {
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
  '#/perfil': cliente.telaPerfil,
  '#/remarcar/': cliente.telaRemarcar,
};
const DO_DONO = {
  '#/painel': painel.telaAgenda,
  '#/painel/servicos': painel.telaServicos,
  '#/painel/horarios': painel.telaHorarios,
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
    if (!tela) return trocar('#/entrar');
  }
  if (!tela && usuario) {
    // Cliente que digita /painel volta para a área dele, sem mensagem (seção 8.2)
    [tela, param] = achar(usuario.dono ? DO_DONO : DO_CLIENTE, hash);
    if (!tela) return trocar(inicio);
  }

  document.body.classList.toggle('modo-painel', Boolean(usuario?.dono));
  document.getElementById('marca').href = inicio;
  document.getElementById('menu').innerHTML = !usuario ? '' : `
    ${usuario.dono ? '' : '<a href="#/perfil">Perfil</a>'}
    <button class="link" id="btn-sair">Sair</button>`;
  document.getElementById('btn-sair')?.addEventListener('click', () => dados.sair());
  window.scrollTo(0, 0);
  tela(usuario, param);
}

const trocar = (rota) => location.replace(rota);

// ---------- início do site ----------

document.getElementById('marca').textContent = BARBEARIA.nome;
document.title = `${BARBEARIA.nome} | Agendamento`;
document.getElementById('aviso-demo').hidden = !dados.modoDemo;
document.getElementById('rodape').innerHTML = `
  <div><strong>${esc(BARBEARIA.nome)}</strong> · ${esc(BARBEARIA.endereco)}</div>
  <div>Segunda a sábado, 9h às 12h e 14h às 18h</div>
  <div><a href="${linkWhats('Olá!')}" target="_blank" rel="noopener">WhatsApp</a> · <a href="#/privacidade">Política de privacidade</a></div>`;

window.addEventListener('hashchange', render);
dados.observarUsuario((u) => {
  const mudouPessoa = u?.uid !== usuario?.uid;
  usuario = u;
  usuarioCarregado = true;
  // Ao entrar, cada um cai na sua tela inicial
  if (mudouPessoa && u && ['', '#/', '#/entrar', '#/criar-conta', '#/recuperar'].includes(location.hash)) {
    location.replace(u.dono ? '#/painel' : '#/');
  }
  render();
});
