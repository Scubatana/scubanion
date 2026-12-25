import { formatCount } from "./labels";
import type { CompanionCatalog, Streak, Today } from "./types";

export interface FriendCompanion {
	name: string;
	species: string;
	color: string;
	accessories: string[];
	level: number;
}

export interface FriendPlayer {
	id: number;
	pseudo: string;
	companion: FriendCompanion | null;
	today: Today | null;
	streak: Streak | null;
}

// Coups de patte du jour : envoyé par le joueur à cet ami, et reçu de lui.
export interface CheerStreak {
	days: number;
	record: number;
}

export interface FriendCheer {
	sent: boolean;
	received: boolean;
	streak: CheerStreak;
}

export interface Friendship {
	id: number;
	since: string;
	player: FriendPlayer;
	cheer: FriendCheer;
}

export interface FriendInvitation {
	id: number;
	sent_at: string;
	player: {
		id: number;
		pseudo: string;
	};
}

export interface FriendsView {
	code: string;
	friends: Friendship[];
	received: FriendInvitation[];
	sent: FriendInvitation[];
}

export interface CheerResult extends FriendsView {
	unlocked: string[];
}

export interface FriendQrToken {
	token: string;
	expires_at: string;
}

export function qrRefreshDelay(expiresAt: string, now: number = Date.now()): number {
	const remaining = new Date(expiresAt).getTime() - now;

	if (Number.isNaN(remaining)) {
		return 5_000;
	}

	return Math.max(5_000, remaining - 10_000);
}

export function normalizeFriendCodeInput(input: string): string {
	return input.replace(/[\s-]+/g, "").toUpperCase();
}

export function formatFriendCode(code: string): string {
	const clean = normalizeFriendCodeInput(code);

	if (clean.length !== 8) {
		return clean;
	}

	return `${clean.slice(0, 4)}-${clean.slice(4)}`;
}

export function friendGoalFill(today: Today | null): string {
	if (today === null || today.goal <= 0) {
		return "0%";
	}

	return `${Math.max(0, Math.min(100, Math.round((today.steps / today.goal) * 100)))}%`;
}

export function sortFriendsBySteps(friends: Friendship[]): Friendship[] {
	return [...friends].sort((first, second) => {
		const diff = (second.player.today?.steps ?? -1) - (first.player.today?.steps ?? -1);

		if (diff !== 0) {
			return diff;
		}

		return first.player.pseudo.localeCompare(second.player.pseudo, "fr");
	});
}

export interface PodiumEntry {
	// Lien d'amitié, pour ouvrir la fiche ; null pour le joueur lui-même.
	friendshipId: number | null;
	pseudo: string;
	steps: number;
	companion: FriendCompanion | null;
}

export interface StepsPodium {
	top: PodiumEntry[];
	// Place du joueur quand il n'est pas sur le podium, et pas qu'il lui manque pour y monter.
	myRank: number | null;
	stepsToPodium: number;
}

export const PODIUM_SIZE = 3;

// Classement des pas du jour entre le joueur et ses amis. Les pas masqués et les journées à 0 pas n'y entrent pas.
export function stepsPodium(friends: Friendship[], me: PodiumEntry | null): StepsPodium | null {
	const entries: PodiumEntry[] = friends
		.filter((friendship) => (friendship.player.today?.steps ?? 0) > 0)
		.map((friendship) => ({
			friendshipId: friendship.id,
			pseudo: friendship.player.pseudo,
			steps: friendship.player.today?.steps ?? 0,
			companion: friendship.player.companion,
		}));

	if (me !== null && me.steps > 0) {
		entries.push(me);
	}

	if (entries.length < 2) {
		return null;
	}

	// À égalité, le joueur passe devant : c'est lui qu'on encourage.
	entries.sort((first, second) => second.steps - first.steps || Number(first.friendshipId !== null) - Number(second.friendshipId !== null) || first.pseudo.localeCompare(second.pseudo, "fr"));

	const top = entries.slice(0, PODIUM_SIZE);
	const myIndex = me === null ? -1 : entries.findIndex((entry) => entry.friendshipId === null);
	const outside = myIndex >= PODIUM_SIZE;

	return {
		top,
		myRank: outside ? myIndex + 1 : null,
		stepsToPodium: outside ? (top[PODIUM_SIZE - 1]?.steps ?? 0) - entries[myIndex]!.steps : 0,
	};
}

export function formatFriendSince(since: string): string {
	const [year, month, day] = since.slice(0, 10).split("-").map(Number);

	if (!year || !month || !day) {
		return "";
	}

	return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(new Date(year, month - 1, day));
}

export function friendSpeciesLabel(catalog: CompanionCatalog | null, species: string): string | null {
	return catalog?.species.find((entry) => entry.id === species)?.label ?? null;
}

// Nom du bouton qui ouvre la fiche : il remplace le contenu de la ligne pour un lecteur d'écran, il doit donc en reprendre l'essentiel.
export function friendRowLabel(friendship: Friendship): string {
	const { player, cheer } = friendship;
	const steps = player.today ? `${formatCount(player.today.steps)} pas sur ${formatCount(player.today.goal)}` : "pas masqués";
	const level = player.companion ? `niveau ${player.companion.level}, ` : "";
	const streak = cheer.streak.days > 0 ? `, série de coups de patte de ${formatDays(cheer.streak.days)}` : "";
	const cheered = cheer.received && !cheer.sent ? ", t'a envoyé un coup de patte" : "";

	return `${player.pseudo}, ${level}${steps}${streak}${cheered}. Voir sa fiche`;
}

export function cheerFlame(cheer: FriendCheer): Streak {
	return { days: cheer.streak.days, active: cheer.sent && cheer.received };
}

export function formatDays(days: number): string {
	return days <= 1 ? `${days} jour` : `${days} jours`;
}

// Au-delà de ce nombre d'amis, la liste propose une recherche.
export const FRIEND_SEARCH_FROM = 8;

// Recherche par pseudo, sans tenir compte des majuscules ni des accents (« ines » trouve « Inès »).
export function filterFriends(friends: Friendship[], query: string): Friendship[] {
	const needle = foldForSearch(query.trim());

	if (needle === "") {
		return friends;
	}

	return friends.filter((friendship) => foldForSearch(friendship.player.pseudo).includes(needle));
}

function foldForSearch(text: string): string {
	return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr");
}
