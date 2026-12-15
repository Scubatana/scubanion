import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import CodeInput from "~/components/CodeInput.vue";

describe("CodeInput", () => {
	it("fills one box per digit and reports the code once complete", async () => {
		const wrapper = await mountSuspended(CodeInput, { props: { modelValue: "" } });

		await wrapper.get("input").setValue("08");
		await wrapper.setProps({ modelValue: "08" });

		expect(wrapper.findAll(".code-box.filled")).toHaveLength(2);
		expect(wrapper.emitted("complete")).toBeUndefined();

		await wrapper.get("input").setValue("Code : 084 673");

		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["084673"]);
		expect(wrapper.emitted("complete")).toEqual([["084673"]]);
	});
});
