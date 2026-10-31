// Dados da barbearia. Troque pelos de verdade.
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
  slogan: 'Corte e barba no capricho, com hora marcada. Sem fila e sem espera.',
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

// Agendamento pelo site só com pelo menos 3h30 de antecedência.
// Depois disso, o cliente fala direto com o dono. As regras do Firestore
// (firestore.rules) exigem o mesmo valor: mude nos dois lugares.
export const ANTECEDENCIA_MIN = 210;

// Quantos dias à frente o cliente pode escolher.
export const DIAS_A_FRENTE = 14;

// O Brasil não usa horário de verão: São Paulo é sempre UTC-3.
export const FUSO = 'America/Sao_Paulo';
export const FUSO_OFFSET = '-03:00';
