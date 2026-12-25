// The door and the keys, checked without an AutoTalk account: a stand-in answers in its place,
// and a real MCP client does what the agent would do with the token it was given.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {after, before, test} from "node:test";
import {Client, StreamableHTTPClientTransport} from "@modelcontextprotocol/client";
import {saveToken} from "../store.js";

const sessions = []; // what the shop asked AutoTalk for
const ended = [];
let refuse = false;
const autotalk = createServer(async (req, res) => {
	const body = JSON.parse((await req.toArray()).join(""));
	assert.equal(req.headers["x-api-key"], "sk-test");
	if (refuse) return res.writeHead(403).end("{\"error\": \"scope_denied\"}");
	if (req.url.endsWith("/end")) ended.push(body.externalUserId);
	else sessions.push(body);
	res.setHeader("content-type", "application/json");
	res.end(JSON.stringify({token: "wst_chat", chatUrl: "https://app.example.com/c/1/chat/2", expiresAt: new Date(Date.now() + 3_600_000), sessionId: "s", contactId: "c"}));
});

let shop, address;
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)));

before(async () => {
	Object.assign(process.env, {AUTOTALK_API: await listen(autotalk), AUTOTALK_API_KEY: "sk-test", AUTOTALK_CHANNEL_ID: "channel", PUBLIC_URL: "https://shop.example.com"});
	const {app} = await import("../server.js");
	shop = createServer(app);
	address = await listen(shop);
});
after(() => {
	shop.close();
	autotalk.close();
});

const login = (email, password = "made-up-password") => fetch(`${address}/sign-in`, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({email, password})});
async function signIn(id) {
	const answer = await login(`${id}@example.com`);
	return {cookie: answer.headers.get("set-cookie").split(";")[0]};
}
const post = (path, headers) => fetch(address + path, {method: "POST", headers});

/** Signs in, opens the chat, and returns the token that reached AutoTalk. */
async function keyOf(id) {
	const headers = await signIn(id);
	assert.equal((await post("/assistant/session", headers)).status, 200);
	return {headers, token: sessions.at(-1).mcpCredentials[0].accessToken};
}

/** What the agent gets from a tool when it knocks with this token. */
async function ask(token, tool, input = {}) {
	const client = new Client({name: "agent", version: "1.0.0"});
	await client.connect(new StreamableHTTPClientTransport(new URL(`${address}/mcp`), {requestInit: {headers: {authorization: `Bearer ${token}`}}}));
	const {content: [{text}]} = await client.callTool({name: tool, arguments: input});
	await client.close();
	return text;
}
const knock = async (headers = {}) => (await fetch(`${address}/mcp`, {method: "POST", headers: {"content-type": "application/json", ...headers}, body: "{}"})).status;

test("only the right email and password sign in, and a wrong one doesn't say which it was", async () => {
	const answers = await Promise.all([login("ana@example.com", "another"), login("nobody@example.com"), login("ana@example.com", null), login(" Ana@Example.com ")]);
	assert.deepEqual(answers.map(({status}) => status), [401, 401, 401, 204]);
	assert.equal(answers[0].headers.get("set-cookie"), null);
	assert.equal(await answers[0].text(), await answers[1].text());
	assert.equal((await login({toString: 1})).status, 401);
	assert.equal((await fetch(`${address}/sign-in`, {method: "POST"})).status, 401, "nothing was sent");
	const broken = await fetch(`${address}/sign-in`, {method: "POST", headers: {"content-type": "application/json"}, body: "{"});
	assert.doesNotMatch(await broken.text(), /node_modules/, "an error doesn't show where the files are");
});

test("whoever signed in sees only their own page, and a login can't be guessed", async () => {
	const me = (headers) => fetch(`${address}/me`, {headers});
	const [ana, bruno] = await Promise.all(["ana", "bruno"].map(async (id) => (await me(await signIn(id))).json()));
	assert.deepEqual([ana.name, ana.orders.map(({number}) => number)], ["Ana", [1042, 1018]]);
	assert.deepEqual([bruno.name, bruno.orders.map(({number}) => number)], ["Bruno", [1057, 1031, 1009]]);
	assert.deepEqual(Object.keys(ana), ["name", "orders"]);
	for (const headers of [{}, {cookie: "login=ana"}, {cookie: "login=ana@example.com"}]) assert.equal((await me(headers)).status, 401);
	const cookie = (await login("ana@example.com")).headers.get("set-cookie");
	assert.match(cookie, /HttpOnly/);
	assert.match(cookie, /SameSite=Lax/);
	assert.equal((await fetch(`${address}/customers`)).status, 404, "nobody gets the list of customers");
});

test("each person's token opens only their own orders", async () => {
	const [ana, bruno] = [await keyOf("ana"), await keyOf("bruno")];
	assert.match(await ask(ana.token, "list_orders"), /1042/);
	assert.doesNotMatch(await ask(ana.token, "list_orders"), /1057/);
	assert.match(await ask(bruno.token, "list_orders"), /1057/);
});

test("an order number typed in the chat doesn't open somebody else's order", async () => {
	const {token} = await keyOf("ana");
	assert.match(await ask(token, "track_delivery", {order: 1042}), /out for delivery/);
	assert.match(await ask(token, "track_delivery", {order: 1057}), /no order with that number/);
});

test("without a valid token, the door answers 401", async () => {
	assert.equal(await knock(), 401, "no token");
	assert.equal(await knock({authorization: "Bearer made-up"}), 401, "one nobody made");
	await saveToken(createHash("sha256").update("old").digest("hex"), {userId: "ana", expiresAt: new Date(Date.now() - 1)});
	assert.equal(await knock({authorization: "Bearer old"}), 401, "one that has expired");
	const {token} = await keyOf("ana");
	assert.notEqual(await knock({authorization: `Bearer ${token}`}), 401);
});

test("the browser gets the chat's token, and never the API key or the MCP token", async () => {
	const answer = await post("/assistant/session", await signIn("ana"));
	const text = await answer.text();
	assert.deepEqual(Object.keys(JSON.parse(text)), ["chatUrl", "token", "expiresAt"]);
	assert.ok(!text.includes("sk-test") && !text.includes(sessions.at(-1).mcpCredentials[0].accessToken));
});

test("the session says who the person is, from the login", async () => {
	await keyOf("bruno");
	const {mcpCredentials: [{serverUrl}], ...session} = sessions.at(-1);
	assert.deepEqual(session, {externalUserId: "bruno", name: "Bruno", ttlSeconds: 3600});
	assert.equal(serverUrl, "https://shop.example.com/mcp");
	assert.equal((await post("/assistant/session")).status, 401, "nobody signed in");
});

test("signing out ends the chat and every token at once", async () => {
	const {headers, token} = await keyOf("ana");
	assert.equal((await post("/sign-out", headers)).status, 204);
	assert.deepEqual(ended.at(-1), "ana");
	assert.equal(await knock({authorization: `Bearer ${token}`}), 401);
	assert.equal((await post("/assistant/session", headers)).status, 401);
});

test("when AutoTalk refuses, the page hears about it and the terminal says why", async (t) => {
	const log = t.mock.method(console, "error", () => {});
	refuse = true;
	assert.equal((await post("/assistant/session", await signIn("ana"))).status, 502);
	refuse = false;
	assert.deepEqual(log.mock.calls[0].arguments, ["AutoTalk:", 403, "{\"error\": \"scope_denied\"}"]);
});
