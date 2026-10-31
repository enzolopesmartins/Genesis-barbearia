// Pequenas utilidades de tela usadas pela área do cliente e pelo painel.
import { BARBEARIA, ANTECEDENCIA_MIN } from './config.js';

export const app = document.getElementById('app');

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const reais = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const duracaoTexto = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`);
export const antecedenciaTexto = duracaoTexto(ANTECEDENCIA_MIN);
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
  'auth/invalid-email': 'E-mail inválido.',
  'auth/email-already-in-use': 'Já existe uma conta com esse e-mail. Tente entrar.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.',
  'auth/network-request-failed': 'Sem conexão. Confira a internet.',
  'auth/missing-password': 'Digite a senha.',
  'auth/user-disabled': 'Essa conta foi desativada. Fale com a barbearia pelo WhatsApp.',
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
