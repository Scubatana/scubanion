<script setup lang="ts">
import { ApiError, readableMessage } from "~/utils/apiError";
import { MESSAGE_MAX, formatThreadDay, itemKey, messageLength, messageTime, type MessageItem } from "~/utils/conversations";

const route = useRoute();
const router = useRouter();
const id = Number(route.params.id);

const { conversations, loaded, load, items, before, threadLoaded, gone, open, close, refresh, loadOlder, send } = useConversations();
const thread = ref<HTMLElement | null>(null);
const draft = ref("");
const opening = ref(false);
const sending = ref(false);
const loadingOlder = ref(false);
const loadError = ref("");
const actionError = ref("");
const notice = ref("");
const reporting = ref<MessageItem | null>(null);
// Le joueur vient de bloquer son ami depuis cet écran : la conversation est effacée.
const blocked = ref(false);

// Le compteur n'apparaît qu'à l'approche de la limite.
const COUNTER_FROM = MESSAGE_MAX - 50;
const NEAR_BOTTOM_PX = 80;
let atBottom = true;

const friend = computed(() => conversations.value.find((conversation) => conversation.id === id)?.player ?? null);
// Gardé à part : la liste peut se vider pendant que l'écran est encore affiché.
const pseudo = ref("");
const length = computed(() => messageLength(draft.value));
const canSend = computed(() => threadLoaded.value && !sending.value && length.value > 0 && length.value <= MESSAGE_MAX);
const ended = computed(() => gone.value || blocked.value);

// Le jour n'est écrit qu'une fois, au-dessus de son premier élément.
const rows = computed(() => {
	let previous = "";

	return items.value.map((item) => {
		const day = formatThreadDay(item.sent_at);
		const row = { item, key: itemKey(item), day: day === previous ? null : day };

		previous = day;

		return row;
	});
});

watch(friend, (player) => {
	if (player !== null) {
		pseudo.value = player.pseudo;
	}
}, { immediate: true });

function onScroll(): void {
	const element = thread.value;

	if (element !== null) {
		atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_BOTTOM_PX;
	}
}

function scrollToBottom(): void {
	if (thread.value !== null) {
		thread.value.scrollTop = thread.value.scrollHeight;
		atBottom = true;
	}
}

// Le clavier s'ouvre ou la zone de saisie grandit : le fil rétrécit, on garde le dernier message visible.
const resizing = new ResizeObserver(() => {
	if (atBottom) {
		scrollToBottom();
	}
});

watch(thread, (element) => {
	resizing.disconnect();

	if (element !== null) {
		resizing.observe(element);
	}
});

watch(items, async (next, previous) => {
	const element = thread.value;
	const last = next.at(-1);
	const grewBelow = last !== undefined && (previous.length === 0 || itemKey(last) !== itemKey(previous.at(-1)!));
	const grewAbove = previous.length > 0 && next.length > 0 && itemKey(next[0]!) !== itemKey(previous[0]!);
	const height = element?.scrollHeight ?? 0;
	const top = element?.scrollTop ?? 0;

	await nextTick();

	if (grewBelow) {
		// Un joueur qui relit d'anciens messages n'est pas ramené en bas par un nouveau, sauf si c'est le sien.
		if (atBottom || previous.length === 0 || last.mine) {
			scrollToBottom();
		}
	} else if (grewAbove && thread.value !== null) {
		// Les anciens messages poussent le fil vers le bas : on reste sur celui qu'on lisait.
		thread.value.scrollTop = top + thread.value.scrollHeight - height;
	}
});

async function attempt(action: () => Promise<void>): Promise<void> {
	if (opening.value) {
		return;
	}

	opening.value = true;
	loadError.value = "";

	try {
		await action();
	} catch (error) {
		loadError.value = readableMessage(error);
	} finally {
		opening.value = false;
	}
}

async function older(): Promise<void> {
	if (loadingOlder.value) {
		return;
	}

	loadingOlder.value = true;
	actionError.value = "";

	try {
		await loadOlder();
	} catch (error) {
		actionError.value = readableMessage(error);
	} finally {
		loadingOlder.value = false;
	}
}

async function submit(): Promise<void> {
	if (!canSend.value) {
		return;
	}

	const text = draft.value;
	sending.value = true;
	actionError.value = "";
	notice.value = "";

	try {
		await send(text);

		// Ce que le joueur a commencé à écrire pendant l'envoi n'est pas effacé.
		if (draft.value === text) {
			draft.value = "";
		}
	} catch (error) {
		actionError.value = error instanceof ApiError ? (error.fields.body ?? readableMessage(error)) : readableMessage(error);
	} finally {
		sending.value = false;
	}
}

function reportDone(result: { message: string; blocked: boolean }): void {
	reporting.value = null;
	notice.value = result.message;

	if (result.blocked) {
		blocked.value = true;
		close();
		useFriends().load().catch(() => undefined);
	}
}

function goBack(): void {
	if (window.history.state?.back) {
		router.back();
	} else {
		void navigateTo("/chat", { replace: true });
	}
}

onMounted(() => {
	void attempt(() => open(id));

	// Ouvert sans passer par la liste : elle donne le pseudo de l'ami.
	if (!loaded.value) {
		load().catch(() => undefined);
	}
});

onBeforeUnmount(() => {
	resizing.disconnect();
	close();
});
</script>

<template>
	<div class="page">
		<div class="topbar">
			<button class="avatar-btn" type="button" aria-label="Retour" @click="goBack">
				<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>
			</button>
			<h1 class="topbar-title">{{ pseudo || "Conversation" }}</h1>
			<span class="topbar-spacer"></span>
		</div>

		<div v-if="ended" class="content">
			<div class="card stack-tight">
				<p v-if="notice" class="gallery-note ended-note" role="status">{{ notice }}</p>
				<p class="gallery-note ended-note">
					{{ blocked ? `${pseudo || "Ce joueur"} est bloqué, et votre conversation est effacée.` : "Cette conversation n'est plus disponible." }}
				</p>
				<NuxtLink class="btn btn-ghost" to="/chat" replace>Retour aux conversations</NuxtLink>
			</div>
		</div>

		<div v-if="!ended" ref="thread" class="content thread" @scroll.passive="onScroll">
			<div v-if="!threadLoaded && loadError" class="card stack-tight">
				<p class="form-error" role="alert">{{ loadError }}</p>
				<button class="btn btn-ghost" type="button" :disabled="opening" @click="attempt(refresh)">Réessayer</button>
			</div>
			<p v-else-if="!threadLoaded" class="gallery-note thread-note" role="status">Chargement…</p>
			<p v-else-if="items.length === 0" class="gallery-note thread-note">Pas encore de message. Propose une balade à {{ pseudo || "ton ami" }} !</p>

			<button v-if="before !== null" class="btn btn-ghost older-btn" type="button" :disabled="loadingOlder" @click="older">
				{{ loadingOlder ? "Chargement…" : "Messages plus anciens" }}
			</button>

			<ol class="messages" role="log" aria-label="Messages">
				<li v-for="{ item, key, day } in rows" :key="key" class="entry">
					<p v-if="day" class="day">{{ day }}</p>
					<p v-if="item.type === 'cheer'" class="cheer">
						<PawIcon />
						<span>{{ item.mine ? "Tu as envoyé un coup de patte" : `${pseudo || "Ton ami"} t'a envoyé un coup de patte` }} · {{ messageTime(item.sent_at) }}</span>
					</p>
					<div v-else class="line" :class="{ mine: item.mine }">
						<div class="message-bubble">
							<span class="sr-only">{{ item.mine ? "Toi" : pseudo || "Ton ami" }} : </span>
							<span class="body">{{ item.body }}</span>
							<time class="time" :datetime="item.sent_at">{{ messageTime(item.sent_at) }}</time>
						</div>
						<button
							v-if="!item.mine && friend"
							class="report-btn"
							type="button"
							:aria-label="`Signaler le message : ${item.body}`"
							@click="reporting = item"
						>
							<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>
						</button>
					</div>
				</li>
			</ol>
		</div>

		<form v-if="!ended" class="composer" @submit.prevent="submit">
			<p v-if="notice" class="form-notice composer-note" role="status">{{ notice }}</p>
			<p v-if="actionError" class="form-error composer-note" role="alert">{{ actionError }}</p>
			<p v-if="length > COUNTER_FROM" class="composer-note counter" :class="{ over: length > MESSAGE_MAX }">{{ length }} / {{ MESSAGE_MAX }}</p>
			<textarea v-model="draft" rows="1" placeholder="Ton message" aria-label="Ton message" enterkeyhint="enter"></textarea>
			<!-- mousedown.prevent : toucher Envoyer ne ferme pas le clavier. -->
			<button class="send-btn" type="submit" aria-label="Envoyer" :disabled="!canSend" @mousedown.prevent>
				<svg viewBox="0 0 24 24" fill="none" stroke-width="2" aria-hidden="true"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>
			</button>
		</form>

		<ReportSheet
			v-if="reporting && friend"
			:player-id="friend.id"
			:pseudo="friend.pseudo"
			:message="reporting"
			@close="reporting = null"
			@done="reportDone"
		/>
	</div>
</template>

<style scoped>
.sr-only {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip: rect(0 0 0 0);
	white-space: nowrap;
}

h1.topbar-title {
	min-width: 0;
	margin: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.ended-note,
.thread-note {
	max-width: none;
	text-align: center;
}

.thread {
	padding: 4px 16px 12px;
	gap: 12px;
	/* La page garde elle-même la position de lecture : sans ça, le navigateur la corrigerait une deuxième fois. */
	overflow-anchor: none;
}

.older-btn {
	align-self: center;
	width: auto;
	padding: 8px 16px;
	font-size: 13px;
}

.messages {
	display: flex;
	flex-direction: column;
	gap: 8px;
	/* Peu de messages : ils restent en bas, près de la saisie. */
	margin: auto 0 0;
	padding: 0;
	list-style: none;
}

.day,
.cheer {
	margin: 0;
	font-size: 12px;
	color: var(--ink-soft);
	text-align: center;
}

.day {
	padding: 10px 0 8px;
	font-weight: 600;
}

.day::first-letter {
	text-transform: uppercase;
}

.cheer {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	padding: 4px 0;
}

.cheer .paw-icon {
	width: 16px;
	height: 16px;
	color: var(--coral);
}

.line {
	display: flex;
	align-items: center;
	gap: 2px;
}

.line.mine {
	justify-content: flex-end;
}

.message-bubble {
	max-width: 78%;
	padding: 9px 13px;
	border-radius: var(--radius-md);
	border-bottom-left-radius: 4px;
	background: var(--white);
	box-shadow: var(--shadow-soft);
	font-size: 15px;
	line-height: 1.4;
}

.mine .message-bubble {
	border-bottom-left-radius: var(--radius-md);
	border-bottom-right-radius: 4px;
	background: var(--ocean);
	color: var(--white);
}

.body {
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}

.time {
	float: right;
	margin: 5px 0 0 10px;
	font-size: 11px;
	color: var(--ink-soft);
}

.mine .time {
	color: var(--mist);
}

.report-btn {
	flex: 0 0 auto;
	width: 40px;
	height: 40px;
	display: flex;
	align-items: center;
	justify-content: center;
	border: none;
	border-radius: 50%;
	background: none;
	color: var(--ink-soft);
	cursor: pointer;
}

.report-btn svg {
	width: 18px;
	height: 18px;
	fill: currentColor;
}

.composer {
	position: relative;
	z-index: 2;
	display: flex;
	flex-wrap: wrap;
	align-items: flex-end;
	gap: 8px;
	padding: 10px 16px calc(12px + env(safe-area-inset-bottom, 0px));
	background: var(--white);
	border-top: 1px solid var(--mist);
}

.composer-note {
	flex: 1 0 100%;
	margin: 0;
}

.counter {
	font-size: 12px;
	color: var(--ink-soft);
	text-align: right;
}

.counter.over {
	font-weight: 700;
	color: var(--coral-dark);
}

.composer textarea {
	flex: 1;
	min-width: 0;
	min-height: 44px;
	max-height: 120px;
	box-sizing: border-box;
	padding: 11px 14px;
	resize: none;
	/* La zone grandit avec le texte. */
	field-sizing: content;
	border: 1.5px solid var(--mist);
	border-radius: 22px;
	background: var(--paper);
	font-family: 'Inter', sans-serif;
	font-size: 15px;
	line-height: 1.3;
	color: var(--ink);
	outline: none;
}

.composer textarea:focus {
	border-color: var(--ocean);
}

.send-btn {
	flex: 0 0 44px;
	height: 44px;
	display: flex;
	align-items: center;
	justify-content: center;
	border: none;
	border-radius: 50%;
	background: var(--ocean);
	color: var(--white);
	cursor: pointer;
}

.send-btn svg {
	width: 20px;
	height: 20px;
	stroke: currentColor;
}

.send-btn:disabled {
	opacity: 0.45;
	cursor: default;
}
</style>
