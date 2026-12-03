import { beforeEach, describe, expect, test, vi } from "vitest";

import {
	type LukerWorkbenchOpenResult,
	type LukerWorkbenchTool,
	openLukerWorkbenchTool,
} from "@/packages/features/chat-session/send-form/main-menu/extension-shortcuts/lukerWorkbenchOpener";

function setSillyTavernContext(context: Record<string, unknown>) {
	(globalThis as { SillyTavern?: unknown }).SillyTavern = {
		getContext: () => context,
	};
}

function expectOpened(
	tool: LukerWorkbenchTool,
	options: Record<string, unknown>,
) {
	const open = vi.fn(() => Promise.resolve());
	setSillyTavernContext({
		characterId: 0,
		characters: [{ avatar: "Hero.png" }],
		workbench: { open },
	});

	expect(openLukerWorkbenchTool(tool)).toEqual({
		kind: "opened",
	} satisfies LukerWorkbenchOpenResult);
	expect(open).toHaveBeenCalledTimes(1);
	expect(open).toHaveBeenCalledWith(options);
}

describe("Luker Workbench opener", () => {
	beforeEach(() => {
		Reflect.deleteProperty(globalThis, "SillyTavern");
	});

	test("opens the memory workspace", () => {
		expectOpened("memory", { ws: "memory" });
	});

	test("opens the orchestration workspace", () => {
		expectOpened("orchestration", { page: "ai", ws: "orch" });
	});

	test("opens the completion preset workspace", () => {
		expectOpened("completionPreset", {
			page: "ai",
			scope: "preset",
			ws: "preset",
		});
	});

	test("scopes the card editor to the active character", () => {
		expectOpened("characterEditor", {
			page: "ai",
			scope: "character",
			scopeOwner: { avatar: "Hero.png", scope: "character" },
			ws: "card",
		});
	});

	test("accepts the string index SillyTavern publishes", () => {
		const open = vi.fn(() => Promise.resolve());
		setSillyTavernContext({
			characterId: "62",
			characters: Array.from({ length: 63 }, (_, index) => ({
				avatar: index === 62 ? "Hero.png" : "",
			})),
			workbench: { open },
		});

		expect(openLukerWorkbenchTool("characterEditor")).toEqual({
			kind: "opened",
		} satisfies LukerWorkbenchOpenResult);
		expect(open).toHaveBeenCalledWith({
			page: "ai",
			scope: "character",
			scopeOwner: { avatar: "Hero.png", scope: "character" },
			ws: "card",
		});
	});

	test("reports missing for the card editor when no character is active", () => {
		const open = vi.fn(() => Promise.resolve());
		setSillyTavernContext({
			characterId: 0,
			characters: [],
			workbench: { open },
		});

		expect(openLukerWorkbenchTool("characterEditor")).toEqual({
			kind: "missing",
		} satisfies LukerWorkbenchOpenResult);
		expect(open).not.toHaveBeenCalled();
	});

	test("reports missing when the host has no Workbench", () => {
		setSillyTavernContext({});

		expect(openLukerWorkbenchTool("memory")).toEqual({
			kind: "missing",
		} satisfies LukerWorkbenchOpenResult);
	});

	test("reports missing when the Workbench cannot open anything", () => {
		setSillyTavernContext({ workbench: {} });

		expect(openLukerWorkbenchTool("orchestration")).toEqual({
			kind: "missing",
		} satisfies LukerWorkbenchOpenResult);
	});

	test("swallows a Workbench that has no open handler yet", () => {
		const open = vi.fn(() => Promise.reject(new Error("no handler")));
		setSillyTavernContext({ workbench: { open } });

		expect(() => openLukerWorkbenchTool("memory")).not.toThrow();
	});

	test("survives a context that throws", () => {
		(globalThis as { SillyTavern?: unknown }).SillyTavern = {
			getContext: () => {
				throw new Error("no context");
			},
		};

		expect(openLukerWorkbenchTool("memory")).toEqual({
			kind: "missing",
		} satisfies LukerWorkbenchOpenResult);
	});
});
