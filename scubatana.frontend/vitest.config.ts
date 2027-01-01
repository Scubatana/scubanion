import { defineVitestConfig } from "@nuxt/test-utils/config";

export default defineVitestConfig({
	test: {
		environment: "nuxt",
		include: ["tests/**/*.test.ts"],
		coverage: {
			provider: "v8",
			reporter: ["text", ["lcov", { projectRoot: ".." }]],
			reportsDirectory: "coverage",
			include: ["components/**/*.vue", "composables/**/*.ts", "pages/**/*.vue", "utils/**/*.ts"]
		}
	}
});
