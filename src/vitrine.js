// Página inicial para quem chega pelo link (antes do login): apresenta a barbearia,
// mostra os serviços com preço e leva para o agendamento.
import { BARBEARIA, FOTOS, ANTECEDENCIA_MIN } from './config.js';
import { textoHorarios } from './agenda.js';
import {
  app, esc, reais, duracaoTexto, linkWhats, icone, guardarDestino, ir, aoSairDaTela,
} from './ui.js';
import * as dados from './dados.js';

const antecedencia = `${Math.floor(ANTECEDENCIA_MIN / 60)}h${ANTECEDENCIA_MIN % 60 || ''}`;

export async function telaVitrine(usuario) {
  const [nome1, ...resto] = BARBEARIA.nome.split(' ');
  const zap = linkWhats(`Olá! Vim pelo site da ${BARBEARIA.nome}.`);
  const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${BARBEARIA.nome}, ${BARBEARIA.endereco}`)}`;
  const capa = FOTOS.capa ? ` style="--capa: url('${encodeURI(FOTOS.capa)}')"` : '';

  app.innerHTML = `
    <section class="hero ${FOTOS.capa ? 'com-foto' : ''}"${capa}>
      ${FOTOS.capa ? `<div class="hero-foto"><img src="${encodeURI(FOTOS.capa)}" alt="Barbeiro da ${esc(BARBEARIA.nome)} fazendo a barba de um cliente" fetchpriority="high"></div>` : ''}
      <div class="hero-conteudo">
        ${FOTOS.logo ? `<img class="hero-logo" src="${encodeURI(FOTOS.logo)}" alt="Logo da ${esc(BARBEARIA.nome)}" width="160" height="160" onerror="this.remove()">` : ''}
        <p class="kicker">${icone('tesoura')} ${[BARBEARIA.desde && `Desde ${BARBEARIA.desde}`, BARBEARIA.cidade && esc(BARBEARIA.cidade)].filter(Boolean).join(' · ') || 'Agendamento online'}</p>
        <h1 class="hero-titulo">${esc(nome1)}${resto.length ? `<span>${esc(resto.join(' '))}</span>` : ''}</h1>
        <p class="hero-slogan">${esc(BARBEARIA.slogan)}</p>
        <div class="hero-botoes">
          <button class="btn grande" data-agendar>${icone('calendario')} Agendar horário</button>
          <a class="btn contorno grande" href="${zap}" target="_blank" rel="noopener">${icone('conversa')} WhatsApp</a>
        </div>
        <ul class="hero-fatos" id="fatos">
          <li>${icone('check')} Agende pelo celular</li>
          <li>${icone('check')} Sem fila</li>
        </ul>
      </div>
    </section>

    <section class="secao" id="servicos">
      <div class="secao-cabeca">
        <p class="kicker">Serviços e preços</p>
        <h2 class="secao-titulo">Escolha o seu serviço</h2>
      </div>
      <div class="grade-servicos" id="lista-servicos"><p class="carregando">Carregando…</p></div>
    </section>

    <section class="secao alt">
      <div class="secao-cabeca">
        <p class="kicker">Como funciona</p>
        <h2 class="secao-titulo">Agendar leva menos de 1 minuto</h2>
      </div>
      <ol class="passos">
        <li><span class="passo-num">1</span><div><strong>Escolha o serviço</strong><p>Veja todos os serviços e preços e escolha o seu.</p></div></li>
        <li><span class="passo-num">2</span><div><strong>Escolha o dia e o horário</strong><p>Só aparecem os horários que estão livres de verdade.</p></div></li>
        <li><span class="passo-num">3</span><div><strong>Pronto, é só vir</strong><p>Você vê seus horários no site e pode remarcar ou cancelar quando quiser.</p></div></li>
      </ol>
      <p class="nota-centro">Pelo site, marque com pelo menos <strong>${antecedencia} de antecedência</strong>. Em cima da hora? <a href="${zap}" target="_blank" rel="noopener">Chame no WhatsApp</a>.</p>
    </section>

    ${FOTOS.galeria.length ? `
      <section class="secao">
        <div class="secao-cabeca">
          <p class="kicker">Galeria</p>
          <h2 class="secao-titulo">Nosso trabalho</h2>
        </div>
        <div class="galeria">
          ${FOTOS.galeria.map((f) => `<img src="${encodeURI(f)}" alt="Foto da ${esc(BARBEARIA.nome)}" loading="lazy">`).join('')}
        </div>
      </section>` : ''}

    ${BARBEARIA.sobre ? `
      <section class="secao alt">
        <div class="secao-cabeca">
          <p class="kicker">Sobre</p>
          <h2 class="secao-titulo">A ${esc(BARBEARIA.nome)}</h2>
        </div>
        <p class="sobre">${esc(BARBEARIA.sobre)}</p>
      </section>` : ''}

    <section class="secao" id="contato">
      <div class="secao-cabeca">
        <p class="kicker">Visite a gente</p>
        <h2 class="secao-titulo">Horário e endereço</h2>
      </div>
      <div class="contato-grade">
        <div class="cartao-info">
          <h3>${icone('relogio')} Horário de funcionamento</h3>
          <dl class="horarios" id="horarios"><dd class="carregando">Carregando…</dd></dl>
        </div>
        <div class="cartao-info">
          <h3>${icone('local')} Onde estamos</h3>
          <p class="endereco">${esc(BARBEARIA.endereco)}</p>
          <div class="botoes-info">
            <a class="btn contorno" href="${mapa}" target="_blank" rel="noopener">${icone('local')} Como chegar</a>
            <a class="btn contorno" href="${zap}" target="_blank" rel="noopener">${icone('conversa')} WhatsApp</a>
            ${BARBEARIA.telefone ? `<a class="btn contorno" href="tel:+55${BARBEARIA.telefone.replace(/\D/g, '')}">${icone('telefone')} Ligar ${esc(BARBEARIA.telefone)}</a>` : ''}
            ${BARBEARIA.instagram ? `<a class="btn contorno" href="https://instagram.com/${encodeURIComponent(BARBEARIA.instagram)}" target="_blank" rel="noopener">${icone('instagram')} @${esc(BARBEARIA.instagram)}</a>` : ''}
          </div>
        </div>
      </div>
    </section>

    <section class="cta-final">
      <h2>Bora dar um trato no visual?</h2>
      <p>Escolha o melhor horário para você, direto pelo celular.</p>
      <button class="btn grande" data-agendar>${icone('calendario')} Agendar meu horário</button>
    </section>

    <div class="barra-fixa" id="barra-fixa" aria-hidden="true">
      <button class="btn" data-agendar tabindex="-1">${icone('calendario')} Agendar horário</button>
      <a class="btn contorno quadrado" href="${zap}" target="_blank" rel="noopener" aria-label="WhatsApp" tabindex="-1">${icone('conversa')}</a>
    </div>`;

  // "Agendar": cliente logado vai direto; visitante entra/cria conta e depois volta para cá
  const agendar = (servicoId) => {
    const destino = servicoId ? `#/novo/${servicoId}` : '#/novo';
    if (usuario) return ir(destino);
    guardarDestino(destino);
    ir('#/entrar');
  };
  const aoClicar = (ev) => {
    const b = ev.target.closest('[data-agendar]');
    if (b) agendar(b.dataset.agendar || null);
  };
  app.addEventListener('click', aoClicar);
  aoSairDaTela(() => app.removeEventListener('click', aoClicar));

  // Barra "Agendar" fixa no rodapé do celular, depois que a primeira tela sai de vista
  const barra = app.querySelector('#barra-fixa');
  const hero = app.querySelector('.hero');
  const obs = new IntersectionObserver(([e]) => {
    const mostrar = !e.isIntersecting;
    barra.classList.toggle('visivel', mostrar);
    barra.setAttribute('aria-hidden', String(!mostrar));
    barra.querySelectorAll('[tabindex]').forEach((el) => { el.tabIndex = mostrar ? 0 : -1; });
  }, { threshold: 0.15 });
  obs.observe(hero);
  aoSairDaTela(() => obs.disconnect());

  carregarServicos(zap);
  carregarHorarios();
}

async function carregarServicos(zap) {
  const el = app.querySelector('#lista-servicos');
  let servicos;
  try {
    servicos = await dados.listarServicos();
  } catch (e) {
    console.error(e);
    servicos = [];
  }
  if (!el.isConnected) return;
  if (!servicos.length) {
    el.innerHTML = `<p class="vazio centro">Os serviços aparecem aqui em breve. Enquanto isso, <a href="${zap}" target="_blank" rel="noopener">fale com a gente no WhatsApp</a>.</p>`;
    return;
  }
  // Tabela de preços, como o quadro da barbearia: só para ver, com um botão único embaixo
  el.innerHTML = `
    <ul class="tabela-precos">
      ${servicos.map((s) => `
        <li>
          <span class="tp-info">
            <span class="tp-nome">${esc(s.nome)}</span>
            <span class="tp-dur">${icone('relogio')} ${duracaoTexto(s.duracaoMin)}</span>
          </span>
          <span class="tp-pontos" aria-hidden="true"></span>
          <span class="tp-preco">${reais(s.preco)}</span>
        </li>`).join('')}
    </ul>
    <button class="btn grande tp-botao" data-agendar>${icone('calendario')} Agendar horário</button>`;

  const menor = Math.min(...servicos.map((s) => s.preco));
  app.querySelector('#fatos')?.insertAdjacentHTML('beforeend', `<li>${icone('check')} A partir de ${reais(menor)}</li>`);
}

async function carregarHorarios() {
  const el = app.querySelector('#horarios');
  const barbeiro = await dados.getBarbeiro().catch(() => null);
  if (!el.isConnected) return;
  const linhas = textoHorarios(barbeiro?.horarios);
  if (!barbeiro || linhas.every((l) => l.horas === 'Fechado')) {
    el.innerHTML = '<dd>Consulte pelo WhatsApp.</dd>';
    return;
  }
  el.innerHTML = linhas.map((l) => `
    <div class="${l.horas === 'Fechado' ? 'fechado' : ''}"><dt>${l.dias}</dt><dd>${l.horas}</dd></div>`).join('');
}
