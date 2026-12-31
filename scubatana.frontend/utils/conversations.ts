import type { FriendPlayer } from "./friends";

export type ConversationPlayer = Pick<FriendPlayer, "id" | "pseudo" | "companion">;

export interface MessageItem {
	type: "message";
	id: number;
	mine: boolean;
	body: string;
	sent_at: string;
}

export interface CheerItem {
	type: "cheer";
	id: number;
	mine: boolean;
	sent_at: string;
}

export type ConversationItem = MessageItem | CheerItem;

export interface Conversation {
	// Identifiant de l'amitié.
	id: number;
	unread: number;
	player: ConversationPlayer;
	last: ConversationItem | null;
}

export interface ConversationsView {
	unread: number;
	conversations: Conversation[];
}

export interface ThreadPage {
	items: ConversationItem[];
	before: string | null;
}

export const MESSAGE_MAX = 500;

// Messages et coups de patte viennent de deux tables : leurs identifiants peuvent être égaux.
export function itemKey(item: ConversationItem): string {
	return `${item.type}-${item.id}`;
}

// Réunit deux morceaux du fil sans doublon, dans le même ordre que le serveur.
export function mergeItems(known: ConversationItem[], added: ConversationItem[]): ConversationItem[] {
	const byKey = new Map([...known, ...added].map((item) => [itemKey(item), item]));

	return [...byKey.values()].sort((first, second) => Date.parse(first.sent_at) - Date.parse(second.sent_at)
		|| Number(first.type === "message") - Number(second.type === "message")
		|| first.id - second.id);
}

export function lastReceivedId(items: ConversationItem[]): number {
	return items.reduce((last, item) => (item.type === "message" && !item.mine ? Math.max(last, item.id) : last), 0);
}

// Compte comme le serveur : un emoji simple vaut un caractère, alors que `length` en compte deux.
export function messageLength(text: string): number {
	return [...text.trim()].length;
}

export function messageTime(sentAt: string): string {
	return new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(new Date(sentAt));
}

export function conversationPreview(last: ConversationItem | null): string {
	if (last === null) {
		return "Dis-lui bonjour !";
	}

	if (last.type === "cheer") {
		return last.mine ? "Tu as envoyé un coup de patte" : "T'a envoyé un coup de patte";
	}

	return last.mine ? `Toi : ${last.body}` : last.body;
}

// L'heure pour aujourd'hui, « Hier », le jour de la semaine, puis la date.
export function formatConversationTime(sentAt: string, now: Date = new Date()): string {
	const date = new Date(sentAt);

	if (Number.isNaN(date.getTime())) {
		return "";
	}

	const days = daysBetween(date, now);

	if (days <= 0) {
		return messageTime(sentAt);
	}

	if (days === 1) {
		return "Hier";
	}

	return new Intl.DateTimeFormat("fr-FR", days < 7 ? { weekday: "short" } : { day: "2-digit", month: "2-digit", year: "2-digit" }).format(date);
}

// Le jour écrit au-dessus des messages de cette journée.
export function formatThreadDay(sentAt: string, now: Date = new Date()): string {
	const date = new Date(sentAt);
	const days = daysBetween(date, now);

	if (days <= 1) {
		return days === 1 ? "Hier" : "Aujourd'hui";
	}

	return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) }).format(date);
}

function daysBetween(date: Date, now: Date): number {
	const midnight = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();

	// Arrondi : le jour d'un changement d'heure dure 23 ou 25 heures.
	return Math.round((midnight(now) - midnight(date)) / 86_400_000);
}

// Nom de la ligne pour un lecteur d'écran : il remplace son contenu, il en reprend donc l'essentiel.
export function conversationRowLabel(conversation: Conversation): string {
	const { unread, player, last } = conversation;
	const waiting = unread === 0 ? "" : unread === 1 ? ", 1 message non lu" : `, ${unread} messages non lus`;

	return `${player.pseudo}${waiting}. ${conversationPreview(last)}`;
}

export function unreadBadge(unread: number): string {
	return unread > 99 ? "99+" : String(unread);
}
