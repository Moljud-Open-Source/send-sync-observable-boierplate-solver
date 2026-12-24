# Configurador de sync para o Edge Send

Um site estático (GitHub Pages) que ajuda quem mantém cópias white-label dos repositórios da [Moljud Open Source](https://github.com/Moljud-Open-Source) a deixá-las atualizadas sozinhas.

**Abrir:** https://moljud-open-source.github.io/send-sync-observable-boierplate-solver/

## O que ele faz 

Chancela, Edge Send, Moljud Research e os demais são feitos para serem copiados (fork), receberem a marca de cada organização e continuarem recebendo as novas versões. Cada cópia já tem um workflow, `.github/workflows/sync.yml`, que traz a nova versão quando recebe uma requisição.

Este site gera os **disparos do [Edge Send](https://github.com/Moljud-Open-Source/send)** que fazem essa requisição na hora certa. Para cada repositório você escolhe:

- **A cada commit**: o Send observa a branch (`GET /repos/…/branches/main`) e dispara quando o commit muda;
- **Só em releases**: o Send observa a última release (`GET /repos/…/releases/latest`) e dispara quando a tag muda;
- o repositório da sua cópia, o intervalo de verificação e se a atualização entra como commit direto ou como pull request.

No fim ele entrega um `sends-sync.json`: uma lista de disparos pronta para **Importar disparos em lote** no painel do Send. Cada disparo tem uma condição (`"is": "changed"`) e, quando ela vale, chama `POST /repos/SEU-DONO/SUA-COPIA/dispatches` com `{"event_type":"sync","client_payload":{"script":"…","ref":"…"}}`, onde `ref` é o commit ou a tag que o Send acabou de ver.

Não há backend: tudo roda no navegador, a configuração fica no `localStorage` e o site nunca pede o token. O JSON leva só o nome da credencial (`{{GITHUB_TOKEN}}`), que você cadastra no Send.

## Como usar

1. Abra o site, informe o usuário ou a organização das suas cópias e marque os repositórios.
2. Baixe o `sends-sync.json`.
3. Em cada cópia, habilite os workflows na aba **Actions**.
4. Crie um [fine-grained token](https://github.com/settings/personal-access-tokens/new) com **Contents: Read and write** apenas nos repositórios das cópias, e cadastre-o no Send em **Credenciais** com o nome `GITHUB_TOKEN`.
5. No Send, **Importar disparos em lote** → escolha o arquivo.

A primeira verificação de cada disparo só registra o estado atual; as mudanças seguintes atualizam a cópia.

> O campo `ref` é entendido pelo motor Redoma a partir da versão 0.7.0. Uma cópia com motor mais antigo ignora o campo e traz o que o `sync/sources.ts` dela indica.

## Desenvolvimento

Sem build e sem dependências: `index.html` e a pasta `assets/`.

```bash
npm run dev
```

```bash
npm test
```

Para também validar o JSON gerado com o validador do próprio Edge Send, aponte para um clone dele:

```bash
SEND_VALIDATE=../send/sandbox/validate.ts npm test
```

- `assets/catalog.js`: os repositórios oferecidos e o script de `sync/` de cada um. Um repositório novo do ecossistema entra aqui.
- `assets/generate.js`: transforma a configuração na lista de disparos (roda também no Node, nos testes).
- `assets/app.js` e `assets/style.css`: a página.
- `label/`: a marca (cores e fontes em `theme.css`, logotipos e ícone). É da Moljud e não está sob a licença MIT: veja [LICENSE-BRAND.md](LICENSE-BRAND.md).

## Publicação

**Settings** → **Pages** → **Deploy from a branch** → `main`, pasta `/ (root)`.

## Licença

[MIT](LICENSE) para o código. A marca em `label/` é da Moljud: [LICENSE-BRAND.md](LICENSE-BRAND.md).
