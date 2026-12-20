# Site de agendamento da Gênesis Barbearia

Site com área do cliente (agendar, ver, remarcar e cancelar) e painel do dono, feito com
HTML, CSS e JavaScript (Vite) e Firebase. Segue o "Guia completo: site de agendamento para
barbearia (Firebase)".

## Regras de negócio

- Um barbeiro só (o dono), ID `b01`.
- Expediente padrão: segunda a sábado, 9h–12h e 14h–18h, em blocos de 30 minutos.
- **Antecedência mínima de 3h30** para agendar pelo site. Horários mais em cima da hora
  aparecem com um botão para chamar o dono no WhatsApp.
  O valor fica em `src/config.js` (`ANTECEDENCIA_MIN`) **e** em `firestore.rules`
  (`antecedenciaOk`). Se mudar, mude nos dois.
- Cancelamento livre até a hora marcada.

## Telas

**Cliente:** entrar / criar conta, início com meus agendamentos, novo agendamento,
remarcar, cancelar, perfil e política de privacidade.

**Painel do dono** (`/painel`, só para quem está na coleção `donos`): agenda em linha do
tempo (dia) e lista (semana) em tempo real; marcar horário para quem ligou (cliente da lista
ou novo, também fora do expediente); clientes fixos (toda semana / a cada 15 dias, sempre 12
semanas reservadas); detalhe do atendimento com lembrete no WhatsApp, confirmado, observação,
atendido / faltou / remarcar / cancelar com motivo; lista de clientes com busca, aniversário e
ficha com histórico; receber (comanda com produtos, desconto, dinheiro / PIX / débito /
crédito, duas formas); caixa do dia (entradas, retiradas, conferência e fechamento);
produtos com baixa automática de estoque; quem deve; resumo do período; serviços, horário de
trabalho, horários extras e folgas.

## Gênesis Afiações

Aba do painel (Mais > Gênesis Afiações) para as afiações de alicate, tesoura e afins.
Ela troca a folha escrita à mão por uma folha impressa.

- **Pedidos:** lista com recebido / pronto / entregue. Novo pedido tem cliente, serviços com
  quantidade, total no Pix/cartão e total no dinheiro.
- **Serviços:** o dono cadastra cada serviço com o preço no Pix/cartão e no dinheiro. A lista
  começa vazia. As setas ↑ ↓ definem a ordem na folha, e "Aparece na folha" esconde um serviço
  sem apagar.
- **Clientes:** nome e telefone de quem traz para afiar (separados dos clientes da barbearia).
- **Folha impressa:** 72 × 100 mm, sempre uma página (com muitos serviços a letra diminui), preto no
  branco, para bobina térmica de 80 mm. Igual à
  folha de papel: dados do cliente, serviços, valores, cuidados com o alicate, símbolo
  (`public/afiacoes-logo.png`), WhatsApp e endereço. Os textos fixos ficam em `AFIACOES` no
  `src/config.js`.

Só o dono lê e grava (`afiacaoClientes`, `afiacaoServicos`, `afiacaoPedidos`). Só o pedido
pode ser excluído (botão "Excluir pedido", com confirmação). O pedido guarda nome e preço dos serviços, então mudar um preço não altera pedidos antigos.

### Imprimir

**Como está hoje:** o botão Imprimir abre a tela de impressão do aparelho com a folha pronta.
Na impressora térmica, use escala 100% e desligue "Cabeçalhos e rodapés".

**Próximo passo (impressora chega na sexta, 18/12/2026):**
- Impressora térmica Leopardo de 80 mm, com bobina térmica 80 mm (ex.: 80 × 40). O celular do
  dono é Android.
- Quando chegar:
  1. Fazer a folha de teste da impressora e tirar foto dela e da etiqueta de baixo (modelo e
     tipo de Bluetooth).
  2. Imprimir um pedido pelo site e tirar foto da folha que saiu.
  3. Acertar o tamanho das letras pela foto.
  4. Fazer o botão "Imprimir direto", com um toque e sem a tela de impressão:
     - Se o Bluetooth for **BLE**: Web Bluetooth no Chrome do Android. Na primeira vez escolhe a
       impressora, depois imprime direto.
     - Se for só **Bluetooth clássico**: o app gratuito RawBT recebe a folha e imprime.
- O iPhone não serve para imprimir direto pelo site (o Safari não tem Web Bluetooth).

## Rodar no computador

```bash
npm install
npm run dev
```

O site usa o Firebase configurado no `.env.local` (copie o `.env.example`). Para testar sem
mexer nos dados reais, use o Firebase de teste (abaixo). Conta de dono no teste:
`dono@barbearia.test` / `dono123`.

## Testar com o Firebase de teste (no próprio computador)

Precisa do Java instalado. Nada é criado na internet e não tem custo.

1. Em um terminal: `npm run emulador` (deixe aberto)
2. Em outro terminal: `npm run emulador:dados` (coloca serviços, horário e a conta do dono)
3. `npm run dev:emulador` e abra o endereço que aparecer

Testes das regras de segurança (31 cenários, como "menos de 3h30 é recusado" e
"dois clientes no mesmo horário: só um consegue"):

```bash
npm run testar:regras
```

## Ligar ao Firebase de verdade

1. Criar o projeto no console do Firebase (seção 5 do guia), com login por e-mail e senha e
   banco Firestore em São Paulo.
2. Copiar `.env.example` para `.env.local` e colar os valores do `firebaseConfig`.
3. Publicar as regras e os índices: `firebase deploy --only firestore`.
4. Criar as contas de dono pelo site e, no console, o documento `donos/{uid}` de cada uma.
5. No painel: cadastrar os serviços e conferir o horário de trabalho.

## Publicar

O site fica em **https://genesisbarbearia.web.app**. O endereço antigo
(`genesis-barbearia.web.app`) só redireciona para o novo (pasta `redirecionar/`).

```bash
npm run build
npx firebase deploy --only hosting:principal
```

Regras do banco: `npx firebase deploy --only firestore`.

## Estrutura

| Arquivo | O que faz |
| --- | --- |
| `src/config.js` | Nome, WhatsApp e endereço da barbearia, antecedência e fuso |
| `src/agenda.js` | Cálculo dos horários livres (sem Firebase) |
| `src/dados.js` | Ponto único de acesso aos dados (usa o Firebase) |
| `src/dados-firebase.js` | Acesso ao Firebase (login, agenda em tempo real, cadastros) |
| `src/main.js` | Rotas: decide entre área do cliente e painel |
| `src/cliente.js` | Telas do cliente: login, início, novo agendamento, remarcar, perfil, privacidade |
| `src/painel.js` | Painel do dono: agenda em linha do tempo, detalhe do atendimento, remarcar, serviços, horários, extras e folgas |
| `src/painel-marcar.js` | Dono marca horário (cliente da lista ou novo, fora do expediente, cliente fixo) |
| `src/painel-clientes.js` | Lista de clientes com busca e ficha do cliente (histórico, WhatsApp) |
| `src/painel-caixa.js` | Receber (comanda), caixa do dia, produtos e estoque, resumo e menu Mais |
| `src/painel-afiacoes.js` | Gênesis Afiações: pedidos, clientes, serviços e folha impressa |
| `src/painel-comum.js` | Abas do painel, textos de data e mensagens prontas de WhatsApp |
| `src/seletor.js` | Escolha de dia e horário (usado no agendar e no remarcar) |
| `src/ui.js` | Utilidades de tela (formatação, WhatsApp, avisos) |
| `public/` | Ícone e manifesto (adicionar à tela inicial do celular) |
| `firestore.rules` | Regras de segurança do Firestore |
| `testes/regras.test.mjs` | Testes das regras de segurança |
| `scripts/dados-iniciais.mjs` | Dados de exemplo para o Firebase de teste |

## Histórico

Commits seguem o padrão `ano-mês-dia Implementação: ...` ou `ano-mês-dia Mudança: ...`.
