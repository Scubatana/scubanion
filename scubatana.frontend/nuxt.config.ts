export default defineNuxtConfig({
	compatibilityDate: "2026-01-01",
	ssr: false,
	devServer: {
		host: "0.0.0.0",
		port: 3000
	},
	css: ["~/assets/css/style.css", "~/assets/css/app.css"],
	runtimeConfig: {
		public: {
			apiUrl: process.env.NUXT_PUBLIC_API_URL || "http://localhost:8000",
			manualBorneToken: process.env.NUXT_PUBLIC_MANUAL_BORNE_TOKEN === "true",
			mapTilesUrl: process.env.NUXT_PUBLIC_MAP_TILES_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
		}
	},
	app: {
		head: {
			title: "Scubanion",
			viewport: "width=device-width, initial-scale=1, viewport-fit=cover"
		}
	}
});
