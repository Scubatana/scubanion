import { Capacitor, CapacitorHttp } from "@capacitor/core";

export interface HttpResponse {
	status: number;
	data: unknown;
}

// Sans ces limites, une requête sur un réseau figé ne se termine jamais et bloque les envois suivants.
const CONNECT_TIMEOUT_MS = 15000;

const READ_TIMEOUT_MS = 30000;

export function parseBody(body: unknown): unknown {
	if (typeof body !== "string") {
		return body ?? null;
	}

	if (body === "") {
		return null;
	}

	try {
		return JSON.parse(body);
	} catch {
		return null;
	}
}

export async function httpRequest(method: string, url: string, headers: Record<string, string>, body?: unknown): Promise<HttpResponse> {
	if (Capacitor.isNativePlatform()) {
		const response = await CapacitorHttp.request({ method, url, headers, data: body, connectTimeout: CONNECT_TIMEOUT_MS, readTimeout: READ_TIMEOUT_MS });

		return { status: response.status, data: parseBody(response.data) };
	}

	const response = await fetch(url, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body)
	});

	return { status: response.status, data: parseBody(await response.text()) };
}
