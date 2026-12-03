import { beforeEach, describe, expect, test, vi } from "vitest";

import {
	openMemoryGraph,
	type MemoryGraphOpenResult,
} from "@/packages/features/chat-session/send-form/main-menu/extension-shortcuts/memoryGraphOpener";

function setSillyTavernContext(context: Record<string, unknown>) {
	(globalThis as { SillyTavern?: unknown }).SillyTavern = {
		getContext: () => context,
	};
}

describe("Memory Graph opener", () => {
	beforeEach(() => {
		Reflect.deleteProperty(globalThis, "SillyTavern");
	});

	test("asks the Workbench for the memory workspace", () => {
		const open = vi.fn(() => Promise.resolve());
		setSillyTavernContext({ workbench: { open } });

		expect(openMemoryGraph()).toEqual({
			kind: "opened",
		} satisfies MemoryGraphOpenResult);
		expect(open).toHaveBeenCalledTimes(1);
		expect(open).toHaveBeenCalledWith({ ws: "memory" });
	});

	test("reports missing when the host has no Workbench", () => {
		setSillyTavernContext({});

		expect(openMemoryGraph()).toEqual({
			kind: "missing",
		} satisfies MemoryGraphOpenResult);
	});

	test("reports missing when the Workbench cannot open anything", () => {
		setSillyTavernContext({ workbench: {} });

		expect(openMemoryGraph()).toEqual({
			kind: "missing",
		} satisfies MemoryGraphOpenResult);
	});

	test("swallows a Workbench that has no open handler yet", () => {
		const open = vi.fn(() => Promise.reject(new Error("no handler")));
		setSillyTavernContext({ workbench: { open } });

		expect(() => openMemoryGraph()).not.toThrow();
	});

	test("survives a context that throws", () => {
		(globalThis as { SillyTavern?: unknown }).SillyTavern = {
			getContext: () => {
				throw new Error("no context");
			},
		};

		expect(openMemoryGraph()).toEqual({
			kind: "missing",
		} satisfies MemoryGraphOpenResult);
	});
});
