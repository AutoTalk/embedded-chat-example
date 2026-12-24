// AutoTalk's chat in the page: load it, hand over the session, and renew it in time.
// The parts between #region marks are the ones the guide and the video go through.
import {hidePanel, language, showProblem} from "./page.js";

const MINUTE = 60 * 1000;

/** Asks your own backend for a session. The API key never comes to the browser. */
async function newSession() {
	const answer = await fetch("/assistant/session", {method: "POST"});
	if (!answer.ok) throw new Error(`The backend answered ${answer.status}`);
	return answer.json(); // {chatUrl, token, expiresAt}
}

// #region load
const frame = document.querySelector("#assistant");
let session, chatOrigin;

export async function openChat() {
	session = await newSession();
	const url = new URL(session.chatUrl);
	chatOrigin = url.origin;

	url.searchParams.set("parentOrigin", location.origin);
	url.searchParams.set("session", "parent");
	url.searchParams.set("locale", language);
	frame.src = url;
	renewInTime();
}
// #endregion

// #region hand-over
addEventListener("message", (event) => {
	const {origin, source, data} = event;
	if (origin !== chatOrigin) return;
	if (source !== frame.contentWindow) return;

	if (data?.type === "widgetReady") handOver();
	if (data?.type === "sessionExpired") tryAgain();
	if (data?.type === "closeChat") hidePanel();
});

function handOver() {
	const {token} = session;
	frame.contentWindow.postMessage(
		{type: "setSession", token}, chatOrigin,
	);
	handedOverAt = Date.now();
}
// #endregion

// #region renew
let timer;

function renewInTime() {
	const end = Date.parse(session.expiresAt);
	const wait = end - Date.now() - 5 * MINUTE;

	clearTimeout(timer);
	timer = setTimeout(renew, Math.max(wait, MINUTE));
}

async function renew() {
	try {
		session = await newSession();
		handOver();
		renewInTime();
	} catch (error) {
		showProblem(error);
	}
}
// #endregion

// The chat refused the token: open another session, but give up after three refusals in a row.
let refusals = 0, handedOverAt = 0;

function tryAgain() {
	if (Date.now() - handedOverAt > MINUTE) refusals = 0;
	refusals += 1;
	if (refusals > 3) showProblem("The chat refused three sessions in a row");
	else renew();
}
