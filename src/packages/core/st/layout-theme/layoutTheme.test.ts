import { describe, expect, test, vi } from "vitest";

import {
	createLayoutThemeRuntimeBridge,
	DESKTOP_THEME_RESTORE_STORAGE_KEY,
	MOONLIT_ECHO_THEME_NAME,
} from "./layoutTheme";

const THEME_NAMES = ["Azure (Custom)", "Dark Lite", MOONLIT_ECHO_THEME_NAME];

function createThemeDocument(initialTheme = "Azure (Custom)") {
	const select = {
		dispatchEvent: vi.fn(() => true),
		options: THEME_NAMES.map((value) => ({ value })),
		value: initialTheme,
	};

	return {
		documentRef: {
			getElementById: (id: string) => (id === "themes" ? select : null),
		},
		select,
	};
}

function createLayoutModeStore(resolvedMode: "mobile" | "desktop") {
	let listener: (() => void) | null = null;
	const store = {
		disposed: false,
		getSnapshot: () => ({ resolvedMode: store.resolvedMode }),
		resolvedMode,
		subscribe(nextListener: () => void) {
			listener = nextListener;

			return () => {
				listener = null;
			};
		},
	};

	return {
		emit() {
			listener?.();
		},
		setMode(nextMode: "mobile" | "desktop") {
			store.resolvedMode = nextMode;
		},
		store,
	};
}

function createStorage(initial: Record<string, string> = {}) {
	const values = new Map(Object.entries(initial));

	return {
		getItem: (key: string) => values.get(key) ?? null,
		removeItem: (key: string) => {
			values.delete(key);
		},
		setItem: (key: string, value: string) => {
			values.set(key, value);
		},
		values,
	};
}

describe("layout theme bridge", () => {
	test("takes Moonlit Echoes on desktop and remembers the theme it replaced", () => {
		const { documentRef, select } = createThemeDocument();
		const storage = createStorage();
		const layout = createLayoutModeStore("desktop");

		const bridge = createLayoutThemeRuntimeBridge({
			documentRef,
			layoutModeStore: layout.store,
			storage,
		});

		expect(select.value).toBe(MOONLIT_ECHO_THEME_NAME);
		expect(select.dispatchEvent).toHaveBeenCalledTimes(1);
		expect(storage.values.get(DESKTOP_THEME_RESTORE_STORAGE_KEY)).toBe(
			"Azure (Custom)",
		);

		bridge.dispose();
	});

	test("gives the previous theme back when the layout becomes mobile", () => {
		const { documentRef, select } = createThemeDocument();
		const storage = createStorage();
		const layout = createLayoutModeStore("desktop");

		const bridge = createLayoutThemeRuntimeBridge({
			documentRef,
			layoutModeStore: layout.store,
			storage,
		});

		layout.setMode("mobile");
		layout.emit();

		expect(select.value).toBe("Azure (Custom)");
		expect(select.dispatchEvent).toHaveBeenCalledTimes(2);
		expect(storage.values.has(DESKTOP_THEME_RESTORE_STORAGE_KEY)).toBe(
			false,
		);

		bridge.dispose();
	});

	test("leaves a hand-picked mobile theme alone", () => {
		const { documentRef, select } = createThemeDocument("Dark Lite");
		const storage = createStorage();
		const layout = createLayoutModeStore("mobile");

		const bridge = createLayoutThemeRuntimeBridge({
			documentRef,
			layoutModeStore: layout.store,
			storage,
		});

		expect(select.value).toBe("Dark Lite");
		expect(select.dispatchEvent).not.toHaveBeenCalled();

		bridge.dispose();
	});

	test("does nothing when the theme is not installed", () => {
		const select = {
			dispatchEvent: vi.fn(() => true),
			options: [{ value: "Azure (Custom)" }],
			value: "Azure (Custom)",
		};
		const storage = createStorage();
		const layout = createLayoutModeStore("desktop");

		const bridge = createLayoutThemeRuntimeBridge({
			documentRef: {
				getElementById: (id: string) =>
					id === "themes" ? select : null,
			},
			layoutModeStore: layout.store,
			storage,
		});

		expect(select.value).toBe("Azure (Custom)");
		expect(select.dispatchEvent).not.toHaveBeenCalled();
		expect(storage.values.size).toBe(0);

		bridge.dispose();
	});

	test("does nothing when SillyTavern has not rendered the theme control", () => {
		const storage = createStorage();
		const layout = createLayoutModeStore("desktop");

		const bridge = createLayoutThemeRuntimeBridge({
			documentRef: { getElementById: () => null },
			layoutModeStore: layout.store,
			storage,
		});

		expect(storage.values.size).toBe(0);

		bridge.dispose();
	});

	test("stops reacting after dispose", () => {
		const { documentRef, select } = createThemeDocument();
		const storage = createStorage();
		const layout = createLayoutModeStore("mobile");

		const bridge = createLayoutThemeRuntimeBridge({
			documentRef,
			layoutModeStore: layout.store,
			storage,
		});

		bridge.dispose();
		layout.setMode("desktop");
		layout.emit();

		expect(select.value).toBe("Azure (Custom)");
		expect(select.dispatchEvent).not.toHaveBeenCalled();
	});
});
