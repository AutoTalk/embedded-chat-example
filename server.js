// A small shop with a login, its MCP server, and AutoTalk's chat inside the page.
// The parts between #region marks are the ones the guide shows.
import {createHash, randomBytes} from "node:crypto";
import express from "express";
import {McpServer, createMcpHandler} from "@modelcontextprotocol/server";
import {toNodeHandler} from "@modelcontextprotocol/node";
import {z} from "zod";
import {DEMO_PASSWORD, endLogin, requireLogin, startLogin} from "./login.js";
import {customers, deleteTokens, findToken, ordersOf, saveToken} from "./store.js";

const {AUTOTALK_API_KEY, AUTOTALK_CHANNEL_ID, PUBLIC_URL, PORT = 4000} = process.env;
const AUTOTALK_API = process.env.AUTOTALK_API ?? "https://api.autotalk.io/v1";

const SHOP = {name: "my-shop", version: "1.0.0"};

// #region settings
const MCP_URL = `${PUBLIC_URL}/mcp`; // the same address as in the agent
const SESSIONS_URL = `${AUTOTALK_API}/channels/${AUTOTALK_CHANNEL_ID}/widget_sessions`;
const HEADERS = {"x-api-key": AUTOTALK_API_KEY, "content-type": "application/json"};
const ONE_HOUR = 60 * 60 * 1000;
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
// #endregion

export const app = express();
app.set("env", "production"); // when something fails, visitors don't see where your files are

// ---- 1. The MCP server: what the agent can look up, for one customer at a time

// #region tool
const mcp = createMcpHandler(({authInfo}) => {
	// The token says who it is, never the chat.
	const {userId} = authInfo.extra;
	const server = new McpServer(SHOP);

	server.registerTool("list_orders", {
		description: "The orders of the person in the chat",
	}, async () => {
		const orders = await ordersOf(userId);
		const text = JSON.stringify(orders);
		return {content: [{type: "text", text}]};
	});
	// #endregion

	server.registerTool("track_delivery", {
		description: "Where one order of the person in the chat is",
		inputSchema: z.object({order: z.number().describe("The order's number")}),
	}, async ({order}) => {
		// This number was typed in the chat, so it proves nothing: look only among this person's orders.
		const found = (await ordersOf(userId)).find(({number}) => number === order);
		const text = found ? JSON.stringify(found) : "This person has no order with that number.";
		return {content: [{type: "text", text}]};
	});

	// #region tool
	return server;
});
// #endregion

// #region check
async function checkToken(req, res, next) {
	const header = req.get("authorization") ?? "";
	const token = header.replace("Bearer ", "");
	const owner = await findToken(sha256(token));

	if (!owner || owner.expiresAt < new Date()) {
		return res.sendStatus(401);
	}

	req.auth = {
		token, clientId: "autotalk", scopes: [],
		extra: {userId: owner.userId},
	};
	next();
}
// #endregion

const answerMcp = toNodeHandler(mcp);
app.all("/mcp", checkToken, (req, res) => answerMcp(req, res, req.body));

// ---- 2. The keys: a token for this person, and a chat session that carries it

// #region token
app.post("/assistant/session", requireLogin, openChat);

async function openChat(req, res) {
	// Your login says who it is, never the browser.
	const {id, name} = req.user;

	const token = randomBytes(32).toString("base64url");
	const hash = sha256(token);
	const expiresAt = new Date(Date.now() + ONE_HOUR);

	await saveToken(hash, {userId: id, expiresAt});
	// #endregion

	// #region session
	// POST /v1/channels/CHANNEL_ID/widget_sessions
	const answer = await fetch(SESSIONS_URL, {
		method: "POST",
		headers: HEADERS, // x-api-key: your API key
		body: JSON.stringify({
			externalUserId: id,
			name,
			ttlSeconds: 3600,
			mcpCredentials: [{
				serverUrl: MCP_URL,
				accessToken: token,
				expiresAt,
			}],
		}),
	});
	// #endregion

	// #region answer
	if (!answer.ok) {
		const reason = await answer.text();
		console.error("AutoTalk:", answer.status, reason);
		return res.sendStatus(502);
	}

	const session = await answer.json();
	res.json({
		chatUrl: session.chatUrl,
		token: session.token, // the chat's own token
		expiresAt: session.expiresAt,
	});
}
// #endregion

// ---- 3. When they sign out, everything ends

// #region sign-out
app.post("/sign-out", requireLogin, signOut);

async function signOut(req, res) {
	const {id} = req.user;
	endLogin(req, res); // 1. your app's own login
	await deleteTokens(id); // 2. their MCP tokens

	// 3. their chat, and the token AutoTalk kept
	await fetch(`${SESSIONS_URL}/end`, {
		method: "POST",
		headers: HEADERS,
		body: JSON.stringify({externalUserId: id}),
	}).catch(console.error);

	res.sendStatus(204);
}
// #endregion

// ---- The demo shop itself

app.post("/sign-in", express.json(), startLogin);
app.get("/me", requireLogin, async (req, res) => res.json({name: req.user.name, orders: await ordersOf(req.user.id)}));
app.use(express.static(new URL("public", import.meta.url).pathname));

if (import.meta.filename === process.argv[1]) {
	const missing = Object.entries({AUTOTALK_API_KEY, AUTOTALK_CHANNEL_ID, PUBLIC_URL}).filter(([, value]) => !value).map(([name]) => name);
	app.listen(PORT, () => {
		console.log(`The shop:        http://localhost:${PORT}`);
		console.log(`Its customers:   ${customers.map(({email}) => email).join(" and ")}, both with the password ${DEMO_PASSWORD}`);
		if (PUBLIC_URL) console.log(`Its MCP server:  ${MCP_URL}  (the address to give the agent)`);
		if (missing.length) console.log(`\nThe assistant won't open yet. Missing in .env: ${missing.join(", ")}`);
	});
}
