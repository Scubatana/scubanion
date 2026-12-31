<script setup lang="ts">
import { readableMessage } from "~/utils/apiError";
import { conversationPreview, conversationRowLabel, formatConversationTime, unreadBadge } from "~/utils/conversations";

const { conversations, loaded, load } = useConversations();
const loading = ref(false);
const loadError = ref("");

async function refresh(): Promise<void> {
	if (loading.value) {
		return;
	}

	loading.value = true;
	loadError.value = "";

	try {
		await load();
	} catch (error) {
		loadError.value = readableMessage(error);
	} finally {
		loading.value = false;
	}
}

onMounted(refresh);
</script>

<template>
	<div class="page">
		<div class="topbar">
			<span class="topbar-spacer"></span>
			<span class="topbar-title">Chat</span>
			<span class="topbar-spacer"></span>
		</div>
		<div class="content">
			<div v-if="loadError" class="card stack-tight">
				<p class="form-error" role="alert">{{ loadError }}</p>
				<button class="btn btn-ghost" type="button" :disabled="loading" @click="refresh">Réessayer</button>
			</div>

			<div v-if="loaded && conversations.length === 0" class="card empty-state">
				<img class="empty-logo" src="/img/logo.png" alt="">
				<p class="gallery-note empty-note">Tu n'as pas encore d'ami à qui écrire. Ajoute un proche pour organiser vos sorties.</p>
				<NuxtLink class="btn btn-primary" to="/amis">Ajouter un ami</NuxtLink>
			</div>

			<div v-else-if="loaded" class="card conversations">
				<NuxtLink
					v-for="conversation in conversations"
					:key="conversation.id"
					class="chat-row"
					:class="{ unread: conversation.unread > 0 }"
					:to="`/conversation/${conversation.id}`"
					:aria-label="conversationRowLabel(conversation)"
				>
					<span class="friend-avatar-box">
						<CompanionAvatar
							v-if="conversation.player.companion"
							:species="conversation.player.companion.species"
							:color="conversation.player.companion.color"
							:accessories="conversation.player.companion.accessories"
							:name="conversation.player.companion.name"
							:small="true"
						/>
						<img v-else class="friend-fallback" src="/img/logo.png" alt="">
					</span>
					<span class="identity">
						<span class="name">{{ conversation.player.pseudo }}</span>
						<span class="preview">{{ conversationPreview(conversation.last) }}</span>
					</span>
					<span class="col">
						<span v-if="conversation.last" class="time">{{ formatConversationTime(conversation.last.sent_at) }}</span>
						<span v-if="conversation.unread > 0" class="unread-badge">{{ unreadBadge(conversation.unread) }}</span>
					</span>
				</NuxtLink>
			</div>

			<div v-else-if="loading" class="card conversations" role="status" aria-busy="true" aria-label="Chargement de tes conversations">
				<div v-for="row in 3" :key="row" class="chat-row" aria-hidden="true">
					<span class="skeleton skeleton-avatar"></span>
					<span class="identity skeleton-lines">
						<span class="skeleton skeleton-line"></span>
						<span class="skeleton skeleton-line short"></span>
					</span>
				</div>
			</div>
		</div>
		<BottomNav />
	</div>
</template>

<style scoped>
.conversations {
	display: flex;
	flex-direction: column;
	padding: 6px 20px;
}

.chat-row {
	display: flex;
	align-items: center;
	gap: 14px;
	padding: 12px 0;
	border-bottom: 1px solid var(--mist);
	color: inherit;
	text-decoration: none;
}

.chat-row:last-child {
	border-bottom: none;
}

a.chat-row:active {
	opacity: 0.6;
}

.identity {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 2px;
}

.name,
.chat-row .preview {
	max-width: none;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.name {
	font-weight: 600;
	font-size: 15px;
}

.chat-row.unread .preview {
	font-weight: 700;
	color: var(--ink);
}

.chat-row .col {
	flex: 0 0 auto;
}

.friend-avatar-box {
	flex: 0 0 44px;
	width: 44px;
	height: 44px;
	border-radius: 50%;
	background: var(--mist);
	display: flex;
	align-items: center;
	justify-content: center;
	overflow: hidden;
}

.friend-avatar-box :deep(.companion-avatar.small) {
	width: 40px;
	margin-top: 6px;
}

.friend-fallback {
	width: 30px;
	height: 30px;
	object-fit: contain;
}

.empty-state {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 10px;
	text-align: center;
}

.empty-logo {
	width: 72px;
	height: 72px;
	object-fit: contain;
}

.empty-note {
	max-width: none;
}

.empty-state .btn {
	width: auto;
	padding: 10px 20px;
}

.skeleton {
	display: block;
	background: var(--mist);
	animation: skeleton-pulse 1.2s ease-in-out infinite;
}

.skeleton-avatar {
	flex: 0 0 44px;
	height: 44px;
	border-radius: 50%;
}

.skeleton-lines {
	gap: 8px;
}

.skeleton-line {
	height: 12px;
	width: 60%;
	border-radius: 6px;
}

.skeleton-line.short {
	width: 35%;
}

@keyframes skeleton-pulse {
	50% {
		opacity: 0.5;
	}
}

@media (prefers-reduced-motion: reduce) {
	.skeleton {
		animation: none;
	}
}
</style>
