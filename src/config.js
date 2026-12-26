// Dados da barbearia. O dono muda em Mais > Empresa (fica no Firestore, em
// config/barbearia, e substitui estes ao abrir o site). Estes são os padrões.
export const BARBEARIA = {
  nome: 'Gênesis Barbearia',
  // Aparece no aviso das 3h30: "fale direto com ___"
  nomeDono: 'a gente',
  // Só números, com 55 + DDD, do jeito que o WhatsApp mostra o número
  // (números antigos de MG aparecem sem o 9 da frente no WhatsApp)
  whatsapp: '553597101617',
  // Para mostrar e para o botão "Ligar"
  telefone: '(35) 99710-1617',
  endereco: 'Rua Fernando Avelino Andrade, 460 - Vila Mosconi, Andradas/MG - CEP 37795-000',
  cidade: 'Andradas/MG',
  // Só o nome do perfil, sem @. Vazio = não mostra.
  instagram: '',
  desde: 2016,
  slogan: 'Seu visual no capricho, com hora marcada. Sem fila e sem espera.',
  // Um parágrafo sobre a barbearia e o barbeiro. Vazio = a seção não aparece.
  sobre: '',
};

// Fotos: coloque os arquivos em public/fotos/ e escreva os nomes aqui.
// Enquanto estiver vazio, a página inicial usa um fundo escuro no lugar da foto
// e a galeria não aparece.
export const FOTOS = {
  logo: '/logo.webp',
  // Foto larga, de preferência deitada. Ao trocar a foto, mude o ?v= para o celular baixar a nova.
  capa: '/fotos/capa.webp?v=2',
  galeria: [], // ex.: ['/fotos/corte1.jpg', '/fotos/interior.jpg']
};

// Com um barbeiro só, o site usa sempre o b01 (seção 6 do guia).
export const BARBEIRO_ID = 'b01';

export const BLOCO_MIN = 30;

// Regras do agendamento pelo site. O dono muda em Mais > Parâmetros (fica no
// Firestore, em config/barbearia, e as regras do Firestore conferem). Estes são os padrões.
export const PARAMETROS = {
  // Antecedência mínima para o cliente marcar pelo site; em cima da hora, fala direto com o dono
  antecedenciaMin: 210,
  // Até quanto tempo antes do horário o cliente pode cancelar ou remarcar sozinho (0 = até a hora)
  cancelarAteMin: 0,
  // Quantos dias à frente o cliente pode escolher
  diasAFrente: 14,
};

// O Brasil não usa horário de verão: São Paulo é sempre UTC-3.
export const FUSO = 'America/Sao_Paulo';
export const FUSO_OFFSET = '-03:00';

// Gênesis Afiações (botão Afiações na barra de baixo): rodapé fixo da folha impressa que vai no saquinho com o alicate.
// A logo é opcional: salve em public/afiacoes-logo.png (preto e branco) que ela aparece na folha.
export const AFIACOES = {
  whatsapp: '(35) 99729-0795',
  endereco: ['Rua Fernando Avelino', 'Andrade, 460 - Vila Mosconi', 'Andradas - MG'],
  // Trocou a imagem? Aumente o ?v=, senão o celular mostra a antiga por até 1 hora
  logo: '/afiacoes-logo.png?v=3',
  cuidados: [
    'Evite quedas',
    'Use sempre proteção na ponta',
    'Corte apenas cutículas',
    'Guarde sempre com a mola acionada',
    'Lubrifique o eixo esporadicamente',
    'Esterilize sempre após o uso',
    'Não aqueça em excesso<br>- Autoclave aquecer 121° C por 30 min.<br>- Estufa aquecer 170° C por 60 min.',
    'Guarde limpo, seco e datado da esterilização.',
  ],
  // No topo da folha sai um destes, conforme o pedido (Almeida Corrigida Fiel; alguns são um trecho do versículo).
  // Prefira curtos: até umas 100 letras.
  versiculos: [
    ['O Senhor é o meu pastor, nada me faltará.', 'Salmos 23:1'],
    ['Não temeria mal algum, porque tu estás comigo.', 'Salmos 23:4'],
    ['Na tua presença há fartura de alegrias.', 'Salmos 16:11'],
    ['Quando meu pai e minha mãe me desampararem, o Senhor me recolherá.', 'Salmos 27:10'],
    ['O choro pode durar uma noite, mas a alegria vem pela manhã.', 'Salmos 30:5'],
    ['Perto está o Senhor dos que têm o coração quebrantado.', 'Salmos 34:18'],
    ['Deus é o nosso refúgio e fortaleza, socorro bem presente na angústia.', 'Salmos 46:1'],
    ['Aquietai-vos, e sabei que eu sou Deus.', 'Salmos 46:10'],
    ['Aquele que habita no esconderijo do Altíssimo, à sombra do Onipotente descansará.', 'Salmos 91:1'],
    ['O meu socorro vem do Senhor que fez o céu e a terra.', 'Salmos 121:2'],
    ['Tu me cercaste por detrás e por diante, e puseste sobre mim a tua mão.', 'Salmos 139:5'],
    ['Sara os quebrantados de coração, e lhes ata as suas feridas.', 'Salmos 147:3'],
    ['Irá a minha presença contigo para te fazer descansar.', 'Êxodo 33:14'],
    ['O Senhor teu Deus é contigo, por onde quer que andares.', 'Josué 1:9'],
    ['Não temas, porque eu sou contigo; não te assombres, porque eu sou teu Deus.', 'Isaías 41:10'],
    ['Quando passares pelas águas estarei contigo.', 'Isaías 43:2'],
    ['Com amor eterno te amei.', 'Jeremias 31:3'],
    ['Vinde a mim, todos os que estais cansados e oprimidos, e eu vos aliviarei.', 'Mateus 11:28'],
    ['Eis que eu estou convosco todos os dias.', 'Mateus 28:20'],
    ['Deixo-vos a paz, a minha paz vos dou.', 'João 14:27'],
  ],
};
