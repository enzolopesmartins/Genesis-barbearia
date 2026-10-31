// Escolhe de onde vêm os dados: Firebase (quando o .env.local existe) ou modo demonstração.
// As telas só usam as funções daqui, então trocar o back-end não muda nenhuma tela.
export const modoDemo = !import.meta.env.VITE_FIREBASE_API_KEY;

const impl = modoDemo ? await import('./dados-demo.js') : await import('./dados-firebase.js');

// Enquanto o back-end não estiver completo, o que faltar avisa no console
const falta = (nome) => impl[nome] ?? (async () => { throw new Error(`${nome}: ainda não feito no Firebase`); });

// Conta
export const observarUsuario = falta('observarUsuario');
export const entrar = falta('entrar');
export const criarConta = falta('criarConta');
export const recuperarSenha = falta('recuperarSenha');
export const sair = falta('sair');
export const atualizarPerfil = falta('atualizarPerfil');

// Serviços
export const listarServicos = falta('listarServicos');
export const salvarServico = falta('salvarServico');

// Horários (expediente, folgas e extras)
export const dadosDoDia = falta('dadosDoDia');
export const getBarbeiro = falta('getBarbeiro');
export const salvarHorarios = falta('salvarHorarios');
export const listarBloqueios = falta('listarBloqueios');
export const criarBloqueio = falta('criarBloqueio');
export const removerBloqueio = falta('removerBloqueio');
export const listarExtras = falta('listarExtras');
export const criarExtra = falta('criarExtra');
export const removerExtra = falta('removerExtra');

// Agendamentos
export const agendar = falta('agendar');
export const meusAgendamentos = falta('meusAgendamentos');
export const getAgendamento = falta('getAgendamento');
export const cancelar = falta('cancelar');
export const remarcar = falta('remarcar');
export const marcarStatus = falta('marcarStatus');
export const observarAgenda = falta('observarAgenda');
