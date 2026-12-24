// A demo login, without passwords. Your app already has a real one: use it instead.
import {randomUUID} from "node:crypto";
import {customers} from "./store.js";

const logins = new Map();
const cookieOf = (req) => /(?:^|; )login=([\w-]+)/.exec(req.get("cookie") ?? "")?.[1];

export function startLogin(req, res) {
	const customer = customers.find(({id}) => id === req.params.id);
	if (!customer) return res.sendStatus(404);
	const id = randomUUID();
	logins.set(id, customer);
	res.cookie("login", id, {httpOnly: true, sameSite: "lax"}).sendStatus(204);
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
