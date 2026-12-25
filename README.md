# Embedded chat example

An online shop with [AutoTalk](https://autotalk.io)'s chat inside it. Each customer asks "Where is my order?" and the AI agent looks it up in the shop's own system, with a key that opens only that customer's orders.

[Leia em português](README.pt-BR.md) · [Step by step](https://docs.autotalk.io/channels/embedded-chat-tutorial) · [Every detail](https://docs.autotalk.io/channels/embed-chat-in-your-app)

## How it works

1. Ana signs in to the shop and opens the assistant.
2. The shop's backend makes a token for Ana, valid for one hour, and opens a chat session in AutoTalk with it.
3. Ana asks about her order. AutoTalk's agent calls the shop's MCP server with Ana's token.
4. The MCP server looks up whose token it is and answers with Ana's orders, never Bruno's.

| File | What is in it |
|---|---|
| [`server.js`](server.js) | The MCP server, the token check, the chat session and the sign-out |
| [`public/index.html`](public/index.html) | The two lines that put the chat in the page: the iframe and the script |
| [`public/assistant.js`](public/assistant.js) | The script: load the chat, hand over the session, renew it |
| [`store.js`](store.js), [`login.js`](login.js) | Stand-ins for your database and your login |

## Try it

You need Node.js 22.9 or later and an AutoTalk account. The [tutorial](https://docs.autotalk.io/channels/embedded-chat-tutorial) has the same steps with more detail, and what to do when something doesn't work.

1. Get the code, or download it from the [tutorial](https://docs.autotalk.io/channels/embedded-chat-tutorial#run-the-shop):

   ```bash
   git clone https://github.com/AutoTalk/embedded-chat-example.git
   cd embedded-chat-example
   npm install
   cp .env.example .env
   ```

2. AutoTalk calls the MCP server over the internet, so give your computer a public `https` address. Any tunnel works, for example [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/):

   ```bash
   cloudflared tunnel --url http://localhost:4000
   ```

   Write the address it shows in `.env`, as `PUBLIC_URL`. While the tunnel is open, anyone with the address can reach the demo shop: it holds only made-up data.

3. In AutoTalk, create the agent. In **Tools**, **MCP servers**, add the address with `/mcp` at the end, and under **How it signs in** choose **Per contact (sent by API)**. Save and publish.
4. Create an **AutoChat** channel with that agent, and turn on **Private channel**. Its id is in its chat link, on the same page: the part after `/chat/`, up to the `?`. Write it in `.env`, as `AUTOTALK_CHANNEL_ID`.
5. In **Integrations > API Tokens**, create a token with only the **Connections** permission, and write it in `.env`, as `AUTOTALK_API_KEY`.
6. Run `npm start` and open http://localhost:4000. Sign in as Ana, open the assistant and ask where your order is. Then do the same as Bruno, in a private window. Their emails are `ana@example.com` and `bruno@example.com`, both with the password `made-up-password`.

`npm test` checks the tokens and the MCP server without an AutoTalk account.

## Use it in your app

- Replace `login.js` with your login, and `store.js` with your database. A real login has what this one leaves out: a password for each person, kept as a hash, a limit of attempts, logins that expire, and a `secure` cookie. Tokens kept in memory are gone when the server restarts.
- Keep the API key and the MCP tokens on the server. The browser gets only the chat's own token.
- In every tool, take the person from the token, never from what was typed in the chat.
- Tell people what the assistant can look up before they use it, and let them disconnect it whenever they want: delete their tokens and end their sessions, as `signOut` does.

MIT licensed.
