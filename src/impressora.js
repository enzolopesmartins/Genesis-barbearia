// Impressão direta na térmica de 80 mm pelo app RawBT (Android): a folha vira uma imagem em
// preto e branco, nos comandos da impressora (ESC/POS), e o RawBT repassa pelo Bluetooth.
const PONTOS_MM = 8; // 203 dpi
const FAIXA = 128; // linhas por comando: impressora barata engasga com a imagem inteira de uma vez
// Papel em branco no fim, dentro da imagem: o fim da folha precisa passar do cortador, e nem toda
// impressora obedece ao comando de avançar
const SOBRA = 20 * PONTOS_MM;

export const temImpressaoDireta = () => /Android/i.test(navigator.userAgent);

const comoDataUrl = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Imagem ${r.status}`);
  const blob = await r.blob();
  return new Promise((ok, erro) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(leitor.result);
    leitor.onerror = () => erro(leitor.error);
    leitor.readAsDataURL(blob);
  });
};

// Desenha o elemento num canvas, levando junto o CSS do site (dentro do SVG nada de fora carrega)
async function desenhar(folha) {
  const { width, height } = folha.getBoundingClientRect();
  const largura = Math.round((width * 25.4) / 96) * PONTOS_MM;
  const altura = Math.round((height * 25.4) / 96) * PONTOS_MM;
  const copia = folha.cloneNode(true);
  await Promise.all([...copia.querySelectorAll('img')].map(async (img) => {
    try { img.src = await comoDataUrl(img.src); } catch { img.remove(); } // sem a logo, imprime o resto
    img.removeAttribute('onerror');
  }));
  const estilo = document.createElement('style');
  estilo.textContent = [...document.styleSheets].flatMap((s) => {
    try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; } // folha de outro site
  }).join('\n');
  const xml = new XMLSerializer();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${width} ${height}"><foreignObject width="100%" height="100%">${xml.serializeToString(estilo)}${xml.serializeToString(copia)}</foreignObject></svg>`;
  const imagem = new Image();
  imagem.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await imagem.decode();
  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, largura, altura);
  c.drawImage(imagem, 0, 0, largura, altura);
  return c.getImageData(0, 0, largura, altura);
}

// Imagem → comandos: ESC @ (zera), GS v 0 por faixa (1 bit por ponto), a sobra em branco e avanço
export function paraEscPos({ data, width, height }) {
  const porLinha = Math.ceil(width / 8);
  const bytes = [0x1b, 0x40];
  const total = height + SOBRA;
  for (let topo = 0; topo < total; topo += FAIXA) {
    const linhas = Math.min(FAIXA, total - topo);
    bytes.push(0x1d, 0x76, 0x30, 0, porLinha & 255, porLinha >> 8, linhas & 255, linhas >> 8);
    for (let y = topo; y < topo + linhas; y++) {
      for (let b = 0; b < porLinha; b++) {
        let byte = 0;
        for (let x = b * 8; y < height && x < Math.min(b * 8 + 8, width); x++) {
          const i = (y * width + x) * 4;
          if ((data[i] + data[i + 1] + data[i + 2]) / 3 < 160) byte |= 128 >> (x % 8);
        }
        bytes.push(byte);
      }
    }
  }
  bytes.push(0x1b, 0x64, 4);
  return bytes;
}

// Sem o RawBT instalado, o Chrome abre a página dele na Play Store
export async function linkRawBT(folha) {
  const bytes = paraEscPos(await desenhar(folha));
  const base64 = btoa(bytes.map((b) => String.fromCharCode(b)).join(''));
  return `intent:base64,${base64}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
}
