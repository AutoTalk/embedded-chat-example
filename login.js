// A login for the demo, and not for a real app: everybody has the same password, there is no limit of attempts, and a
// login never expires. Its cookie isn't `secure` either, because the demo runs without https. Your app has its own: use it.
import {randomUUID} from "node:crypto";
import {customers} from "./store.js";

export const DEMO_PASSWORD = "made-up-password"; // the same for every customer of the demo

const logins = new Map();
const cookieOf = (req) => /(?:^|; )login=([\w-]+)/.exec(req.get("cookie") ?? "")?.[1];

export function startLogin(req, res) {
	const {email, password} = req.body ?? {};
	const customer = typeof email === "string" && customers.find((one) => one.email === email.trim().toLowerCase());
	// The same answer for both mistakes, or it would tell which emails have an account.
	if (!customer || password !== DEMO_PASSWORD) return res.sendStatus(401);

	const login = randomUUID();
	logins.set(login, {id: customer.id, name: customer.name});
	res.cookie("login", login, {httpOnly: true, sameSite: "lax"}).sendStatus(204);
}

/** Lets the request through with `req.user`, or answers 401. */
export function requireLogin(req, res, next) {
	req.user = logins.get(cookieOf(req));
	if (!req.user) return res.sendStatus(401);
	next();
}

export function endLogin(req, res) {
	logins.delete(cookieOf(req));
	res.clearCookie("login");
}
