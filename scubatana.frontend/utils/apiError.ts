export const UNREACHABLE_MESSAGE = "Impossible de joindre le serveur. Vérifie ta connexion et réessaie.";

const DEFAULT_MESSAGE = "Une erreur est survenue. Réessaie.";

const STATUS_MESSAGES: Record<number, string> = {
	401: "Ta session a expiré. Reconnecte-toi.",
	404: "Cet élément n'existe plus ou n'est plus disponible.",
	405: DEFAULT_MESSAGE,
	422: "Certaines informations sont incorrectes.",
	429: "Trop de tentatives. Réessaie dans quelques minutes."
};

export class ApiError extends Error {
	status: number;
	fields: Record<string, string>;

	constructor(status: number, message: string, fields: Record<string, string> = {}) {
		super(message);
		this.name = "ApiError";
		this.status = status;
		this.fields = fields;
	}
}

export function toApiError(status: number, data: unknown): ApiError {
	const errors = (data as { errors?: Record<string, string[]> } | null)?.errors ?? {};
	const fields: Record<string, string> = {};

	for (const [field, messages] of Object.entries(errors)) {
		if (Array.isArray(messages) && messages.length > 0) {
			fields[field] = String(messages[0]);
		}
	}

	const rawMessage = (data as { message?: unknown } | null)?.message;
	const serverMessage = typeof rawMessage === "string" ? rawMessage.trim() : "";
	const message = STATUS_MESSAGES[status] ?? (status >= 400 && status < 500 && serverMessage !== "" ? serverMessage : DEFAULT_MESSAGE);

	return new ApiError(status, message, fields);
}

export function readableMessage(error: unknown): string {
	return error instanceof ApiError ? error.message : DEFAULT_MESSAGE;
}

export function isTransientError(error: unknown): boolean {
	return error instanceof ApiError && (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500);
}
