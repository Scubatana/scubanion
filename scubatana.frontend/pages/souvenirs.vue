<script setup lang="ts">
const { album, load } = usePhotos();
const opened = ref<number | null>(null);

onMounted(() => {
	void load().catch(() => undefined);
});
</script>

<template>
	<div class="page">
		<div class="topbar">
			<NuxtLink class="avatar-btn" to="/quetes" aria-label="Retour aux quêtes">
				<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"><path d="M15 5l-7 7 7 7"/></svg>
			</NuxtLink>
			<span class="topbar-title">Mes souvenirs</span>
			<span class="topbar-spacer"></span>
		</div>
		<div class="content">
			<div v-if="album.length > 0" class="album-grid">
				<button v-for="(photo, index) in album" :key="photo.id" class="album-thumb" type="button" :data-photo-id="photo.id" :aria-label="`Ouvrir la photo : ${photo.task}`" @click="opened = index">
					<img :src="photo.src" :alt="photo.task">
				</button>
			</div>
			<p v-else class="gallery-note note-self-centered">Aucune photo pour le moment : les quêtes photo les rangent ici.</p>
		</div>
		<PhotoGallery v-if="opened !== null" :photos="album" :start="opened" @close="opened = null" />
		<BottomNav />
	</div>
</template>

<style scoped>
.album-grid {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: 6px;
}

.album-thumb {
	padding: 0;
	border: none;
	background: none;
	aspect-ratio: 1;
	overflow: hidden;
	border-radius: var(--radius-sm);
}

.album-thumb img {
	width: 100%;
	height: 100%;
	object-fit: cover;
	display: block;
}
</style>
