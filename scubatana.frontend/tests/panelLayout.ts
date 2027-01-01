import { vi } from "vitest";

export interface PanelLayout {
	screen: number;
	above: number;
	below: number;
	header: number;
	content: number;
}

export function fakePanelLayout(layout: PanelLayout): void {
	const isBelow = (element: Element) => element.matches(".bottomnav, .below, bottom-nav-stub");

	vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
		if (this.matches(".panel-header")) {
			return layout.header;
		}

		return this.matches(".panel-content") ? layout.content : 0;
	});
	vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
		const shift = Number(/, (-?[\d.]+)px, 0\)/.exec((this as HTMLElement).style?.transform ?? "")?.[1] ?? 0);

		if (this.matches(".panel")) {
			return new DOMRect(0, layout.below - Number.parseFloat((this as HTMLElement).style.height) + shift, 400, 0);
		}

		if (this.matches(".panel-layer")) {
			return new DOMRect(0, 0, 400, layout.below);
		}

		if (isBelow(this)) {
			return new DOMRect(0, layout.below, 400, layout.screen - layout.below);
		}

		return this.matches(".map-top, .above") ? new DOMRect(0, 0, 400, layout.above) : new DOMRect(0, 0, 400, layout.screen);
	});
}
