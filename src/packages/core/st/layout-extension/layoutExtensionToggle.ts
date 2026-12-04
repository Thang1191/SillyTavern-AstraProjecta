import { getDefaultLayoutModeStore } from "@/packages/core/layout-mode";

/**
 * SillyTavern renders one enable checkbox per extension. Moonlit Echoes owns
 * `SillyTavernMoonlitEchoesTheme-enabled`, and its own change handler is what
 * loads/removes the theme stylesheets (`toggleCss`), so flipping the checkbox is
 * the whole toggle — no extension internals are imported here.
 */
export const MOONLIT_ECHO_EXTENSION_TOGGLE_ID =
	"SillyTavernMoonlitEchoesTheme-enabled";

export interface ExtensionToggleNodeLike {
	checked: boolean;
	dispatchEvent(event: Event): boolean;
}

export interface ExtensionToggleDocumentLike {
	getElementById(id: string): ExtensionToggleNodeLike | null;
}

export interface LayoutModeSnapshotLike {
	resolvedMode: "mobile" | "desktop";
}

export interface LayoutModeSourceLike {
	getSnapshot(): LayoutModeSnapshotLike;
	subscribe(listener: () => void): () => void;
}

export interface LayoutExtensionToggleBridge {
	dispose(): void;
	sync(): void;
}

export function createLayoutExtensionToggleBridge({
	documentRef = document as unknown as ExtensionToggleDocumentLike,
	layoutModeStore = getDefaultLayoutModeStore({
		windowRef: typeof window === "undefined" ? undefined : window,
	}),
	maxRetries = 40,
	retryDelayMs = 500,
	setTimeoutRef = (handler: () => void, ms: number) =>
		setTimeout(handler, ms),
	clearTimeoutRef = (handle: unknown) =>
		clearTimeout(handle as ReturnType<typeof setTimeout>),
	toggleId = MOONLIT_ECHO_EXTENSION_TOGGLE_ID,
}: {
	clearTimeoutRef?: (handle: unknown) => void;
	documentRef?: ExtensionToggleDocumentLike;
	layoutModeStore?: LayoutModeSourceLike;
	maxRetries?: number;
	retryDelayMs?: number;
	setTimeoutRef?: (handler: () => void, ms: number) => unknown;
	toggleId?: string;
} = {}): LayoutExtensionToggleBridge {
	let disposed = false;
	let attemptsLeft = maxRetries;
	let retryHandle: unknown = null;

	const cancelRetry = () => {
		if (retryHandle !== null) {
			clearTimeoutRef(retryHandle);
			retryHandle = null;
		}
	};

	/**
	 * The settings panel is built after load, so the checkbox can be missing on
	 * the first sync. Retry a bounded number of times instead of holding a live
	 * observer for the whole session.
	 */
	const scheduleRetry = () => {
		if (disposed || retryHandle !== null || attemptsLeft <= 0) {
			return;
		}

		attemptsLeft -= 1;
		retryHandle = setTimeoutRef(() => {
			retryHandle = null;
			sync();
		}, retryDelayMs);
	};

	const sync = () => {
		if (disposed) {
			return;
		}

		const toggle = documentRef.getElementById(toggleId);

		if (!toggle) {
			scheduleRetry();
			return;
		}

		cancelRetry();

		const shouldBeEnabled =
			layoutModeStore.getSnapshot().resolvedMode === "desktop";

		if (toggle.checked === shouldBeEnabled) {
			return;
		}

		toggle.checked = shouldBeEnabled;
		toggle.dispatchEvent(new Event("change", { bubbles: true }));
	};

	sync();

	const unsubscribe = layoutModeStore.subscribe(sync);

	return {
		dispose() {
			disposed = true;
			cancelRetry();
			unsubscribe();
		},
		sync,
	};
}
