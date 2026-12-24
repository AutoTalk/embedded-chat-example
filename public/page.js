// The shop's own page: signing in, the orders, and the button that shows the assistant.
import {openChat} from "./assistant.js";
import {TEXTS} from "./texts.js";

const $ = (selector) => document.querySelector(selector);

/** The chat's language and the page's: en, pt-BR or es. */
export const language = navigator.languages.map((tag) => ({en: "en", pt: "pt-BR", es: "es"})[tag.slice(0, 2)]).find(Boolean) ?? "en";
const texts = TEXTS[language];

document.documentElement.lang = language;
document.title = texts.shop;
for (const node of document.querySelectorAll("[data-text]")) node.textContent = texts[node.dataset.text];

export const hidePanel = () => ($("#panel").hidden = true);
export function showProblem(reason) {
	console.error(reason);
	$("#problem").hidden = false;
}

let loaded = false;
async function showAssistant() {
	$("#panel").hidden = false;
	if (loaded) return; // the chat is loaded once: after that, it is only shown and hidden
	loaded = true;
	await openChat().catch(showProblem);
}

async function start() {
	const me = await fetch("/me");
	if (me.ok) showAccount(await me.json());
	else showSignIn(await (await fetch("/customers")).json());
}

function showSignIn(customers) {
	$("#sign-in").hidden = false;
	$("#customers").replaceChildren(...customers.map(({id, name}) => {
		const button = document.createElement("button");
		button.textContent = name;
		button.addEventListener("click", async () => {
			await fetch(`/sign-in/${id}`, {method: "POST"});
			location.reload();
		});
		return button;
	}));
}

function showAccount({name, orders}) {
	for (const id of ["#account", "#who", "#open"]) $(id).hidden = false;
	$("#name").textContent = name;
	$("#initial").textContent = name[0];
	$("#orders").replaceChildren(...orders.map(({number, item, status}) => {
		const row = document.createElement("li");
		const text = (tag, value) => Object.assign(document.createElement(tag), {textContent: value});
		row.append(text("b", `${texts.order} ${number}`), text("span", texts.items[item] ?? item), text("em", texts.statuses[status] ?? status));
		row.dataset.status = status;
		return row;
	}));
	$("#open").addEventListener("click", showAssistant);
	$("#sign-out").addEventListener("click", async () => {
		await fetch("/sign-out", {method: "POST"});
		location.reload(); // without a session, the chat goes with the page
	});
}

start();
