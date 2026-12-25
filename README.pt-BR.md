# Exemplo de chat dentro do seu site

Uma loja online com o chat do [AutoTalk](https://autotalk.io) dentro dela. Cada cliente pergunta "Cadê o meu pedido?" e o agente de IA consulta o sistema da própria loja, com uma chave que abre só os pedidos daquele cliente.

[Read it in English](README.md) · [Passo a passo](https://docs.autotalk.io/pt-BR/channels/embedded-chat-tutorial) · [Todos os detalhes](https://docs.autotalk.io/pt-BR/channels/embed-chat-in-your-app)

## Como funciona

1. A Ana faz login na loja e abre o assistente.
2. O backend da loja cria um token para a Ana, com validade de uma hora, e abre com ele uma sessão de chat no AutoTalk.
3. A Ana pergunta do pedido. O agente do AutoTalk chama o servidor MCP da loja com o token da Ana.
4. O servidor MCP vê de quem é o token e responde com os pedidos da Ana, nunca com os do Bruno.

| Arquivo | O que tem nele |
|---|---|
| [`server.js`](server.js) | O servidor MCP, a conferência do token, a sessão do chat e o logout |
| [`public/index.html`](public/index.html) | As duas linhas que põem o chat na página: o iframe e o script |
| [`public/assistant.js`](public/assistant.js) | O script: carregar o chat, entregar a sessão e renovar |
| [`store.js`](store.js), [`login.js`](login.js) | No lugar do seu banco de dados e do seu login |

## Experimente

Você precisa do Node.js 22.9 ou mais novo e de uma conta no AutoTalk. O [tutorial](https://docs.autotalk.io/pt-BR/channels/embedded-chat-tutorial) tem os mesmos passos com mais detalhes, e o que fazer quando algo não funciona.

1. Baixe o código, por aqui ou pelo [tutorial](https://docs.autotalk.io/pt-BR/channels/embedded-chat-tutorial#run-the-shop):

   ```bash
   git clone https://github.com/AutoTalk/embedded-chat-example.git
   cd embedded-chat-example
   npm install
   cp .env.example .env
   ```

2. O AutoTalk chama o servidor MCP pela internet, então dê ao seu computador um endereço público com `https`. Qualquer túnel serve, por exemplo o [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/):

   ```bash
   cloudflared tunnel --url http://localhost:4000
   ```

   Escreva o endereço que ele mostrar no `.env`, em `PUBLIC_URL`. Enquanto o túnel estiver aberto, quem tiver o endereço chega à loja de demonstração: ela só tem dados inventados.

3. No AutoTalk, crie o agente. Em **Ferramentas**, **Servidores MCP**, adicione o endereço com `/mcp` no final e, em **Como faz login**, escolha **Por contato (enviado pela API)**. Salve e publique.
4. Crie um canal **AutoChat** com esse agente e ligue **Canal privado**. O id do canal está no link do chat, na mesma página: é o que vem depois de `/chat/`, até o `?` se houver um. Escreva no `.env`, em `AUTOTALK_CHANNEL_ID`.
5. Em **Integrações > Tokens de API**, crie um token só com a permissão **Conexões** e escreva no `.env`, em `AUTOTALK_API_KEY`.
6. Rode `npm start` e abra http://localhost:4000. Entre como Ana, abra o assistente e pergunte do pedido. Depois faça o mesmo como Bruno, numa janela anônima. Os e-mails são `ana@example.com` e `bruno@example.com`, os dois com a senha `made-up-password`.

`npm test` confere os tokens e o servidor MCP sem precisar de conta no AutoTalk.

## Use no seu app

- Troque o `login.js` pelo seu login e o `store.js` pelo seu banco de dados. Um login de verdade tem o que falta neste: uma senha para cada pessoa, guardada como hash, um limite de tentativas, logins que expiram e um cookie `secure`. Tokens guardados na memória somem quando o servidor reinicia.
- Guarde a chave de API e os tokens do MCP no servidor. O navegador recebe só o token do próprio chat.
- Em cada ferramenta, descubra a pessoa pelo token, nunca pelo que foi escrito no chat.
- Antes do primeiro uso, diga às pessoas o que o assistente pode consultar, e deixe que elas o desconectem quando quiserem: apague os tokens delas e encerre as sessões, como o `signOut` faz.

Licença MIT.
