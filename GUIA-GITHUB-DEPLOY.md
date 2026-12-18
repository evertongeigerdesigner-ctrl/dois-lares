# Guia de Integração com GitHub e Acesso Online Privado — Dois Lares

Este projeto já está preparado para funcionar **online com acesso restrito exclusivamente a quem possui as senhas (`pai` e `mãe`/`mae`)**, mantendo a sincronização em tempo real entre dois celulares e o bloqueio inviolável dos finais de semana.

> **Por que não usar apenas GitHub Pages?**
> O GitHub Pages serve somente arquivos estáticos (sem Node.js). Sem o servidor `servidor.cjs`, as senhas ficariam expostas no código do navegador e as edições não sincronizariam entre o celular do pai e o da mãe. Por isso, o ideal é guardar o código em um **repositório privado no GitHub** e conectá-lo a uma **hospedagem Node.js** (como Render, Railway ou Fly.io).

---

## Passo 1 — Criar repositório privado no GitHub
1. Acesse `https://github.com/new`.
2. Dê um nome ao repositório (ex: `dois-lares`).
3. Marque **Private** (Privado) e clique em **Create repository**.
4. Envie os arquivos da pasta `DoisLares3` para esse repositório (o arquivo `.gitignore` já protege dados locais e arquivos temporários).

## Passo 2 — Publicar no serviço Node.js (ex: Render ou Railway)
1. Crie uma conta gratuita no **Render** (`https://render.com`) ou **Railway** (`https://railway.app`) usando seu GitHub.
2. Crie um novo **Web Service** conectado ao repositório privado `dois-lares`.
3. Configure os comandos:
   - **Build Command:** *(vazio, não há dependências externas)*
   - **Start Command:** `npm start` (ou `node servidor.cjs`)
4. Configure as **Variáveis de Ambiente (Environment Variables)**:
   - `CODE_PAI` = `pai` *(ou outra senha forte de sua preferência)*
   - `CODE_MAE` = `mae` *(aceita `mãe` ou `mae` no login)*
   - `DATA_DIR` = `/data` *(conectado a um disco persistente no provedor para não perder `agenda.json` em reinicializações)*
5. Verifique o endpoint de saúde em `/health` (`{"ok":true}`).

## Passo 3 — Como funciona a segurança online
- Ao acessar o endereço online (qualquer domínio diferente de `localhost` ou `127.0.0.1`), o aplicativo **exibe obrigatoriamente a tela de senha** antes de carregar qualquer dado da família.
- Apenas quem digitar o código `CODE_PAI` ou `CODE_MAE` consegue consultar e editar a agenda (de segunda a quinta-feira).
- Os finais de semana (sexta a domingo) continuam permanentemente bloqueados tanto na interface quanto no servidor.
