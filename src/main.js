// Área do cliente (seção 11 do guia): Entrar/Criar conta, Início, Novo agendamento, Privacidade.
import './style.css';
import { BARBEARIA, DIAS_A_FRENTE, ANTECEDENCIA_MIN } from './config.js';
import {
  calcularHorarios, diaISO, somarDias, dataLocal, horaTexto, dataTexto, limiteAntecedencia,
} from './agenda.js';
import * as dados from './dados.js';

const app = document.getElementById('app');
let usuario = null;
let usuarioCarregado = false;

// ---------- utilidades ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const reais = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const duracaoTexto = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`);
const antecedenciaTexto = duracaoTexto(ANTECEDENCIA_MIN);

function linkWhats(texto) {
  return `https://wa.me/${BARBEARIA.whatsapp}?text=${encodeURIComponent(texto)}`;
}

const MENSAGENS_ERRO = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/email-already-in-use': 'Já existe uma conta com esse e-mail. Tente entrar.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.',
  'auth/network-request-failed': 'Sem conexão. Confira a internet.',
};
const mensagemErro = (e) => MENSAGENS_ERRO[e?.code] ?? 'Algo deu errado. Tente de novo.';

function ir(rota) {
  if (location.hash === rota) render();
  else location.hash = rota;
}

// ---------- rotas ----------

const ROTAS = {
  '#/entrar': telaEntrar,
  '#/criar-conta': telaCriarConta,
  '#/recuperar': telaRecuperar,
  '#/': telaInicio,
  '#/novo': telaNovo,
  '#/privacidade': telaPrivacidade,
};
const PUBLICAS = ['#/entrar', '#/criar-conta', '#/recuperar', '#/privacidade'];

function render() {
  if (!usuarioCarregado) return;
  const rota = ROTAS[location.hash] ? location.hash : '#/';
  if (!usuario && !PUBLICAS.includes(rota)) return ir('#/entrar');
  if (usuario && ['#/entrar', '#/criar-conta', '#/recuperar'].includes(rota)) return ir('#/');
  document.getElementById('btn-sair').hidden = !usuario;
  window.scrollTo(0, 0);
  ROTAS[rota]();
}

// ---------- telas de login ----------

function telaEntrar() {
  app.innerHTML = `
    <h1>Agende seu horário</h1>
    <p class="sub">Entre na sua conta para marcar, ver ou cancelar.</p>
    <form id="f">
      <label>E-mail <input name="email" type="email" autocomplete="email" required></label>
      <label>Senha <input name="senha" type="password" autocomplete="current-password" required></label>
      <p class="erro" id="erro" hidden></p>
      <button class="btn">Entrar</button>
    </form>
    <div class="links">
      <a href="#/criar-conta">Criar conta</a>
      <a href="#/recuperar">Esqueci a senha</a>
    </div>`;
  enviar('#f', async (f) => dados.entrar(f.email.value.trim(), f.senha.value));
}

function telaCriarConta() {
  app.innerHTML = `
    <h1>Criar conta</h1>
    <p class="sub">Usamos seu nome e telefone só para identificar o agendamento.</p>
    <form id="f">
      <label>Nome <input name="nome" autocomplete="name" required></label>
      <label>Telefone (WhatsApp) <input name="telefone" type="tel" autocomplete="tel" placeholder="(11) 99999-9999" required></label>
      <label>E-mail <input name="email" type="email" autocomplete="email" required></label>
      <label>Senha <input name="senha" type="password" autocomplete="new-password" minlength="6" required></label>
      <p class="erro" id="erro" hidden></p>
      <button class="btn">Criar conta</button>
    </form>
    <div class="links">
      <a href="#/entrar">Já tenho conta</a>
      <a href="#/privacidade">Como usamos seus dados</a>
    </div>`;
  enviar('#f', async (f) => dados.criarConta({
    nome: f.nome.value.trim(),
    telefone: f.telefone.value.trim(),
    email: f.email.value.trim(),
    senha: f.senha.value,
  }));
}

function telaRecuperar() {
  app.innerHTML = `
    <h1>Recuperar senha</h1>
    <p class="sub">Enviaremos um link para você criar uma senha nova.</p>
    <form id="f">
      <label>E-mail <input name="email" type="email" autocomplete="email" required></label>
      <p class="erro" id="erro" hidden></p>
      <button class="btn">Enviar link</button>
    </form>
    <div class="links"><a href="#/entrar">Voltar</a></div>`;
  enviar('#f', async (f) => {
    await dados.recuperarSenha(f.email.value.trim());
    app.querySelector('form').outerHTML = '<p class="sucesso">Se o e-mail estiver cadastrado, o link chega em instantes.</p>';
  });
}

// Liga o formulário: trava o botão, chama a ação e mostra o erro traduzido
function enviar(seletor, acao) {
  const form = app.querySelector(seletor);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const botao = form.querySelector('button');
    const erro = form.querySelector('#erro');
    botao.disabled = true;
    erro.hidden = true;
    try {
      await acao(form);
    } catch (e) {
      erro.textContent = mensagemErro(e);
      erro.hidden = false;
      botao.disabled = false;
    }
  });
}

// ---------- início: meus agendamentos ----------

let mensagemSucesso = '';

async function telaInicio() {
  const primeiroNome = usuario.nome.split(' ')[0];
  app.innerHTML = `
    ${mensagemSucesso ? `<p class="sucesso">${esc(mensagemSucesso)}</p>` : ''}
    <h1>Olá, ${esc(primeiroNome)}!</h1>
    <p class="sub">O que vamos fazer hoje?</p>
    <a class="btn" href="#/novo">Novo agendamento</a>
    <h2>Meus agendamentos</h2>
    <div class="lista" id="lista"><p class="carregando">Carregando…</p></div>`;
  mensagemSucesso = '';

  const lista = app.querySelector('#lista');
  let ags;
  try {
    ags = await dados.meusAgendamentos(usuario.uid);
  } catch {
    lista.innerHTML = '<p class="erro">Não foi possível carregar seus agendamentos.</p>';
    return;
  }
  const agora = Date.now();
  const proximos = ags.filter((a) => a.status === 'Agendado' && a.fim.getTime() > agora);
  const outros = ags.filter((a) => !proximos.includes(a)).reverse().slice(0, 10);

  if (!proximos.length && !outros.length) {
    lista.innerHTML = '<p class="vazio">Você ainda não tem agendamentos.</p>';
    return;
  }
  lista.innerHTML = [
    ...proximos.map((a) => cartaoAgendamento(a, false)),
    outros.length ? '<h2>Anteriores</h2>' : '',
    ...outros.map((a) => cartaoAgendamento(a, true)),
  ].join('');

  lista.querySelectorAll('[data-cancelar]').forEach((b) => b.addEventListener('click', async () => {
    const ag = ags.find((a) => a.id === b.dataset.cancelar);
    if (!confirm(`Cancelar ${ag.servicoNome} em ${dataTexto(ag.inicio, { day: '2-digit', month: '2-digit' })} às ${horaTexto(ag.inicio)}?`)) return;
    b.disabled = true;
    try {
      await dados.cancelar(ag);
      mensagemSucesso = 'Agendamento cancelado. O horário foi liberado.';
    } catch {
      alert('Não foi possível cancelar. Fale com a barbearia pelo WhatsApp.');
    }
    render();
  }));
}

function cartaoAgendamento(a, passado) {
  const status = a.status === 'Concluido' ? 'Concluído' : a.status;
  return `
    <div class="ag ${passado ? 'passado' : ''}">
      <div class="quando">${esc(dataTexto(a.inicio))}, ${horaTexto(a.inicio)}</div>
      <div class="det">${esc(a.servicoNome)} · ${duracaoTexto(a.duracaoMin)} · ${reais(a.preco)}</div>
      <div><span class="etiqueta ${esc(a.status)}">${esc(status)}</span></div>
      ${passado ? '' : `<button class="btn perigo" data-cancelar="${esc(a.id)}">Cancelar</button>`}
    </div>`;
}

// ---------- novo agendamento ----------

async function telaNovo() {
  const escolha = { servico: null, dia: null, horario: null };
  app.innerHTML = `
    <h1>Novo agendamento</h1>
    <p class="sub">Escolha o serviço, o dia e o horário.</p>
    <h2>1. Serviço</h2>
    <div class="lista" id="servicos"><p class="carregando">Carregando…</p></div>
    <div id="passo-dia"></div>
    <div id="passo-hora"></div>
    <div id="passo-resumo"></div>
    <div class="links"><a href="#/">Voltar</a></div>`;

  const elServicos = app.querySelector('#servicos');
  let servicos;
  try {
    servicos = await dados.listarServicos();
  } catch {
    elServicos.innerHTML = '<p class="erro">Não foi possível carregar os serviços.</p>';
    return;
  }
  if (!servicos.length) {
    elServicos.innerHTML = '<p class="vazio">Nenhum serviço disponível no momento.</p>';
    return;
  }
  elServicos.innerHTML = servicos.map((s) => `
    <button class="opcao" data-id="${esc(s.id)}">
      <span><span class="nome">${esc(s.nome)}</span><br><span class="det">${duracaoTexto(s.duracaoMin)}</span></span>
      <span class="preco">${reais(s.preco)}</span>
    </button>`).join('');
  elServicos.querySelectorAll('.opcao').forEach((b) => b.addEventListener('click', () => {
    escolha.servico = servicos.find((s) => s.id === b.dataset.id);
    escolha.horario = null;
    marcar(elServicos, b);
    passoDia(escolha);
  }));
}

function passoDia(escolha) {
  const el = app.querySelector('#passo-dia');
  const hoje = diaISO(new Date());
  const dias = Array.from({ length: DIAS_A_FRENTE }, (_, i) => somarDias(hoje, i));
  el.innerHTML = `
    <h2>2. Dia</h2>
    <div class="dias">${dias.map((d) => {
      const data = dataLocal(d, '12:00');
      return `<button class="dia ${d === escolha.dia ? 'selecionada' : ''}" data-dia="${d}">
        <span class="sem">${d === hoje ? 'hoje' : dataTexto(data, { weekday: 'short' }).replace('.', '')}</span>
        <span class="num">${dataTexto(data, { day: '2-digit' })}</span>
        <span class="sem">${dataTexto(data, { month: 'short' }).replace('.', '')}</span>
      </button>`;
    }).join('')}</div>`;
  el.querySelectorAll('.dia').forEach((b) => b.addEventListener('click', () => {
    escolha.dia = b.dataset.dia;
    escolha.horario = null;
    marcar(el, b);
    passoHora(escolha);
  }));
  if (escolha.dia) passoHora(escolha);
  else el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function passoHora(escolha) {
  const el = app.querySelector('#passo-hora');
  app.querySelector('#passo-resumo').innerHTML = '';
  el.innerHTML = '<h2>3. Horário</h2><p class="carregando">Buscando horários livres…</p>';
  const pedido = `${escolha.servico.id}|${escolha.dia}`;
  el.dataset.pedido = pedido;

  let horarios;
  try {
    const d = await dados.dadosDoDia(escolha.dia);
    horarios = calcularHorarios({ dia: escolha.dia, duracaoMin: escolha.servico.duracaoMin, ...d });
  } catch {
    el.innerHTML = '<h2>3. Horário</h2><p class="erro">Não foi possível carregar os horários. Tente de novo.</p>';
    return;
  }
  if (el.dataset.pedido !== pedido) return; // o cliente já trocou de dia ou serviço

  const livres = horarios.filter((h) => h.situacao === 'livre');
  const emCima = horarios.filter((h) => h.situacao === 'contato');

  el.innerHTML = `
    <h2>3. Horário</h2>
    ${livres.length
      ? `<div class="horas">${livres.map((h) => `<button class="hora" data-ms="${h.inicio.getTime()}">${horaTexto(h.inicio)}</button>`).join('')}</div>`
      : `<p class="vazio">${emCima.length ? 'Não há mais horários para agendar pelo site neste dia.' : 'Nenhum horário livre neste dia. Tente outra data.'}</p>`}
    ${emCima.length ? blocoContato(escolha, emCima) : ''}`;

  el.querySelectorAll('.hora').forEach((b) => b.addEventListener('click', () => {
    escolha.horario = new Date(Number(b.dataset.ms));
    marcar(el, b);
    passoResumo(escolha);
  }));
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Horários a menos de 3h30: só falando direto com o dono
function blocoContato(escolha, emCima) {
  const limite = limiteAntecedencia(new Date());
  const horas = emCima.map((h) => horaTexto(h.inicio)).join(', ');
  const texto = `Olá! Queria marcar ${escolha.servico.nome} no dia ${dataTexto(emCima[0].inicio, { day: '2-digit', month: '2-digit' })}. Tem horário? (vi livre: ${horas})`;
  return `
    <div class="contato">
      <p><strong>Precisa para antes das ${horaTexto(limite)}?</strong><br>
      Pelo site, os horários são marcados com pelo menos ${antecedenciaTexto} de antecedência.
      Para ${emCima.length === 1 ? 'o horário' : 'os horários'} ${esc(horas)}, fale direto com ${esc(BARBEARIA.nomeDono)}.</p>
      <a class="btn whats" href="${linkWhats(texto)}" target="_blank" rel="noopener">Chamar no WhatsApp</a>
    </div>`;
}

function passoResumo(escolha) {
  const el = app.querySelector('#passo-resumo');
  const { servico, horario } = escolha;
  el.innerHTML = `
    <div class="resumo">
      <div><span>Serviço</span><span>${esc(servico.nome)}</span></div>
      <div><span>Data</span><span>${esc(dataTexto(horario))}</span></div>
      <div><span>Horário</span><span>${horaTexto(horario)} às ${horaTexto(new Date(horario.getTime() + servico.duracaoMin * 60000))}</span></div>
      <div><span>Valor</span><span>${reais(servico.preco)}</span></div>
    </div>
    <p class="erro" id="erro" hidden></p>
    <button class="btn" id="confirmar">Confirmar agendamento</button>`;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });

  el.querySelector('#confirmar').addEventListener('click', async (ev) => {
    const botao = ev.currentTarget;
    const erro = el.querySelector('#erro');
    // O tempo passa enquanto a tela está aberta: confere a antecedência de novo
    if (horario < limiteAntecedencia(new Date())) {
      erro.textContent = `Esse horário ficou a menos de ${antecedenciaTexto}. Escolha outro ou chame no WhatsApp.`;
      erro.hidden = false;
      return passoHora(escolha);
    }
    botao.disabled = true;
    try {
      await dados.agendar(usuario, servico, horario);
      mensagemSucesso = `Pronto! ${servico.nome} marcado para ${dataTexto(horario)} às ${horaTexto(horario)}.`;
      ir('#/');
    } catch (e) {
      console.error(e);
      erro.textContent = 'Esse horário acabou de ser ocupado. Escolha outro.';
      erro.hidden = false;
      botao.disabled = false;
      escolha.horario = null;
      passoHora(escolha);
    }
  });
}

function marcar(container, botao) {
  container.querySelectorAll('.selecionada').forEach((b) => b.classList.remove('selecionada'));
  botao.classList.add('selecionada');
}

// ---------- privacidade ----------

function telaPrivacidade() {
  app.innerHTML = `
    <h1>Política de privacidade</h1>
    <div class="texto">
      <p><strong>Quais dados coletamos:</strong> nome, telefone e e-mail, informados por você ao criar a conta, e os agendamentos que você faz.</p>
      <p><strong>Para quê:</strong> só para organizar a agenda da barbearia e falar com você sobre o seu horário. Não usamos seus dados para publicidade e não os vendemos nem repassamos.</p>
      <p><strong>Onde ficam:</strong> no Google Firebase, com acesso protegido. Só você e a barbearia veem seus agendamentos.</p>
      <p><strong>Excluir seus dados:</strong> peça pelo WhatsApp da barbearia e apagamos sua conta e seus dados pessoais.</p>
    </div>
    <a class="btn whats" href="${linkWhats('Olá! Quero pedir a exclusão dos meus dados do site de agendamento.')}" target="_blank" rel="noopener">Falar no WhatsApp</a>
    <div class="links"><a href="#/">Voltar</a></div>`;
}

// ---------- início do site ----------

document.getElementById('marca').textContent = BARBEARIA.nome;
document.title = `${BARBEARIA.nome} | Agendamento`;
document.getElementById('aviso-demo').hidden = !dados.modoDemo;
document.getElementById('rodape').innerHTML = `
  <div><strong>${esc(BARBEARIA.nome)}</strong> · ${esc(BARBEARIA.endereco)}</div>
  <div>Segunda a sábado, 9h às 12h e 14h às 18h</div>
  <div><a href="${linkWhats('Olá!')}" target="_blank" rel="noopener">WhatsApp</a> · <a href="#/privacidade">Política de privacidade</a></div>`;
document.getElementById('btn-sair').addEventListener('click', () => dados.sair());

window.addEventListener('hashchange', render);
dados.observarUsuario((u) => {
  usuario = u;
  usuarioCarregado = true;
  render();
});
