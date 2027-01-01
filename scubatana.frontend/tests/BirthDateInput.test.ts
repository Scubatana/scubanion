import { mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import BirthDateInput from "~/components/BirthDateInput.vue";

enableAutoUnmount(afterEach);

describe("BirthDateInput", () => {
	const mountInput = async (modelValue = { day: "", month: "", year: "" }) => {
		const wrapper = await mountSuspended(BirthDateInput, { props: { modelValue }, attachTo: document.body });

		return { wrapper, parts: wrapper.findAll("input") };
	};

	it("keeps only digits and moves to the next box once the day is complete", async () => {
		const { wrapper, parts } = await mountInput();

		await parts[0].setValue("1a2");

		expect(wrapper.emitted("update:modelValue")).toEqual([[{ day: "12", month: "", year: "" }]]);
		expect(document.activeElement).toBe(parts[1].element);
	});

	it("goes back to the previous box when erasing an empty one", async () => {
		const { parts } = await mountInput({ day: "12", month: "", year: "" });
		parts[1].element.focus();

		await parts[1].trigger("keydown", { key: "Backspace" });

		expect(document.activeElement).toBe(parts[0].element);
	});

	it("stays in a box that still holds a digit", async () => {
		const { parts } = await mountInput({ day: "12", month: "3", year: "" });
		parts[1].element.focus();

		await parts[1].trigger("keydown", { key: "Backspace" });

		expect(document.activeElement).toBe(parts[1].element);
	});

	it("tells the page that the player pressed Enter", async () => {
		const { wrapper, parts } = await mountInput();

		await parts[2].trigger("keydown", { key: "Enter" });

		expect(wrapper.emitted("enter")).toHaveLength(1);
	});
});
