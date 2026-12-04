import { getDefaultLayoutModeStore } from "@/packages/core/layout-mode";

/**
 * The Moonlit Echoes theme ships as a preset inside the Moonlit Echoes
 * extension and lands in SillyTavern's theme list under this exact name.
 */
export const MOONLIT_ECHO_THEME_NAME = "Moonlit Echoes - by Rivelle";

/** Where the pre-desktop theme is remembered so a reload still restores it. */
export const DESKTOP_THEME_RESTORE_STORAGE_KEY =
	"astra-projecta:theme-before-desktop";

export const THEME_SELECT_ID = "themes";

interface ThemeSelectLike {
	options: ArrayLike<{ value: string }>;
	value: string;
	dispatchEvent(event: Event): boolean;
}

export interface ThemeSelectDocumentLike {
	getElementById(id: string): ThemeSelectLike | null;
}

export interface ThemeStorageLike {
	getItem(key: string): string | null;
	removeItem(key: string): void;
	setItem(key: string, value: string): void;
}

export interface LayoutModeSnapshotLike {
	resolvedMode: "mobile" | "desktop";
}

export interface LayoutModeSourceLike {
	getSnapshot(): LayoutModeSnapshotLike;
	subscribe(listener: () => void): () => void;
}

export interface LayoutThemeRuntimeBridge {
	dispose(): void;
	sync(): void;
}

function readThemeSelect(
	documentRef: ThemeSelectDocumentLike,
): ThemeSelectLike | null {
	return documentRef.getElementById(THEME_SELECT_ID) ?? null;
}

function hasThemeOption(select: ThemeSelectLike, name: string): boolean {
	return Array.from(select.options).some((option) => option.value === name);
}

/**
 * Switches SillyTavern through its own theme control rather than calling into
 * `power-user.js` internals: setting the select and firing the change event is
 * the same path the settings panel takes, so the theme is applied, persisted and
 * announced to extensions (Moonlit Echoes listens on that event too).
 */
function selectTheme({
	documentRef,
	name,
}: {
	documentRef: ThemeSelectDocumentLike;
	name: string;
}): boolean {
	const select = readThemeSelect(documentRef);

	if (!select || !hasThemeOption(select, name) || select.value === name) {
		return false;
	}

	select.value = name;
	select.dispatchEvent(new Event("change", { bubbles: true }));

	return true;
}

export function createLayoutThemeRuntimeBridge({
	documentRef = document as unknown as ThemeSelectDocumentLike,
	layoutModeStore = getDefaultLayoutModeStore({
		windowRef: typeof window === "undefined" ? undefined : window,
	}),
	storage = typeof localStorage === "undefined"
		? null
		: (localStorage as ThemeStorageLike),
	targetThemeName = MOONLIT_ECHO_THEME_NAME,
}: {
	documentRef?: ThemeSelectDocumentLike;
	layoutModeStore?: LayoutModeSourceLike;
	storage?: ThemeStorageLike | null;
	targetThemeName?: string;
} = {}): LayoutThemeRuntimeBridge {
	let disposed = false;

	/**
	 * Desktop takes Moonlit Echoes, mobile gives the user's theme back. Only a
	 * switch this bridge performed is undone: if the user picks another theme by
	 * hand on a phone, that choice stands.
	 */
	const sync = () => {
		if (disposed) {
			return;
		}

		const select = readThemeSelect(documentRef);

		if (!select) {
			return;
		}

		if (layoutModeStore.getSnapshot().resolvedMode === "desktop") {
			if (
				select.value === targetThemeName ||
				!hasThemeOption(select, targetThemeName)
			) {
				return;
			}

			storage?.setItem(DESKTOP_THEME_RESTORE_STORAGE_KEY, select.value);
			selectTheme({ documentRef, name: targetThemeName });

			return;
		}

		if (select.value !== targetThemeName) {
			return;
		}

		const previousTheme = storage?.getItem(
			DESKTOP_THEME_RESTORE_STORAGE_KEY,
		);

		if (previousTheme && hasThemeOption(select, previousTheme)) {
			selectTheme({ documentRef, name: previousTheme });
			storage?.removeItem(DESKTOP_THEME_RESTORE_STORAGE_KEY);
		}
	};

	sync();

	const unsubscribe = layoutModeStore.subscribe(sync);

	return {
		dispose() {
			disposed = true;
			unsubscribe();
		},
		sync,
	};
}
