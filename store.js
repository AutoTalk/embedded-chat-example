// The demo's data, kept in memory. In your app, these functions ask your own database.
export const customers = [
	{id: "ana", name: "Ana", email: "ana@example.com"},
	{id: "bruno", name: "Bruno", email: "bruno@example.com"},
];

const orders = [
	{userId: "ana", number: 1042, item: "running shoes", status: "out for delivery", arrives: "today"},
	{userId: "ana", number: 1018, item: "water bottle", status: "delivered", arrives: "last week"},
	{userId: "bruno", number: 1057, item: "backpack", status: "being packed", arrives: "Friday"},
	{userId: "bruno", number: 1031, item: "headphones", status: "delivered", arrives: "last week"},
	{userId: "bruno", number: 1009, item: "desk lamp", status: "delivered", arrives: "last month"},
];

export async function ordersOf(userId) {
	return orders.filter((order) => order.userId === userId).map(({userId: _, ...order}) => order);
}

// The tokens of the MCP server, by hash: whoever reads this list can't use them.
const tokens = new Map();

export async function saveToken(hash, {userId, expiresAt}) {
	for (const [old, token] of tokens) if (token.expiresAt < new Date()) tokens.delete(old);
	tokens.set(hash, {userId, expiresAt});
}

export async function findToken(hash) {
	return tokens.get(hash);
}

export async function deleteTokens(userId) {
	for (const [hash, token] of tokens) if (token.userId === userId) tokens.delete(hash);
}
