import type { Ref } from "vue";

const NOTICE_DURATION_MS = 4000;

export function useNotice(): Ref<string> {
	const notice = ref("");
	let timer: ReturnType<typeof setTimeout> | undefined;

	watch(notice, (message) => {
		clearTimeout(timer);

		if (message !== "") {
			timer = setTimeout(() => {
				notice.value = "";
			}, NOTICE_DURATION_MS);
		}
	});

	onBeforeUnmount(() => clearTimeout(timer));

	return notice;
}
