import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { nextTick, type Ref } from "vue";

let notice: Ref<string>;

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));

afterEach(() => vi.useRealTimers());

it("erases the message after a few seconds, counted from the last one", async () => {
	const wrapper = await mountSuspended(defineComponent({
		setup() {
			notice = useNotice();

			return () => null;
		}
	}));

	notice.value = "Premier";
	await nextTick();
	vi.advanceTimersByTime(3000);
	notice.value = "Second";
	await nextTick();
	vi.advanceTimersByTime(3000);
	expect(notice.value).toBe("Second");

	vi.advanceTimersByTime(1000);
	expect(notice.value).toBe("");

	notice.value = "Troisième";
	await nextTick();
	wrapper.unmount();
	vi.advanceTimersByTime(5000);
	expect(notice.value).toBe("Troisième");
});
