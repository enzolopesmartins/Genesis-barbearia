// Menu "Mais" do painel do dono e as telas que ficam dentro dele:
// Empresa, Cadastros, Financeiro, Parâmetros, Aniversariantes, Divulgação e Link personalizado.
import QRCode from 'qrcode';
import { BARBEARIA, FOTOS, PARAMETROS } from './config.js';
import { diaISO } from './agenda.js';
import {
  app, esc, enviar, erroTela, avisar, pegarAviso, ir, icone, toast, linkWhats, numeroWhats,
  duracaoTexto, telefoneTexto,
} from './ui.js';
import { abas, cabecaVoltar, primeiroNome } from './painel-comum.js';
import * as dados from './dados.js';

// Uma linha do menu: ícone colorido, título, explicação e seta
const itemMenu = (href, ico, cor, titulo, det, idDet = '') => `
  <li><a href="${href}"><span class="mm-icone ${cor}">${icone(ico)}</span><span><strong>${titulo}</strong><span class="det"${idDet ? ` id="${idDet}"` : ''}>${det}</span></span></a></li>`;

export async function telaMais() {
  app.innerHTML = `
    ${abas('#/painel/mais')}
    <div class="estreito">
      <h1 class="titulo-mais">Mais</h1>
      <div class="mais-banner">${FOTOS.logo ? `<img src="${encodeURI(FOTOS.logo)}" alt="${esc(BARBEARIA.nome)}" onerror="this.remove()">` : ''}</div>
      <ul class="menu-mais">
        ${itemMenu('#/painel/empresa', 'info', 'verde', 'Empresa', 'Nome, endereço, telefone e Instagram')}
        ${itemMenu('#/painel/cadastros', 'lista', 'oliva', 'Cadastros', 'Serviços, produtos e horários', 'mais-produtos')}
        ${itemMenu('#/painel/financeiro', 'dinheiro', 'roxo', 'Financeiro', 'Caixa e resumo do faturamento')}
        ${itemMenu('#/painel/parametros', 'engrenagem', 'verde-escuro', 'Parâmetros', 'Regras do agendamento pelo site')}
        ${itemMenu('#/painel/aniversariantes', 'presente', 'laranja', 'Aniversariantes', 'Mande parabéns pelo WhatsApp', 'mais-aniver')}
        ${itemMenu('#/painel/divulgacao', 'compartilhar', 'azul', 'Divulgação', 'Link do site e QR code para o balcão')}
        ${itemMenu('#/painel/links', 'link', 'verde', 'Link personalizado', 'Link que já abre com o serviço escolhido')}
        ${itemMenu('#/painel/caixa', 'dinheiro', 'marrom', 'Caixa', 'Dinheiro na gaveta, entradas, retiradas e caixas fechados')}
      </ul>
    </div>`;
  // Avisos rápidos: produtos acabando e aniversariantes de hoje
  const [produtos, clientes] = await Promise.all([dados.listarProdutos().catch(() => []), dados.listarClientes().catch(() => [])]);
  const acabando = produtos.filter((p) => p.estoque <= (p.estoqueMinimo ?? 0));
  const elProd = app.querySelector('#mais-produtos');
  if (elProd && acabando.length) { elProd.textContent = `${acabando.length} ${acabando.length === 1 ? 'produto acabando' : 'produtos acabando'}`; elProd.classList.add('negativo'); }
  const hoje = diaISO(new Date()).slice(5);
  const aniver = clientes.filter((c) => String(c.aniversario ?? '').slice(5) === hoje);
  const elAniver = app.querySelector('#mais-aniver');
  if (elAniver && aniver.length) elAniver.textContent = `🎂 ${aniver.length} ${aniver.length === 1 ? 'faz' : 'fazem'} aniversário hoje`;
}

// ---------- Cadastros e Financeiro: só juntam telas que já existem ----------

export function telaCadastros() {
  app.innerHTML = `
    ${abas('#/painel/cadastros')}
    <div class="estreito">
      ${cabecaVoltar('Cadastros', '#/painel/mais')}
      <ul class="menu-mais">
        ${itemMenu('#/painel/clientes', 'pessoas', 'azul', 'Clientes', 'Lista, ficha e histórico')}
        ${itemMenu('#/painel/servicos', 'tesoura', 'verde', 'Serviços', 'Nome, preço e duração')}
        ${itemMenu('#/painel/produtos', 'caixa', 'marrom', 'Produtos e estoque', 'Cadastrar e repor')}
        ${itemMenu('#/painel/horarios', 'relogio', 'roxo', 'Horários', 'Expediente e horários extras')}
      </ul>
    </div>`;
}

export function telaFinanceiro() {
  app.innerHTML = `
    ${abas('#/painel/financeiro')}
    <div class="estreito">
      ${cabecaVoltar('Financeiro', '#/painel/mais')}
      <ul class="menu-mais">
        ${itemMenu('#/painel/caixa', 'dinheiro', 'verde', 'Caixa', 'Dinheiro na gaveta, entradas, retiradas e caixas fechados')}
        ${itemMenu('#/painel/comandas', 'comanda', 'azul', 'Comandas', 'Tudo o que foi recebido em cada dia')}
        ${itemMenu('#/painel/resumo', 'grafico', 'roxo', 'Resumo', 'Faturamento de serviços e produtos, faltas e mais vendidos')}
      </ul>
    </div>`;
}

// ---------- Empresa ----------

export function telaEmpresa() {
  const b = BARBEARIA;
  const campo = (nome, rotulo, valor, extra = '') => `<label>${rotulo} <input name="${nome}" value="${esc(valor ?? '')}" ${extra}></label>`;
  app.innerHTML = `
    ${abas('#/painel/empresa')}
    <div class="estreito" id="empresa">
      ${pegarAviso()}
      ${cabecaVoltar('Empresa', '#/painel/mais')}
      <p class="sub">O que aparece na página inicial, no rodapé e nas mensagens de WhatsApp.</p>
      <form class="cartao-form" id="form-empresa">
        ${campo('nome', 'Nome da barbearia', b.nome, 'required maxlength="60"')}
        ${campo('telefone', 'Telefone (para mostrar no site)', b.telefone, 'inputmode="tel" maxlength="20" placeholder="(35) 99999-9999"')}
        <label>WhatsApp (só números, com DDD, do jeito que aparece no seu WhatsApp)
          <input name="whatsapp" value="${esc(String(b.whatsapp ?? '').replace(/^55/, ''))}" inputmode="numeric" maxlength="13" placeholder="3599999999"></label>
        ${campo('endereco', 'Endereço', b.endereco, 'maxlength="150"')}
        ${campo('cidade', 'Cidade', b.cidade, 'maxlength="40" placeholder="Andradas/MG"')}
        ${campo('instagram', 'Instagram (sem @, vazio = não mostra)', b.instagram, 'maxlength="40" placeholder="genesisbarbearia"')}
        ${campo('slogan', 'Frase da página inicial', b.slogan, 'maxlength="120"')}
        <label>Sobre a barbearia (vazio = não aparece) <textarea name="sobre" rows="4" maxlength="1500">${esc(b.sobre ?? '')}</textarea></label>
        <p class="erro" hidden></p>
        <button class="btn grande">${icone('check')} Salvar</button>
      </form>
    </div>`;
  enviar(app.querySelector('#form-empresa'), async (f) => {
    const zap = f.whatsapp.value.replace(/\D/g, '');
    if (zap && (zap.length < 10 || zap.length > 13)) throw erroTela('WhatsApp inválido. Coloque o DDD e o número, como 35999999999.');
    const empresa = {
      nome: f.nome.value.trim(),
      telefone: f.telefone.value.trim(),
      whatsapp: zap ? numeroWhats(zap) : '',
      endereco: f.endereco.value.trim(),
      cidade: f.cidade.value.trim(),
      instagram: f.instagram.value.trim().replace(/^@/, ''),
      slogan: f.slogan.value.trim(),
      sobre: f.sobre.value.trim(),
    };
    if (!empresa.nome) throw erroTela('Coloque o nome da barbearia.');
    await dados.salvarEmpresa(empresa);
    dispatchEvent(new Event('empresa-salva')); // atualiza o nome no topo e o rodapé
    avisar('Salvo. Já aparece no site.');
    ir('#/painel/empresa');
  });
}

// ---------- Parâmetros ----------

const OPCOES = {
  antecedenciaMin: [30, 60, 120, 180, 210, 240, 360, 720, 1440],
  cancelarAteMin: [0, 60, 120, 180, 360, 720, 1440],
  diasAFrente: [7, 14, 21, 30, 60],
};
const tempoTexto = (min) => (min >= 1440 ? `${min / 1440} dia${min > 1440 ? 's' : ''}` : duracaoTexto(min));

export function telaParametros() {
  const p = PARAMETROS;
  const opcoes = (nome, texto) => OPCOES[nome].map((v) => `<option value="${v}" ${p[nome] === v ? 'selected' : ''}>${texto(v)}</option>`).join('');
  app.innerHTML = `
    ${abas('#/painel/parametros')}
    <div class="estreito" id="parametros">
      ${pegarAviso()}
      ${cabecaVoltar('Parâmetros', '#/painel/mais')}
      <p class="sub">Regras para o cliente que marca pelo site. Você no painel pode tudo, sem limite.</p>
      <form class="cartao-form" id="form-parametros">
        <label>Antecedência mínima para o cliente marcar
          <select name="antecedenciaMin">${opcoes('antecedenciaMin', tempoTexto)}</select>
          <span class="det">Mais em cima da hora, o site manda ele chamar no WhatsApp.</span></label>
        <label>Até quando o cliente pode cancelar ou remarcar sozinho
          <select name="cancelarAteMin">${opcoes('cancelarAteMin', (v) => (v ? `Até ${tempoTexto(v)} antes` : 'Até a hora do horário'))}</select>
          <span class="det">Depois disso, ele precisa falar com você pelo WhatsApp.</span></label>
        <label>Até quantos dias para frente o cliente pode marcar
          <select name="diasAFrente">${opcoes('diasAFrente', (v) => `${v} dias`)}</select></label>
        <p class="erro" hidden></p>
        <button class="btn grande">${icone('check')} Salvar</button>
      </form>
    </div>`;
  enviar(app.querySelector('#form-parametros'), async (f) => {
    await dados.salvarParametros({
      antecedenciaMin: Number(f.antecedenciaMin.value),
      cancelarAteMin: Number(f.cancelarAteMin.value),
      diasAFrente: Number(f.diasAFrente.value),
    });
    avisar('Parâmetros salvos. Já valem para os clientes.');
    ir('#/painel/parametros');
  });
}

// ---------- Aniversariantes ----------

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
let mesAniver = null; // mês escolhido (1 a 12); começa no mês de hoje

export async function telaAniversariantes() {
  const hoje = diaISO(new Date());
  const mesHoje = Number(hoje.slice(5, 7));
  mesAniver = mesAniver ?? mesHoje;
  app.innerHTML = `
    ${abas('#/painel/aniversariantes')}
    <div class="estreito" id="aniversariantes">
      ${cabecaVoltar('Aniversariantes', '#/painel/mais')}
      <div class="dia-navega">
        <button type="button" class="seta-semana" data-mes="-1" aria-label="Mês anterior">‹</button>
        <strong>${MESES[mesAniver - 1]}</strong>
        <button type="button" class="seta-semana" data-mes="1" aria-label="Próximo mês">›</button>
      </div>
      <div id="aniver-lista"><p class="carregando">Carregando…</p></div>
    </div>`;
  app.querySelectorAll('[data-mes]').forEach((b) => b.addEventListener('click', () => {
    mesAniver = ((mesAniver - 1 + Number(b.dataset.mes) + 12) % 12) + 1;
    telaAniversariantes();
  }));
  const el = app.querySelector('#aniver-lista');
  let clientes;
  try {
    clientes = await dados.listarClientes();
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível carregar os clientes.</p>';
    return;
  }
  // Aniversário guardado como "AAAA-MM-DD" (ano opcional: "0000-MM-DD")
  const doMes = clientes
    .filter((c) => c.aniversario && Number(c.aniversario.slice(5, 7)) === mesAniver)
    .sort((a, b) => a.aniversario.slice(8, 10).localeCompare(b.aniversario.slice(8, 10)) || a.nome.localeCompare(b.nome));
  if (!doMes.length) {
    el.innerHTML = `<p class="vazio">Ninguém faz aniversário em ${MESES[mesAniver - 1].toLowerCase()}. O aniversário se coloca na ficha do cliente.</p>`;
    return;
  }
  const parabens = (c) => `Feliz aniversário, ${primeiroNome(c.nome)}! 🎉 A ${BARBEARIA.nome} deseja muita saúde e sucesso. Vem comemorar com o visual em dia!`;
  el.innerHTML = `
    <ul class="lista-clientes">${doMes.map((c) => {
      const ehHoje = c.aniversario.slice(5) === hoje.slice(5);
      return `
      <li class="${ehHoje ? 'aniver-hoje' : ''}">
        <a class="cliente-linha" href="#/painel/cliente/${esc(c.id)}">
          <span class="avatar aniver-dia">${esc(c.aniversario.slice(8, 10))}</span>
          <span class="cliente-info"><strong>${esc(c.nome)}</strong><span class="det">${ehHoje ? '🎂 Hoje!' : esc(telefoneTexto(c.telefone))}</span></span>
        </a>
        ${c.telefone ? `<a class="btn-icone whats" href="${linkWhats(parabens(c), numeroWhats(c.telefone))}" target="_blank" rel="noopener" aria-label="Mandar parabéns para ${esc(c.nome)} no WhatsApp">${icone('conversa')}</a>` : ''}
      </li>`;
    }).join('')}</ul>`;
}

// ---------- Divulgação e Link personalizado ----------

const linkSite = (rota = '') => `${location.origin}/${rota}`;

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    toast('Link copiado.');
  } catch {
    prompt('Copie o link:', texto);
  }
}

// Botões de um link: copiar, mandar no WhatsApp e (no celular) compartilhar
const botoesLink = (link, texto) => `
  <div class="acoes link-acoes">
    <button type="button" class="btn contorno" data-copiar="${esc(link)}">${icone('link')} Copiar</button>
    <a class="btn contorno" href="${linkWhats(`${texto} ${link}`, '')}" target="_blank" rel="noopener">${icone('conversa')} WhatsApp</a>
    ${navigator.share ? `<button type="button" class="btn contorno" data-compartilhar="${esc(link)}" data-texto="${esc(texto)}">${icone('compartilhar')} Enviar</button>` : ''}
  </div>`;

function ligarBotoesLink(el) {
  el.querySelectorAll('[data-copiar]').forEach((b) => b.addEventListener('click', () => copiar(b.dataset.copiar)));
  el.querySelectorAll('[data-compartilhar]').forEach((b) => b.addEventListener('click', () => {
    navigator.share({ title: BARBEARIA.nome, text: b.dataset.texto, url: b.dataset.compartilhar }).catch(() => {});
  }));
}

export async function telaDivulgacao() {
  const link = linkSite();
  const texto = `Agende seu horário na ${BARBEARIA.nome} pelo site:`;
  app.innerHTML = `
    ${abas('#/painel/divulgacao')}
    <div class="estreito" id="divulgacao">
      ${cabecaVoltar('Divulgação', '#/painel/mais')}
      <p class="sub">Mande o link para os clientes ou imprima o QR code e deixe no balcão.</p>
      <div class="cartao-form">
        <h2>Link do site</h2>
        <p class="link-mostra">${esc(link.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</p>
        ${botoesLink(link, texto)}
      </div>
      <div class="cartao-form qr-cartao">
        <h2>QR code</h2>
        <p class="det">O cliente aponta a câmera do celular e já abre o site.</p>
        <div class="qr-folha" id="qr-folha">
          ${FOTOS.logo ? `<img class="qr-logo" src="${encodeURI(FOTOS.logo)}" alt="" onerror="this.remove()">` : ''}
          <strong>${esc(BARBEARIA.nome)}</strong>
          <canvas id="qr" aria-label="QR code do site"></canvas>
          <span>Aponte a câmera e agende seu horário</span>
        </div>
        <div class="acoes">
          <a class="btn" id="baixar-qr" download="qr-code-${esc(BARBEARIA.nome.toLowerCase().replace(/\s+/g, '-'))}.png">${icone('seta')} Baixar imagem</a>
          <button type="button" class="btn contorno" id="imprimir-qr">Imprimir</button>
        </div>
      </div>
    </div>`;
  ligarBotoesLink(app);
  const canvas = app.querySelector('#qr');
  await QRCode.toCanvas(canvas, link, { width: 220, margin: 1, color: { dark: '#0f2a44', light: '#ffffff' } });
  app.querySelector('#baixar-qr').href = canvas.toDataURL('image/png');
  app.querySelector('#imprimir-qr').addEventListener('click', () => {
    document.body.classList.add('imprimindo-qr');
    print();
    document.body.classList.remove('imprimindo-qr');
  });
}

export async function telaLinks() {
  app.innerHTML = `
    ${abas('#/painel/links')}
    <div class="estreito" id="links">
      ${cabecaVoltar('Link personalizado', '#/painel/mais')}
      <p class="sub">Cada link já abre o agendamento com o serviço escolhido. Bom para o WhatsApp, o Instagram e as promoções.</p>
      <div id="links-lista"><p class="carregando">Carregando…</p></div>
    </div>`;
  const el = app.querySelector('#links-lista');
  let servicos;
  try {
    servicos = await dados.listarServicos();
  } catch (e) {
    console.error(e);
    el.innerHTML = '<p class="erro">Não foi possível carregar os serviços.</p>';
    return;
  }
  if (!servicos.length) {
    el.innerHTML = '<p class="vazio">Nenhum serviço ativo. <a href="#/painel/servicos">Cadastre os serviços</a> primeiro.</p>';
    return;
  }
  el.innerHTML = `
    <div class="cartao-form link-servico">
      <h2>Agendar (escolhe o serviço no site)</h2>
      ${botoesLink(linkSite('#/novo'), `Agende seu horário na ${BARBEARIA.nome}:`)}
    </div>
    ${servicos.map((s) => `
      <div class="cartao-form link-servico">
        <h2><span class="te-ico">${icone('tesoura')}</span> ${esc(s.nome)} <span class="det">${duracaoTexto(s.duracaoMin)}</span></h2>
        ${botoesLink(linkSite(`#/novo/${encodeURIComponent(s.id)}`), `Agende ${s.nome} na ${BARBEARIA.nome}:`)}
      </div>`).join('')}`;
  ligarBotoesLink(el);
}
