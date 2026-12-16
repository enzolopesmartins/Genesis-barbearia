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

// Gênesis Afiações (Mais > Afiações): rodapé fixo da folha impressa que vai no saquinho com o alicate.
// A logo é opcional: salve em public/afiacoes-logo.png (preto e branco) que ela aparece na folha.
export const AFIACOES = {
  whatsapp: '(35) 99729-0795',
  endereco: ['Rua Fernando Avelino', 'Andrade, 460 - Vila Mosconi', 'Andradas - MG'],
  // ?v=2: antes de existir, esse endereço devolvia a página (guardada 1h no celular); a versão força baixar a imagem
  logo: '/afiacoes-logo.png?v=2',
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
};
