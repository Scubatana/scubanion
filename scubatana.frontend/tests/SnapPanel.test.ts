import { mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";
import SnapPanel from "~/components/SnapPanel.vue";
import { fakePanelLayout, type PanelLayout } from "./panelLayout";

enableAutoUnmount(afterEach);

const row = vi.fn();
const frames: FrameRequestCallback[] = [];
let layout: PanelLayout;

describe("SnapPanel", () => {
	beforeEach(() => {
		layout = { screen: 800, above: 90, below: 700, header: 60, content: 140 };
		fakePanelLayout(layout);
		row.mockReset();
		Element.prototype.setPointerCapture = vi.fn();
		vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
			frames.push(callback);

			return frames.length;
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	const mountPanel = async (props = {}) => {
		const above = document.createElement("div");
		const below = document.createElement("div");
		above.className = "above";
		below.className = "below";

		return mountSuspended(SnapPanel, {
			attachTo: document.body,
			props: { title: "Sur la carte", above, below, ...props },
			slots: { default: () => h("button", { class: "row", onClick: row }, "Parc") }
		});
	};

	type Panel = Awaited<ReturnType<typeof mountPanel>>;

	const send = (panel: Panel, selector: string, type: string, clientY: number, time: number, options = {}) => {
		const event = new PointerEvent(type, { pointerId: 1, isPrimary: true, button: 0, clientX: 100, clientY, bubbles: true, ...options });
		Object.defineProperty(event, "timeStamp", { value: time });
		panel.get(selector).element.dispatchEvent(event);
		frames.splice(0).forEach((frame) => frame(time));
	};
	const drag = async (panel: Panel, from: number, to: number, duration: number, selector = ".panel-handle", end = "pointerup") => {
		send(panel, selector, "pointerdown", from, 1000);
		[0.25, 0.5, 0.75, 1].forEach((part) => send(panel, selector, "pointermove", from + (to - from) * part, 1000 + duration * part));
		send(panel, selector, end, to, 1000 + duration);
		await nextTick();
	};
	const snap = (panel: Panel) => panel.get(".panel").classes().find((name) => ["collapsed", "middle", "open"].includes(name));
	const shown = (panel: Panel) => {
		const element = panel.get(".panel").element as HTMLElement;

		return Number.parseFloat(element.style.height) - Number(/, (-?[\d.]+)px/.exec(element.style.transform)?.[1]);
	};
	const click = (panel: Panel, selector: string) => panel.get(selector).element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));

	it("sits on the bar with its whole header visible", async () => {
		const panel = await mountPanel();

		expect((panel.get(".panel-layer").element as HTMLElement).style.bottom).toBe("100px");
		expect(shown(panel)).toBe(60);
	});

	it("opens right below what is at the top of the screen", async () => {
		const panel = await mountPanel({ snap: "open" });

		expect(shown(panel)).toBe(600);
	});

	it("follows the finger, without any transition", async () => {
		const panel = await mountPanel();
		send(panel, ".panel-handle", "pointerdown", 650, 0);
		send(panel, ".panel-handle", "pointermove", 640, 16);
		send(panel, ".panel-handle", "pointermove", 440, 300);

		expect(shown(panel)).toBe(264);
		expect((panel.get(".panel").element as HTMLElement).style.transition).toContain("none");
	});

	it("counts the whole way of a quick gesture that gives few events", async () => {
		const panel = await mountPanel({ snap: "open" });
		send(panel, ".panel-handle", "pointerdown", 150, 0);
		send(panel, ".panel-handle", "pointermove", 300, 16);
		send(panel, ".panel-handle", "pointerup", 690, 32);
		await nextTick();

		expect(snap(panel)).toBe("collapsed");
	});

	it("goes to the nearest stop after a slow move", async () => {
		const panel = await mountPanel();
		await drag(panel, 650, 480, 2000);
		expect(snap(panel)).toBe("middle");

		await drag(panel, 430, 400, 2000);
		expect(snap(panel)).toBe("middle");

		await drag(panel, 430, 150, 2000);
		expect(snap(panel)).toBe("open");
	});

	it("goes to the next stop after a short and quick move", async () => {
		const panel = await mountPanel();
		await drag(panel, 650, 600, 40);
		expect(snap(panel)).toBe("middle");

		await drag(panel, 430, 480, 40);
		expect(snap(panel)).toBe("collapsed");
	});

	it("changes stop once for each tap", async () => {
		const panel = await mountPanel();

		for (const expected of ["middle", "open", "collapsed"]) {
			send(panel, ".panel-handle", "pointerdown", 650, 0);
			send(panel, ".panel-handle", "pointerup", 650, 50);
			click(panel, ".panel-handle");
			await nextTick();
			expect(snap(panel)).toBe(expected);
		}
	});

	it("does not take the click that ends a move for a tap", async () => {
		const panel = await mountPanel();
		await drag(panel, 650, 480, 2000);
		click(panel, ".panel-handle");
		await nextTick();

		expect(snap(panel)).toBe("middle");
	});

	it("does not press a row when the move starts on it, then lets the next tap through", async () => {
		const panel = await mountPanel({ snap: "middle" });
		await drag(panel, 500, 300, 2000, ".row");
		click(panel, ".row");
		expect(row).not.toHaveBeenCalled();

		send(panel, ".row", "pointerdown", 300, 5000);
		send(panel, ".row", "pointerup", 300, 5050);
		click(panel, ".row");
		expect(row).toHaveBeenCalledOnce();
	});

	it("lets the next tap through when the list was scrolled after a move", async () => {
		const panel = await mountPanel({ snap: "middle" });
		await drag(panel, 430, 150, 2000);
		panel.get(".panel-body").element.scrollTop = 80;
		send(panel, ".row", "pointerdown", 300, 5000);
		click(panel, ".row");

		expect(row).toHaveBeenCalledOnce();
	});

	it("scrolls the open list, and only comes down from its start", async () => {
		const panel = await mountPanel({ snap: "open" });
		await drag(panel, 500, 300, 2000, ".row");
		expect(snap(panel)).toBe("open");

		panel.get(".panel-body").element.scrollTop = 80;
		await drag(panel, 200, 500, 2000, ".row");
		expect(snap(panel)).toBe("open");

		panel.get(".panel-body").element.scrollTop = 0;
		await drag(panel, 200, 500, 2000, ".row");
		expect(snap(panel)).toBe("middle");
	});

	it("settles when the system takes the gesture back", async () => {
		const panel = await mountPanel();
		await drag(panel, 650, 480, 2000, ".panel-handle", "pointercancel");

		expect(snap(panel)).toBe("middle");
		expect(shown(panel)).toBe(270);
	});

	it("stops under the finger when it is caught while moving, without counting a tap", async () => {
		const panel = await mountPanel({ snap: "open" });
		await panel.setProps({ snap: "middle" });
		await nextTick();
		(panel.get(".panel").element as HTMLElement).style.transform = "translate3d(0, 150px, 0)";

		send(panel, ".panel-handle", "pointerdown", 300, 5000);
		expect(shown(panel)).toBe(450);
		expect((panel.get(".panel").element as HTMLElement).style.transition).toContain("none");

		send(panel, ".panel-handle", "pointerup", 300, 5050);
		click(panel, ".panel-handle");
		await nextTick();
		expect(snap(panel)).toBe("open");
	});

	it("ignores a second finger and sideways moves", async () => {
		const panel = await mountPanel();
		send(panel, ".panel-handle", "pointerdown", 650, 0);
		send(panel, ".panel-handle", "pointermove", 600, 100);
		send(panel, ".panel-handle", "pointerdown", 300, 110, { pointerId: 2, isPrimary: false });
		send(panel, ".panel-handle", "pointermove", 100, 120, { pointerId: 2, isPrimary: false });
		expect(shown(panel)).toBeLessThan(120);
		send(panel, ".panel-handle", "pointerup", 600, 900);

		send(panel, ".panel-handle", "pointerdown", 650, 2000);
		send(panel, ".panel-handle", "pointermove", 640, 2050, { clientX: 300 });
		send(panel, ".panel-handle", "pointermove", 300, 2100, { clientX: 300 });
		expect(shown(panel)).toBe(60);
	});

	it("moves with the arrows and tells whether it is open", async () => {
		const panel = await mountPanel();
		const handle = panel.get(".panel-handle");
		expect(handle.attributes("aria-expanded")).toBe("false");

		await handle.trigger("keydown", { key: "ArrowUp" });
		expect(snap(panel)).toBe("middle");
		expect(handle.attributes("aria-expanded")).toBe("true");

		await handle.trigger("keydown", { key: "ArrowDown" });
		expect(snap(panel)).toBe("collapsed");
	});

	it("follows a taller bar and the keyboard", async () => {
		const panel = await mountPanel({ snap: "open" });
		layout.below = 660;
		window.dispatchEvent(new Event("resize"));
		await nextTick();
		expect((panel.get(".panel-layer").element as HTMLElement).style.bottom).toBe("140px");
		expect(shown(panel)).toBe(560);

		vi.stubGlobal("visualViewport", Object.assign(new EventTarget(), { offsetTop: 0, height: 400 }));
		window.dispatchEvent(new Event("resize"));
		await nextTick();
		expect((panel.get(".panel-layer").element as HTMLElement).style.bottom).toBe("400px");
		expect(shown(panel)).toBe(300);
	});

	it("shows a whole card at the middle stop, and keeps the end of the list reachable", async () => {
		const panel = await mountPanel({ snap: "middle", fit: true });

		expect(shown(panel)).toBe(200);
		expect((panel.get(".panel-body").element as HTMLElement).style.paddingBottom).toBe("400px");
	});

	it("does not animate when the player asked for less motion", async () => {
		vi.stubGlobal("matchMedia", () => ({ matches: true }));
		const panel = await mountPanel();
		await panel.setProps({ snap: "middle" });
		await nextTick();

		expect(shown(panel)).toBe(270);
		expect((panel.get(".panel").element as HTMLElement).style.transition).toContain("none");
	});
});
