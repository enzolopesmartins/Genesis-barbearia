// Pequenas utilidades de tela usadas pela área do cliente e pelo painel.
import { BARBEARIA, PARAMETROS } from './config.js';

export const app = document.getElementById('app');

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const reais = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const duracaoTexto = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`);
export const antecedenciaTexto = () => duracaoTexto(PARAMETROS.antecedenciaMin);
export const statusTexto = (s) => ({ Concluido: 'Concluído' })[s] ?? s;

// Link wa.me com mensagem pronta. Sem número, usa o da barbearia.
export function linkWhats(texto, numero = BARBEARIA.whatsapp) {
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

// Qualquer jeito de digitar -> '(11) 99999-8888'. Devolve null se não tiver DDD + número.
export function formatarTelefone(telefone) {
  let d = String(telefone ?? '').replace(/\D/g, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return null;
}
export const telefoneTexto = (t) => formatarTelefone(t) ?? t ?? '';

// '(11) 99999-8888' -> '5511999998888'
export function numeroWhats(telefone) {
  const d = String(telefone ?? '').replace(/\D/g, '');
  return d.length <= 11 ? '55' + d : d;
}

const MENSAGENS_ERRO = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/invalid-login-credentials': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/email-already-in-use': 'Já existe uma conta com esse e-mail. Tente entrar.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.',
  'auth/network-request-failed': 'Sem conexão. Confira a internet.',
  'auth/missing-password': 'Digite a senha.',
  'auth/user-disabled': 'Essa conta foi desativada. Fale com a barbearia pelo WhatsApp.',
  'auth/account-exists-with-different-credential': 'Esse e-mail já tem conta com senha. Entre com o e-mail e a senha.',
  'auth/popup-closed-by-user': 'A janela do Google foi fechada antes de terminar. Toque de novo em "Entrar com Google".',
  'auth/cancelled-popup-request': 'A janela do Google foi fechada antes de terminar. Toque de novo em "Entrar com Google".',
  'auth/operation-not-allowed': 'Entrar com Google ainda não foi ligado no Firebase.',
  'auth/unauthorized-domain': 'Este endereço do site ainda não foi liberado para entrar com Google.',
  'unavailable': 'Sem conexão. Confira a internet e tente de novo.',
};
export const mensagemErro = (e) => MENSAGENS_ERRO[e?.code] ?? 'Algo deu errado. Tente de novo.';

// Liga o formulário: trava o botão, chama a ação e mostra o erro traduzido
export function enviar(form, acao, traduzir = mensagemErro) {
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const botao = form.querySelector('button[type=submit], button:not([type])');
    const erro = form.querySelector('.erro');
    botao.disabled = true;
    if (erro) erro.hidden = true;
    try {
      await acao(form);
    } catch (e) {
      console.error(e);
      if (erro) {
        erro.textContent = e.mensagem ?? traduzir(e);
        erro.hidden = false;
      }
    }
    if (botao.isConnected) botao.disabled = false;
  });
}

// Erro com texto pronto para a tela
export const erroTela = (mensagem) => Object.assign(new Error(mensagem), { mensagem });

export function marcar(container, botao) {
  container.querySelectorAll('.selecionada').forEach((b) => b.classList.remove('selecionada'));
  botao.classList.add('selecionada');
}

// Mensagem que aparece no topo da próxima tela (ex.: "Agendamento cancelado")
let aviso = '';
export const avisar = (texto) => { aviso = texto; };
export function pegarAviso() {
  const t = aviso;
  aviso = '';
  return t ? `<p class="sucesso">${esc(t)}</p>` : '';
}

let timerToast;
export function toast(texto) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = texto;
  el.classList.add('visivel');
  clearTimeout(timerToast);
  timerToast = setTimeout(() => el.classList.remove('visivel'), 4000);
}

// Para onde levar o visitante depois do login (ex.: o serviço que ele clicou na página inicial)
export function guardarDestino(rota) {
  try { sessionStorage.setItem('destino', rota); } catch { /* sem armazenamento: vai para o início */ }
}
export function pegarDestino() {
  try {
    const rota = sessionStorage.getItem('destino');
    sessionStorage.removeItem('destino');
    return rota;
  } catch {
    return null;
  }
}

// Ícones simples (desenhados aqui mesmo, sem depender de outro site)
const ICONES = {
  tesoura: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  local: '<path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  whatsapp: '<path fill="currentColor" stroke="none" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>',
  fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
  sino: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
  conversa: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  check: '<path d="M5 12.5 10 17l9-10"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/>',
  seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  telefone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  ponto: '<circle cx="12" cy="12" r="3"/>',
  lupa: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  repetir: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  pessoas: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  dinheiro: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v.01M18 14.5v.01"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  alerta: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17.5v.5"/>',
  comanda: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  engrenagem: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  presente: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8S10.5 3 8 3a2.5 2.5 0 0 0 0 5M12 8s1.5-5 4-5a2.5 2.5 0 0 1 0 5"/>',
  compartilhar: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  grafico: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  caixa: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/>',
  cadeado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  olho: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  olhoFechado: '<path d="M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 6.6C3.9 8.3 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
};
export const icone = (nome) => `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONES[nome]}</svg>`;

// Olhinho nos campos de senha: toque para mostrar ou esconder o que foi digitado
export function olhoNaSenha(container) {
  container.querySelectorAll('input[type=password]').forEach((campo) => {
    const caixa = document.createElement('span');
    caixa.className = 'campo-senha';
    campo.replaceWith(caixa);
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'olho';
    const atualizar = () => {
      const visivel = campo.type === 'text';
      botao.innerHTML = icone(visivel ? 'olhoFechado' : 'olho');
      botao.setAttribute('aria-label', visivel ? 'Esconder senha' : 'Mostrar senha');
      botao.setAttribute('aria-pressed', String(visivel));
    };
    botao.addEventListener('click', () => {
      campo.type = campo.type === 'password' ? 'text' : 'password';
      atualizar();
      campo.focus();
    });
    atualizar();
    caixa.append(campo, botao);
  });
}

// ---------- e-mail: formato e erros de digitação nos provedores conhecidos ----------

const DOMINIOS = [
  'gmail.com', 'hotmail.com', 'hotmail.com.br', 'outlook.com', 'outlook.com.br', 'live.com', 'msn.com',
  'yahoo.com', 'yahoo.com.br', 'icloud.com', 'me.com', 'bol.com.br', 'uol.com.br', 'terra.com.br',
  'ig.com.br', 'globo.com', 'globomail.com', 'protonmail.com', 'proton.me',
];

// Quantas letras é preciso trocar para ir de uma palavra à outra
// (duas letras vizinhas trocadas de lugar, como "gmial", contam como um erro só)
function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// { erro } se o e-mail está mal formado; { sugestao } se parece um provedor digitado errado
export function analisarEmail(texto) {
  const email = String(texto ?? '').trim().toLowerCase();
  if (!email) return { erro: 'Digite o seu e-mail.' };
  if (!email.includes('@')) return { erro: 'Falta o @ no e-mail. Exemplo: seunome@gmail.com' };
  const [usuario, dominio = '', ...resto] = email.split('@');
  if (resto.length) return { erro: 'O e-mail tem mais de um @. Confira, por favor.' };
  if (!usuario) return { erro: 'Falta a parte antes do @. Exemplo: seunome@gmail.com' };
  if (/\s/.test(email)) return { erro: 'O e-mail não pode ter espaços.' };
  if (!dominio.includes('.')) {
    const perto = DOMINIOS.find((d) => d.startsWith(`${dominio}.`));
    return perto ? { sugestao: `${usuario}@${perto}` } : { erro: 'Falta o final do e-mail, como .com ou .com.br' };
  }
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(dominio) || dominio.includes('..')) return { erro: 'Confira o e-mail: a parte depois do @ parece errada.' };
  if (DOMINIOS.includes(dominio)) return {};
  const parecido = DOMINIOS
    .map((d) => ({ d, n: distancia(dominio, d) }))
    .filter(({ d, n }) => n > 0 && n <= (d.length > 9 ? 2 : 1) + (dominio.split('.')[0] === d.split('.')[0] ? 1 : 0))
    .sort((a, b) => a.n - b.n)[0];
  return parecido ? { sugestao: `${usuario}@${parecido.d}` } : {};
}

// Liga a verificação num campo de e-mail: mostra a dica ao sair do campo e devolve
// uma função para conferir na hora de enviar (lança o erro com o texto pronto)
export function conferirEmail(campo) {
  const dica = document.createElement('p');
  dica.className = 'dica-email';
  dica.setAttribute('aria-live', 'polite');
  dica.hidden = true;
  (campo.closest('label') ?? campo).after(dica);
  let avisado = null; // e-mail para o qual a sugestão já foi mostrada

  const mostrar = () => {
    const { erro, sugestao } = analisarEmail(campo.value);
    dica.hidden = !erro && !sugestao;
    if (erro) {
      dica.className = 'dica-email erro';
      dica.textContent = erro;
    } else if (sugestao) {
      dica.className = 'dica-email';
      dica.innerHTML = `Você quis dizer <button type="button" class="link">${esc(sugestao)}</button>?`;
      dica.querySelector('button').addEventListener('click', () => {
        campo.value = sugestao;
        dica.hidden = true;
        campo.focus();
      });
      avisado = campo.value.trim().toLowerCase();
    }
    return { erro, sugestao };
  };
  campo.addEventListener('blur', () => { if (campo.value.trim()) mostrar(); });
  campo.addEventListener('input', () => { if (!dica.hidden && !analisarEmail(campo.value).erro) dica.hidden = true; });

  return () => {
    const atual = campo.value.trim().toLowerCase();
    const jaViu = avisado === atual;
    const { erro, sugestao } = mostrar();
    if (erro) throw erroTela(erro);
    // Se a pessoa já viu a sugestão e mandou de novo igual, confia nela (pode ser um e-mail raro de verdade)
    if (sugestao && !jaViu) throw erroTela(`Confira o e-mail: você quis dizer ${sugestao}?`);
    campo.value = atual;
    return atual;
  };
}

// ---------- senha forte (cadastro) ----------

const REGRAS_SENHA = [
  { texto: 'Pelo menos 9 caracteres', ok: (s) => s.length >= 9 },
  { texto: 'Uma letra maiúscula', ok: (s) => /[A-ZÀ-Ý]/.test(s) },
  { texto: 'Um número', ok: (s) => /\d/.test(s) },
  { texto: 'Um caractere especial (ex.: ! @ # $ % & *)', ok: (s) => /[^A-Za-zÀ-ÿ0-9\s]/.test(s) },
];
export const senhaEhForte = (s) => REGRAS_SENHA.every((r) => r.ok(s));

// Lista das regras embaixo do campo, cada uma fica verde conforme a pessoa digita
export function exigirSenhaForte(campo) {
  const lista = document.createElement('ul');
  lista.className = 'regras-senha';
  lista.setAttribute('aria-live', 'polite');
  (campo.closest('label') ?? campo).after(lista);
  const atualizar = () => {
    lista.innerHTML = REGRAS_SENHA.map((r) => {
      const ok = r.ok(campo.value);
      return `<li class="${ok ? 'ok' : ''}">${icone(ok ? 'check' : 'ponto')} ${r.texto}<span class="sr"> ${ok ? '(feito)' : '(falta)'}</span></li>`;
    }).join('');
  };
  campo.addEventListener('input', atualizar);
  atualizar();
  return () => {
    if (!senhaEhForte(campo.value)) {
      lista.classList.add('destacar');
      throw erroTela('A senha ainda não cumpre todas as regras da lista.');
    }
    return campo.value;
  };
}

// Coisas a desligar ao trocar de tela (ex.: a agenda em tempo real do painel)
let limpezas = [];
export const aoSairDaTela = (fn) => limpezas.push(fn);
export function limparTela() {
  limpezas.forEach((fn) => fn());
  limpezas = [];
}

export function ir(rota) {
  if (location.hash === rota) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = rota;
}
