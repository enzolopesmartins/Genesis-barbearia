// Dados da barbearia. Troque pelos de verdade.
export const BARBEARIA = {
  nome: 'Gênesis Barbearia',
  nomeDono: 'meu pai',
  // Só números, com 55 + DDD. Ex.: '5511999998888'
  whatsapp: '5511999999999',
  // TODO confirmar o bairro (Vila Mosconi ou Vila Santa Cecília)
  endereco: 'Rua Fernando Avelino Andrade, 460 - Andradas/MG',
  cidade: 'Andradas/MG',
  // Só o nome do perfil, sem @. Vazio = não mostra.
  instagram: '',
  desde: 2016,
  slogan: 'Corte e barba no capricho, com hora marcada. Sem fila e sem espera.',
  // Um parágrafo sobre a barbearia e o barbeiro. Vazio = a seção não aparece.
  sobre: '',
};

// Fotos: coloque os arquivos em public/fotos/ e escreva os nomes aqui.
// Enquanto estiver vazio, a página inicial usa um fundo escuro no lugar da foto
// e a galeria não aparece.
export const FOTOS = {
  logo: '/logo.webp',
  capa: '/fotos/capa.webp', // foto larga, de preferência deitada
  galeria: [], // ex.: ['/fotos/corte1.jpg', '/fotos/interior.jpg']
};

// Com um barbeiro só, o site usa sempre o b01 (seção 6 do guia).
export const BARBEIRO_ID = 'b01';

export const BLOCO_MIN = 30;

// Agendamento pelo site só com pelo menos 3h30 de antecedência.
// Depois disso, o cliente fala direto com o dono. As regras do Firestore
// (firestore.rules) exigem o mesmo valor: mude nos dois lugares.
export const ANTECEDENCIA_MIN = 210;

// Quantos dias à frente o cliente pode escolher.
export const DIAS_A_FRENTE = 14;

// O Brasil não usa horário de verão: São Paulo é sempre UTC-3.
export const FUSO = 'America/Sao_Paulo';
export const FUSO_OFFSET = '-03:00';
