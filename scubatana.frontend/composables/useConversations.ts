import { ApiError } from "~/utils/apiError";
import { lastReceivedId, itemKey, mergeItems, type Conversation, type ConversationItem, type ConversationsView, type MessageItem, type ThreadPage } from "~/utils/conversations";

export const THREAD_REFRESH_MS = 5_000;

let timer: ReturnType<typeof setTimeout> | null = null;

export function useConversations() {
	const conversations = useState<Conversation[]>("conversations-list", () => []);
	const loaded = useState<boolean>("conversations-loaded", () => false);
	const generation = useState<number>("conversations-generation", () => 0);
	const checkedAt = useState<number>("conversations-checked-at", () => 0);
	const edits = useState<number>("conversations-edits", () => 0);
	const unread = computed(() => conversations.value.reduce((total, conversation) => total + conversation.unread, 0));

	const openId = useState<number | null>("thread-id", () => null);
	const items = useState<ConversationItem[]>("thread-items", () => []);
	const before = useState<string | null>("thread-before", () => null);
	const threadLoaded = useState<boolean>("thread-loaded", () => false);
	// La conversation n'existe plus : ami retiré, blocage ou compte supprimé.
	const gone = useState<boolean>("thread-gone", () => false);
	const readUpTo = useState<number>("thread-read-up-to", () => 0);
	// Change à chaque ouverture et fermeture : une réponse en retard ne s'affiche pas dans un autre fil.
	const visit = useState<number>("thread-visit", () => 0);

	const session = useSession();
	const player = usePlayer();

	watch([session.token, player.player], ([token, currentPlayer]) => {
		if (token === null || currentPlayer === null) {
			reset();
		}
	}, { immediate: true });

	async function load(): Promise<void> {
		const startedAt = generation.value;
		const editedAt = edits.value;
		const view = await useApi().get<ConversationsView>("/me/conversations");

		if (generation.value !== startedAt) {
			return;
		}

		// Un envoi ou une lecture entre-temps est plus récent que cette réponse : on la redemande.
		if (edits.value !== editedAt) {
			return load();
		}

		generation.value++;
		checkedAt.value = Date.now();
		conversations.value = view.conversations;
		loaded.value = true;
	}

	async function loadIfStale(maxAgeMs: number): Promise<void> {
		if (Date.now() - checkedAt.value >= maxAgeMs) {
			await load();
		}
	}

	async function open(id: number): Promise<void> {
		close();
		openId.value = id;
		const current = visit.value;

		try {
			await refresh();
		} finally {
			// Même après une erreur : le fil se rétablit seul quand le réseau revient.
			schedule(current);
		}
	}

	function close(): void {
		if (timer !== null) {
			clearTimeout(timer);
			timer = null;
		}

		visit.value++;
		openId.value = null;
		items.value = [];
		before.value = null;
		threadLoaded.value = false;
		gone.value = false;
		readUpTo.value = 0;
	}

	async function refresh(): Promise<void> {
		const id = openId.value;
		const current = visit.value;

		if (id === null) {
			return;
		}

		const page = await inThread(current, () => useApi().get<ThreadPage>(`/me/conversations/${id}`));

		if (visit.value !== current) {
			return;
		}

		const known = new Set(items.value.map(itemKey));
		const joins = page.items.some((item) => known.has(itemKey(item)));

		if (threadLoaded.value && !joins && page.before !== null) {
			// Plus d'une page est arrivée pendant la pause : on repart de la dernière, sinon il manquerait un morceau au milieu.
			items.value = page.items;
			before.value = page.before;
		} else {
			items.value = mergeItems(items.value, page.items);
			before.value = threadLoaded.value ? before.value : page.before;
		}

		threadLoaded.value = true;
		await markRead(id, current);
	}

	async function loadOlder(): Promise<void> {
		const id = openId.value;
		const cursor = before.value;
		const current = visit.value;

		if (id === null || cursor === null) {
			return;
		}

		const page = await inThread(current, () => useApi().get<ThreadPage>(`/me/conversations/${id}?before=${encodeURIComponent(cursor)}`));

		// Le curseur a changé si le fil est reparti de la dernière page, ou si cette page est déjà chargée.
		if (visit.value === current && before.value === cursor) {
			items.value = mergeItems(page.items, items.value);
			before.value = page.before;
		}
	}

	async function send(body: string): Promise<void> {
		const id = openId.value;
		const current = visit.value;

		if (id === null) {
			return;
		}

		const message = await inThread(current, () => useApi().post<MessageItem>(`/me/conversations/${id}/messages`, { body: body.trim() }));

		if (visit.value === current) {
			items.value = mergeItems(items.value, [message]);
		}

		update(id, { last: message });
	}

	async function markRead(id: number, current: number): Promise<void> {
		const last = lastReceivedId(items.value);

		if (last <= readUpTo.value) {
			return;
		}

		try {
			const result = await useApi().post<{ unread: number }>(`/me/conversations/${id}/read`, { up_to: last });

			if (visit.value === current) {
				readUpTo.value = last;
			}

			update(id, { unread: result.unread });
		} catch {
			// Le fil est affiché : on réessaiera au prochain rafraîchissement.
		}
	}

	function update(id: number, changes: Partial<Conversation>): void {
		edits.value++;
		conversations.value = conversations.value.map((conversation) => (conversation.id === id ? { ...conversation, ...changes } : conversation));
	}

	async function inThread<T>(current: number, request: () => Promise<T>): Promise<T> {
		try {
			return await request();
		} catch (error) {
			if (visit.value === current && error instanceof ApiError && (error.status === 404 || error.status === 409)) {
				gone.value = true;
			}

			throw error;
		}
	}

	// Un rafraîchissement ne part que 5 s après la fin du précédent : sur un réseau lent, ils ne s'empilent pas.
	function schedule(current: number): void {
		if (visit.value !== current || gone.value) {
			return;
		}

		timer = setTimeout(async () => {
			timer = null;

			// Rien à demander quand l'app est en arrière-plan.
			if (!document.hidden) {
				await refresh().catch(() => undefined);
			}

			schedule(current);
		}, THREAD_REFRESH_MS);
	}

	function reset(): void {
		close();
		generation.value++;
		checkedAt.value = 0;
		conversations.value = [];
		loaded.value = false;
	}

	return { conversations, unread, loaded, openId, items, before, threadLoaded, gone, load, loadIfStale, open, close, refresh, loadOlder, send, reset };
}
