import { mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PhotoGallery from "~/components/PhotoGallery.vue";
import { DISMISS_DISTANCE_PX, toDataUrl, type AlbumPhoto } from "~/utils/photos";

vi.mock("@capacitor/app", () => ({
	App: { addListener: async () => ({ remove: async () => undefined }) }
}));

enableAutoUnmount(afterEach);

const photos: AlbumPhoto[] = ["a", "b"].map((id) => ({ id, quest: "Souvenirs de balade", task: `Photo ${id}`, place: "Parc", taken_at: "2026-12-08T10:12:00.000Z", src: toDataUrl(id) }));

describe("PhotoGallery", () => {
	beforeEach(() => {
		vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
			callback(0);

			return 0;
		});
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		document.querySelectorAll("[data-photo-id]").forEach((thumbnail) => thumbnail.remove());
	});

	const open = async () => {
		const gallery = await mountSuspended(PhotoGallery, { props: { photos, start: 0 }, global: { stubs: { teleport: true } } });
		await flushPromises();

		return gallery;
	};

	type Gallery = Awaited<ReturnType<typeof open>>;

	const drag = async (gallery: Gallery, x: number, y: number) => {
		const track = gallery.get(".viewer-track");
		await track.trigger("pointerdown", { clientX: 100, clientY: 100 });
		await track.trigger("pointermove", { clientX: 100 + x, clientY: 100 + y });
	};

	const release = (gallery: Gallery, x: number, y: number) => gallery.get(".viewer-track").trigger("pointerup", { clientX: 100 + x, clientY: 100 + y });

	const firstImageStyle = (gallery: Gallery) => gallery.get(".viewer-slide img").attributes("style") ?? "";

	it("hides then shows the texts when the photo is tapped", async () => {
		const gallery = await open();

		expect(gallery.find(".viewer-band").exists()).toBe(true);

		await drag(gallery, 1, 1);
		await release(gallery, 1, 1);

		expect(gallery.find(".viewer-band").exists()).toBe(false);

		await drag(gallery, 0, 0);
		await release(gallery, 0, 0);

		expect(gallery.find(".viewer-band").exists()).toBe(true);
	});

	it("closes when the photo is pulled far enough down", async () => {
		const gallery = await open();

		await drag(gallery, 0, DISMISS_DISTANCE_PX + 20);

		expect(firstImageStyle(gallery)).toContain(`translateY(${DISMISS_DISTANCE_PX + 20}px)`);

		await release(gallery, 0, DISMISS_DISTANCE_PX + 20);

		expect(gallery.emitted("close")).toHaveLength(1);
	});

	it("puts the photo back after a short pull", async () => {
		const gallery = await open();

		await drag(gallery, 0, 30);
		await release(gallery, 0, 30);

		expect(firstImageStyle(gallery)).not.toContain("translateY");
		expect(gallery.emitted("close")).toBeUndefined();
	});

	it("does not pull the photo during a sideways swipe", async () => {
		const gallery = await open();

		await drag(gallery, 200, 40);

		expect(firstImageStyle(gallery)).not.toContain("translateY");

		await release(gallery, 200, 40);

		expect(gallery.emitted("close")).toBeUndefined();
		expect(gallery.find(".viewer-band").exists()).toBe(true);
	});

	it("puts the photo back when the phone interrupts the gesture", async () => {
		const gallery = await open();
		await drag(gallery, 0, DISMISS_DISTANCE_PX + 20);

		await gallery.get(".viewer-track").trigger("pointercancel");
		await release(gallery, 0, DISMISS_DISTANCE_PX + 20);

		expect(firstImageStyle(gallery)).not.toContain("translateY");
		expect(gallery.emitted("close")).toBeUndefined();
	});

	it("ignores a move that did not start on the photo", async () => {
		const gallery = await open();

		await gallery.get(".viewer-track").trigger("pointermove", { clientX: 0, clientY: 300 });

		expect(firstImageStyle(gallery)).not.toContain("translateY");
	});

	it("follows the photo shown while swiping", async () => {
		const gallery = await open();
		const track = gallery.get(".viewer-track");
		Object.defineProperty(track.element, "clientWidth", { value: 300, configurable: true });
		track.element.scrollLeft = 300;

		await track.trigger("scroll");

		expect(gallery.get(".viewer-count").text()).toBe("2 / 2");
	});

	it("shrinks back to the thumbnail before closing, only once", async () => {
		const thumbnail = document.createElement("div");
		thumbnail.dataset.photoId = "a";
		document.body.append(thumbnail);
		vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(400);
		vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(400);
		vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
			return (this === thumbnail ? { left: 0, top: 0, width: 100, height: 100 } : { left: 0, top: 0, width: 400, height: 800 }) as DOMRect;
		});
		const gallery = await open();
		vi.useFakeTimers();

		const cross = gallery.get("[aria-label='Fermer']");
		await cross.trigger("click");
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
		await nextTick();

		expect(firstImageStyle(gallery)).toContain("translate(-150px, -350px) scale(0.25)");
		expect(gallery.emitted("close")).toBeUndefined();

		vi.runAllTimers();

		expect(gallery.emitted("close")).toHaveLength(1);
	});
});
