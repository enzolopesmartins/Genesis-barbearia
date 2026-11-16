// Área do cliente (seção 11 do guia): login, início, novo agendamento, remarcar, perfil, privacidade.
import { limiteAntecedencia, horaTexto, dataTexto } from './agenda.js';
import {
  app, esc, reais, duracaoTexto, antecedenciaTexto, statusTexto, linkWhats, enviar, erroTela,
  avisar, pegarAviso, ir, formatarTelefone, olhoNaSenha, conferirEmail, exigirSenhaForte, mensagemErro, icone,
} from './ui.js';
import { PARAMETROS } from './config.js';
import { seletorHorario } from './seletor.js';
import { telaEscolha } from './escolha.js';
import { semAcento } from './painel-comum.js';
import * as dados from './dados.js';

// ---------- login ----------

// Logo do Google (as cores oficiais do "G")
const G_GOOGLE = `<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
  <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;
const BOTAO_GOOGLE = (texto) =>
  `<p class="ou"><span>ou</span></p><button type="button" class="botao-google" data-google>${G_GOOGLE} ${texto}</button>`;

// O erro do Google aparece no mesmo lugar dos erros do formulário
function ligarGoogle(form) {
  const botao = app.querySelector('[data-google]');
  const erro = form.querySelector('.erro');
  botao.addEventListener('click', async () => {
    botao.disabled = true;
    erro.hidden = true;
    try {
      await dados.entrarComGoogle();
    } catch (e) {
      console.error(e);
      erro.textContent = mensagemErro(e);
      erro.hidden = false;
    }
    if (botao.isConnected) botao.disabled = false;
  });
}

export function telaEntrar() {
  app.innerHTML = `
    <p class="kicker">Agendamento</p>
    <h1>Falta pouco para marcar seu horário</h1>
    <a class="cartao-novo" href="#/criar-conta">
      <span>
        <strong>Primeira vez por aqui?</strong>
        <span class="det">Crie sua conta em 1 minuto: nome, telefone, e-mail e senha.</span>
      </span>
      <span class="cartao-novo-seta" aria-hidden="true">→</span>
    </a>
    <h2>Já tenho conta</h2>
    <form>
      <label>E-mail <input name="email" type="text" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" required></label>
      <label>Senha <input name="senha" type="password" autocomplete="current-password" required></label>
      <p class="erro" hidden></p>
      <button class="btn">Entrar</button>
    </form>
    ${BOTAO_GOOGLE('Entrar com Google')}
    <div class="links">
      <a href="#/recuperar">Esqueci a senha</a>
      <a href="#/">Voltar ao início</a>
    </div>`;
  olhoNaSenha(app);
  const form = app.querySelector('form');
  const email = conferirEmail(form.email);
  enviar(form, (f) => dados.entrar(email(), f.senha.value));
  ligarGoogle(form);
}

export function telaCriarConta() {
  app.innerHTML = `
    <p class="kicker">Primeira vez</p>
    <h1>Criar conta</h1>
    <p class="sub">Usamos seu nome e telefone só para identificar o agendamento e falar com você pelo WhatsApp, se precisar.</p>
    <form>
      <label>Nome <input name="nome" autocomplete="name" required></label>
      <label>Telefone (WhatsApp) <input name="telefone" type="tel" autocomplete="tel" placeholder="(11) 99999-9999" required></label>
      <label>E-mail <input name="email" type="text" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" required></label>
      <label>Senha <input name="senha" type="password" autocomplete="new-password" required></label>
      <p class="nota">Ao criar a conta, você concorda com a <a href="#/privacidade">política de privacidade</a>.</p>
      <p class="erro" hidden></p>
      <button class="btn">Criar conta</button>
    </form>
    ${BOTAO_GOOGLE('Criar com Google')}
    <div class="links"><a href="#/entrar">Já tenho conta</a></div>`;
  olhoNaSenha(app);
  const form = app.querySelector('form');
  const email = conferirEmail(form.email);
  const senha = exigirSenhaForte(form.senha);
  ligarGoogle(form);
  enviar(form, (f) => dados.criarConta({
    nome: f.nome.value.trim(),
    telefone: telefoneValido(f.telefone.value),
    email: email(),
    senha: senha(),
  }));
}

export function telaRecuperar() {
  app.innerHTML = `
    <h1>Recuperar senha</h1>
    <p class="sub">Enviaremos um link para você criar uma senha nova.</p>
    <form>
      <label>E-mail <input name="email" type="text" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" required></label>
      <p class="erro" hidden></p>
      <button class="btn">Enviar link</button>
    </form>
    <div class="links"><a href="#/entrar">Voltar</a></div>`;
  const form = app.querySelector('form');
  const email = conferirEmail(form.email);
  enviar(form, async (f) => {
    await dados.recuperarSenha(email());
    f.outerHTML = '<p class="sucesso">Se o e-mail estiver cadastrado, o link chega em instantes.</p>';
  });
}

// O WhatsApp da barbearia precisa do DDD para chamar o cliente
function telefoneValido(texto) {
  const t = formatarTelefone(texto);
  if (!t) throw erroTela('Digite o telefone com DDD, por exemplo: (11) 99999-9999.');
  return t;
}

// ---------- início: meus agendamentos ----------

export async function telaInicio(usuario) {
  app.innerHTML = `
    ${pegarAviso()}
    <h1>Olá, ${esc(usuario.nome.split(' ')[0])}!</h1>
    <p class="sub">O que vamos fazer hoje?</p>
    <a class="btn" href="#/novo">Novo agendamento</a>
    <h2>Meus agendamentos</h2>
    <div class="lista" id="lista"><p class="carregando">Carregando…</p></div>`;

  const lista = app.querySelector('#lista');
  let ags;
  try {
    ags = await dados.meusAgendamentos(usuario.uid);
  } catch (e) {
    console.error(e);
    lista.innerHTML = '<p class="erro">Não foi possível carregar seus agendamentos.</p>';
    return;
  }
  const agora = Date.now();
  const proximos = ags.filter((a) => a.status === 'Agendado' && a.fim.getTime() > agora);
  const anteriores = ags.filter((a) => !proximos.includes(a)).reverse().slice(0, 10);

  if (!ags.length) {
    lista.innerHTML = '<p class="vazio">Você ainda não tem agendamentos.</p>';
    return;
  }
  lista.innerHTML = [
    proximos.length ? '' : '<p class="vazio">Nenhum agendamento marcado.</p>',
    ...proximos.map((a) => cartao(a, true)),
    anteriores.length ? '<h2>Anteriores</h2>' : '',
    ...anteriores.map((a) => cartao(a, false)),
  ].join('');

  lista.querySelectorAll('[data-cancelar]').forEach((b) => b.addEventListener('click', async () => {
    const ag = ags.find((a) => a.id === b.dataset.cancelar);
    if (!confirm(`Cancelar ${ag.servicoNome} em ${dataTexto(ag.inicio, { day: '2-digit', month: '2-digit' })} às ${horaTexto(ag.inicio)}?`)) return;
    b.disabled = true;
    try {
      await dados.cancelar(ag, 'cliente');
      avisar('Agendamento cancelado. O horário foi liberado.');
    } catch (e) {
      console.error(e);
      alert('Não foi possível cancelar. Fale com a barbearia pelo WhatsApp.');
    }
    ir('#/');
  }));
}

// Cancelar e remarcar pelo site só até o prazo de Mais > Parâmetros (as regras do Firestore conferem)
const podeMexer = (a) => a.inicio.getTime() - Date.now() > PARAMETROS.cancelarAteMin * 60000;

function cartao(a, futuro) {
  return `
    <div class="ag ${futuro ? '' : 'passado'}">
      <div class="quando">${esc(dataTexto(a.inicio))}, ${horaTexto(a.inicio)}</div>
      <div class="det">${esc(a.servicoNome)} · ${duracaoTexto(a.duracaoMin)} · ${reais(a.preco)}</div>
      <div><span class="etiqueta ${esc(a.status)}">${esc(statusTexto(a.status))}</span></div>
      ${futuro && podeMexer(a) ? `
        <div class="acoes">
          <a class="btn secundario" href="#/remarcar/${esc(a.id)}">Remarcar</a>
          <button class="btn perigo" data-cancelar="${esc(a.id)}">Cancelar</button>
        </div>` : ''}
      ${futuro && !podeMexer(a) ? `<p class="det">Para cancelar ou remarcar agora, <a href="${linkWhats(`Olá! Preciso mexer no meu horário de ${a.servicoNome} às ${horaTexto(a.inicio)}.`)}" target="_blank" rel="noopener">fale pelo WhatsApp</a>.</p>` : ''}
    </div>`;
}

// ---------- novo agendamento ----------

// servicoInicial: ID do serviço que o cliente clicou na página inicial (já vem escolhido)
export async function telaNovo(usuario, servicoInicial) {
  let servico = null;
  let horario = null;
  app.innerHTML = `
    <p class="kicker">Agendamento</p>
    <h1>Novo agendamento</h1>
    <p class="sub">Escolha o serviço, o dia e o horário.</p>
    <h2>1. Serviço</h2>
    <div id="servicos"><p class="carregando">Carregando…</p></div>
    <div id="passo-data"></div>
    <div id="passo-resumo"></div>
    <div class="links"><a href="#/">Voltar</a></div>`;

  const elServicos = app.querySelector('#servicos');
  const elData = app.querySelector('#passo-data');
  const elResumo = app.querySelector('#passo-resumo');
  let servicos;
  try {
    servicos = await dados.listarServicos();
  } catch (e) {
    console.error(e);
    elServicos.innerHTML = '<p class="erro">Não foi possível carregar os serviços.</p>';
    return;
  }
  if (!servicos.length) {
    elServicos.innerHTML = '<p class="vazio">Nenhum serviço disponível no momento.</p>';
    return;
  }
  // Campo "Escolher serviço": abre a tela com todos os serviços e barra de busca (igual ao do dono)
  const linhaServico = (s) => `
    <span><span class="nome">${esc(s.nome)}</span><br><span class="det">${duracaoTexto(s.duracaoMin)}</span></span>
    <span class="preco">${reais(s.preco)}</span>`;
  const desenharServico = () => {
    elServicos.innerHTML = `
      <button type="button" class="campo-escolha ${servico ? 'escolhido' : ''}" id="campo-servico">
        ${servico ? `<span class="ce-servico">${linhaServico(servico)}</span>` : `<span class="ce-icone">${icone('tesoura')}</span><span class="ce-vazio">Escolher serviço</span>`}
        <span class="ce-seta" aria-hidden="true">›</span>
      </button>`;
    elServicos.querySelector('#campo-servico').addEventListener('click', () => telaEscolha({
      titulo: 'Escolher serviço',
      placeholder: 'Buscar serviço',
      itens: servicos,
      filtrar: (s, termo) => semAcento(s.nome).includes(termo),
      linha: (s) => `<button type="button" class="opcao ${s === servico ? 'selecionada' : ''}" data-id="${esc(s.id)}"><span class="te-ico">${icone('tesoura')}</span>${linhaServico(s)}</button>`,
      vazio: 'Nenhum serviço com esse nome.',
      aoEscolher: escolherServico,
    }));
  };

  let seletor;
  function escolherServico(s) {
    servico = s;
    desenharServico();
    const diaAtual = elData.querySelector('.dia.selecionada')?.dataset.dia ?? null;
    seletor = seletorHorario(elData, {
      duracaoMin: servico.duracaoMin, servicoNome: servico.nome, numero: 2, dia: diaAtual, onEscolher: escolher,
    });
    escolher(null);
    if (!diaAtual) elData.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  desenharServico();
  const pedido = servicoInicial && servicos.find((s) => s.id === servicoInicial);
  if (pedido) escolherServico(pedido);

  function escolher(h) {
    horario = h;
    if (!h) { elResumo.innerHTML = ''; return; }
    elResumo.innerHTML = `
      ${resumo([
        ['Serviço', servico.nome],
        ['Data', dataTexto(h)],
        ['Horário', `${horaTexto(h)} às ${horaTexto(new Date(h.getTime() + servico.duracaoMin * 60000))}`],
        ['Valor', reais(servico.preco)],
      ])}
      <form><p class="erro" hidden></p><button class="btn">Confirmar agendamento</button></form>`;
    elResumo.scrollIntoView({ behavior: 'smooth', block: 'start' });
    enviar(elResumo.querySelector('form'), async () => {
      conferirAntecedencia(horario, seletor);
      try {
        await dados.agendar(usuario, servico, horario);
      } catch (e) {
        seletor.recarregar();
        throw erroTela('Esse horário acabou de ser ocupado. Escolha outro.');
      }
      avisar(`Pronto! ${servico.nome} marcado para ${dataTexto(horario)} às ${horaTexto(horario)}.`);
      ir('#/');
    });
  }
}

// O tempo passa enquanto a tela está aberta: confere a antecedência de novo
function conferirAntecedencia(horario, seletor) {
  if (horario < limiteAntecedencia(new Date())) {
    seletor.recarregar();
    throw erroTela(`Esse horário ficou a menos de ${antecedenciaTexto()}. Escolha outro ou chame no WhatsApp.`);
  }
}

function resumo(linhas) {
  return `<div class="resumo">${linhas.map(([k, v]) => `<div><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div>`;
}

// ---------- remarcar ----------

export async function telaRemarcar(usuario, id) {
  app.innerHTML = '<p class="carregando">Carregando…</p>';
  const ag = await dados.getAgendamento(id).catch(() => null);
  if (!ag || ag.clienteUid !== usuario.uid || ag.status !== 'Agendado' || !podeMexer(ag)) {
    app.innerHTML = `
      <h1>Remarcar</h1>
      <p class="vazio">Esse agendamento não pode mais ser remarcado pelo site.</p>
      <a class="btn whats" href="${linkWhats('Olá! Preciso remarcar meu horário.')}" target="_blank" rel="noopener">Falar no WhatsApp</a>
      <div class="links"><a href="#/">Voltar</a></div>`;
    return;
  }

  app.innerHTML = `
    <h1>Remarcar</h1>
    <p class="sub">Escolha o novo dia e horário. O horário atual só é liberado quando você confirmar.</p>
    ${resumo([
      ['Serviço', ag.servicoNome],
      ['Marcado para', `${dataTexto(ag.inicio)}, ${horaTexto(ag.inicio)}`],
    ])}
    <div id="passo-data"></div>
    <div id="passo-resumo"></div>
    <div class="links"><a href="#/">Voltar</a></div>`;

  const elResumo = app.querySelector('#passo-resumo');
  const seletor = seletorHorario(app.querySelector('#passo-data'), {
    duracaoMin: ag.duracaoMin, servicoNome: ag.servicoNome, ignorar: ag, onEscolher: escolher,
  });

  function escolher(h) {
    if (!h) { elResumo.innerHTML = ''; return; }
    elResumo.innerHTML = `
      ${resumo([
        ['De', `${dataTexto(ag.inicio, { day: '2-digit', month: '2-digit' })} às ${horaTexto(ag.inicio)}`],
        ['Para', `${dataTexto(h)} às ${horaTexto(h)}`],
      ])}
      <form><p class="erro" hidden></p><button class="btn">Confirmar novo horário</button></form>`;
    elResumo.scrollIntoView({ behavior: 'smooth', block: 'start' });
    enviar(elResumo.querySelector('form'), async () => {
      conferirAntecedencia(h, seletor);
      try {
        await dados.remarcar(ag, h, 'cliente');
      } catch (e) {
        seletor.recarregar();
        throw erroTela('Não deu para remarcar nesse horário. Ele pode ter acabado de ser ocupado: escolha outro. Se continuar, chame a barbearia no WhatsApp.');
      }
      avisar(`Remarcado para ${dataTexto(h)} às ${horaTexto(h)}.`);
      ir('#/');
    });
  }
}

// ---------- perfil ----------

export function telaPerfil(usuario) {
  app.innerHTML = `
    ${pegarAviso()}
    <h1>Meu perfil</h1>
    ${usuario.telefone ? '' : '<p class="aviso-telefone">Falta só o seu telefone (WhatsApp) para terminar a conta e poder agendar.</p>'}
    <form id="form-perfil">
      <label>Nome <input name="nome" autocomplete="name" required value="${esc(usuario.nome)}"></label>
      <label>Telefone (WhatsApp) <input name="telefone" type="tel" autocomplete="tel" required value="${esc(usuario.telefone)}"></label>
      <p class="erro" hidden></p>
      <button class="btn">Salvar</button>
    </form>
    <h2>E-mail</h2>
    <p class="email-atual">${esc(usuario.email)}</p>
    <p class="nota">${usuario.temSenha ? 'É com ele que você entra no site.' : 'É a sua conta do Google: é com ela que você entra no site.'}</p>
    <details class="dobra" id="trocar-email" ${usuario.temSenha ? '' : 'hidden'}>
      <summary>Trocar e-mail</summary>
      <form id="form-email">
        <label>E-mail novo <input name="email" type="text" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" required></label>
        <label>Sua senha atual <input name="senha" type="password" autocomplete="current-password" required></label>
        <p class="nota">Vamos mandar um link para o e-mail novo. A troca só vale depois que você tocar nesse link. Até lá, continue entrando com o e-mail atual.</p>
        <p class="erro" hidden></p>
        <button class="btn">Enviar link de confirmação</button>
      </form>
    </details>
    <h2>Excluir minha conta</h2>
    <p class="nota">Apagamos sua conta e seus dados pessoais. Peça pelo WhatsApp da barbearia.</p>
    <a class="btn perigo" href="${linkWhats(`Olá! Quero excluir minha conta do site de agendamento (e-mail: ${usuario.email}).`)}" target="_blank" rel="noopener">Pedir exclusão da conta</a>
    <div class="links"><a href="#/">Voltar</a></div>`;
  enviar(app.querySelector('#form-perfil'), async (f) => {
    const completou = !usuario.telefone;
    await dados.atualizarPerfil(usuario.uid, { nome: f.nome.value.trim(), telefone: telefoneValido(f.telefone.value) });
    avisar(completou ? 'Conta pronta! Já pode agendar.' : 'Dados salvos.');
    ir(completou ? '#/' : '#/perfil');
  });

  const formEmail = app.querySelector('#form-email');
  olhoNaSenha(formEmail);
  const novoEmail = conferirEmail(formEmail.email);
  enviar(formEmail, async (f) => {
    const email = novoEmail();
    if (email.toLowerCase() === String(usuario.email).toLowerCase()) throw erroTela('Esse já é o seu e-mail. Digite o e-mail novo.');
    await dados.trocarEmail(email, f.senha.value);
    f.outerHTML = `<p class="sucesso">Pronto! Mandamos um link para <strong>${esc(email)}</strong>. Abra esse e-mail (olhe também o spam) e toque no link para confirmar. Depois, é só entrar no site com o e-mail novo.</p>`;
  }, (e) => ERROS_EMAIL[e?.code] ?? mensagemErro(e));
}

const ERROS_EMAIL = {
  'auth/invalid-credential': 'Senha incorreta.',
  'auth/wrong-password': 'Senha incorreta.',
  'auth/invalid-login-credentials': 'Senha incorreta.',
  'auth/email-already-in-use': 'Esse e-mail já é usado em outra conta.',
  'auth/requires-recent-login': 'Por segurança, saia e entre de novo no site, e tente outra vez.',
};

// ---------- privacidade ----------

export function telaPrivacidade() {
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
