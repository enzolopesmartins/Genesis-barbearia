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

Aba do painel (botão Afiações na barra de baixo; o Caixa fica em Mais) para as afiações de alicate, tesoura e afins.
Ela troca a folha escrita à mão por uma folha impressa.

- **Pedidos:** todo pedido novo fica **pendente**. O botão **Finalizar** (na lista ou no pedido)
  pergunta se o cliente pagou no Pix/cartão ou no dinheiro e deixa o pedido **finalizado**. Dá para
  imprimir com o pedido pendente. Novo pedido tem cliente, serviços com quantidade, total no
  Pix/cartão e total no dinheiro.
- **Mensagem:** o dono escreve um texto e manda para todos os clientes das afiações, um toque por
  cliente (o WhatsApp abre com a mensagem pronta e o nome). O texto e quem já foi ficam no aparelho.
- **Relatórios:** por mês, quantos pedidos foram pagos no Pix/cartão e no dinheiro, quanto deu cada
  um e o total de vendas. Conta só os finalizados, pelo dia em que foram pagos. Embaixo, um gráfico de colunas
  com os 12 meses do ano (Pix/cartão e dinheiro empilhados; a altura é o total) e a tabela com os
  valores de cada mês. Tocar numa coluna abre aquele mês no resumo.
- **Serviços:** o dono cadastra cada serviço com o preço no Pix/cartão e no dinheiro. A lista
  começa vazia. As setas ↑ ↓ definem a ordem na folha, e "Aparece na folha" esconde um serviço
  sem apagar.
- **Sino (em Pedidos):** mostra quantos pedidos estão pendentes; tocar abre a lista deles para finalizar.
- **Clientes:** nome e telefone de quem traz para afiar (separados dos clientes da barbearia).
  Tocar no cliente abre uma janela por cima da lista: dados, novo pedido já preenchido, WhatsApp, editar, excluir
  (os pedidos dele continuam) e a lista dos pedidos.
- **Folha impressa:** 72 × 100 mm, sempre uma página (com muitos serviços a letra diminui), preto no
  branco, para bobina térmica de 80 mm. Igual à
  folha de papel, com um versículo no topo que muda a cada pedido: dados do cliente, serviços, valores, cuidados com o alicate, símbolo
  (`public/afiacoes-logo.png`), WhatsApp e endereço. Os versículos e textos fixos ficam em `AFIACOES` no
  `src/config.js`.

Só o dono lê e grava (`afiacaoClientes`, `afiacaoServicos`, `afiacaoPedidos`). Pedido e
cliente podem ser excluídos, com confirmação; serviço só se desativa. O pedido guarda nome e preço dos serviços, então mudar um preço não altera pedidos antigos.

### Imprimir

- **Android:** o botão Imprimir manda a folha direto para a impressora pelo app **RawBT**
  (`src/impressora.js` transforma a folha em imagem nos comandos da impressora). Uma vez só:
  parear a impressora no Bluetooth, instalar o RawBT, escolher a impressora nele (80 mm) e fazer
  o teste de impressão do app.
- **"Imprimir de outro jeito"** (Android) e o botão Imprimir no computador abrem a tela de
  impressão normal: escala 100%, papel 72 × 100 mm, sem "Cabeçalhos e rodapés".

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
| `src/impressora.js` | Impressão direta na térmica pelo app RawBT (Android) |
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
