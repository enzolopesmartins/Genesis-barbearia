# Site de agendamento da barbearia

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

## Rodar no computador

```bash
npm install
npm run dev
```

Sem o arquivo `.env.local`, o site roda em **modo demonstração**: os dados ficam só no
navegador. Conta de dono para testar o painel: `dono@barbearia.test` / `dono123`.

Para usar o Firebase de verdade, copie `.env.example` para `.env.local` e cole os valores
do `firebaseConfig`.

## Estrutura

| Arquivo | O que faz |
| --- | --- |
| `src/config.js` | Nome, WhatsApp e endereço da barbearia, antecedência e fuso |
| `src/agenda.js` | Cálculo dos horários livres (sem Firebase) |
| `src/dados.js` | Escolhe entre Firebase e modo demonstração |
| `src/dados-demo.js` | Dados de demonstração (localStorage) |
| `src/dados-firebase.js` | Acesso ao Firebase (Auth + Firestore) |
| `src/main.js` | Telas e rotas |
| `firestore.rules` | Regras de segurança do Firestore |

## Histórico

Commits seguem o padrão `ano-mês-dia Implementação: ...` ou `ano-mês-dia Mudança: ...`.
