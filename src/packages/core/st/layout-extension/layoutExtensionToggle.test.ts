import { describe, expect, test, vi } from "vitest";

import {
	createLayoutExtensionToggleBridge,
	MOONLIT_ECHO_EXTENSION_TOGGLE_ID,
} from "./layoutExtensionToggle";

function createToggle(checked = false) {
	return {
		checked,
		dispatchEvent: vi.fn(() => true),
	};
}

function createDocument(toggle: ReturnType<typeof createToggle> | null) {
	return {
		getElementById: (id: string) =>
			id === MOONLIT_ECHO_EXTENSION_TOGGLE_ID ? toggle : null,
	};
}

function createLayoutModeStore(resolvedMode: "mobile" | "desktop") {
	let listener: (() => void) | null = null;
	const store = {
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

describe("layout extension toggle bridge", () => {
	test("enables the extension on desktop", () => {
		const toggle = createToggle(false);
		const layout = createLayoutModeStore("desktop");

		const bridge = createLayoutExtensionToggleBridge({
			documentRef: createDocument(toggle),
			layoutModeStore: layout.store,
		});

		expect(toggle.checked).toBe(true);
		expect(toggle.dispatchEvent).toHaveBeenCalledTimes(1);

		bridge.dispose();
	});

	test("disables the extension on a phone", () => {
		const toggle = createToggle(true);
		const layout = createLayoutModeStore("mobile");

		const bridge = createLayoutExtensionToggleBridge({
			documentRef: createDocument(toggle),
			layoutModeStore: layout.store,
		});

		expect(toggle.checked).toBe(false);
		expect(toggle.dispatchEvent).toHaveBeenCalledTimes(1);

		bridge.dispose();
	});

	test("does not fire a change event when the state already matches", () => {
		const toggle = createToggle(false);
		const layout = createLayoutModeStore("mobile");

		const bridge = createLayoutExtensionToggleBridge({
			documentRef: createDocument(toggle),
			layoutModeStore: layout.store,
		});

		expect(toggle.checked).toBe(false);
		expect(toggle.dispatchEvent).not.toHaveBeenCalled();

		bridge.dispose();
	});

	test("follows a layout change in both directions", () => {
		const toggle = createToggle(true);
		const layout = createLayoutModeStore("desktop");

		const bridge = createLayoutExtensionToggleBridge({
			documentRef: createDocument(toggle),
			layoutModeStore: layout.store,
		});

		layout.setMode("mobile");
		layout.emit();
		expect(toggle.checked).toBe(false);

		layout.setMode("desktop");
		layout.emit();
		expect(toggle.checked).toBe(true);
		expect(toggle.dispatchEvent).toHaveBeenCalledTimes(2);

		bridge.dispose();
	});

	test("waits for a checkbox that SillyTavern renders after load", () => {
		vi.useFakeTimers();

		const toggle = createToggle(false);
		let mounted = false;
		const layout = createLayoutModeStore("desktop");

		const bridge = createLayoutExtensionToggleBridge({
			documentRef: {
				getElementById: (id: string) =>
					mounted && id === MOONLIT_ECHO_EXTENSION_TOGGLE_ID
						? toggle
						: null,
			},
			layoutModeStore: layout.store,
			retryDelayMs: 100,
		});

		expect(toggle.dispatchEvent).not.toHaveBeenCalled();

		mounted = true;
		vi.advanceTimersByTime(100);

		expect(toggle.checked).toBe(true);
		expect(toggle.dispatchEvent).toHaveBeenCalledTimes(1);

		bridge.dispose();
		vi.useRealTimers();
	});

	test("stops retrying and reacting after dispose", () => {
		vi.useFakeTimers();

		const toggle = createToggle(false);
		let mounted = false;
		const layout = createLayoutModeStore("desktop");

		const bridge = createLayoutExtensionToggleBridge({
			documentRef: {
				getElementById: (id: string) =>
					mounted && id === MOONLIT_ECHO_EXTENSION_TOGGLE_ID
						? toggle
						: null,
			},
			layoutModeStore: layout.store,
			retryDelayMs: 100,
		});

		bridge.dispose();
		mounted = true;
		vi.advanceTimersByTime(500);

		expect(toggle.checked).toBe(false);
		expect(toggle.dispatchEvent).not.toHaveBeenCalled();

		vi.useRealTimers();
	});
});
