import { readFileSync } from "node:fs";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { expect, it } from "vitest";
import AppLoader from "~/components/AppLoader.vue";

it("announces what is loading and hides the picture from screen readers", async () => {
	const loader = await mountSuspended(AppLoader);
	expect(loader.get("[role=status]").text()).toBe("Chargement…");
	expect(loader.get(".loader-pet").attributes("aria-hidden")).toBe("true");

	await loader.setProps({ label: "La carte arrive…" });
	expect(loader.text()).toBe("La carte arrive…");
});

it("stands still when animations are reduced", () => {
	const source = readFileSync("components/AppLoader.vue", "utf8");

	expect(source).toMatch(/prefers-reduced-motion: reduce\) \{\s+\.loader-pet img,\s+\.loader-shadow \{\s+animation: none;/);
});
