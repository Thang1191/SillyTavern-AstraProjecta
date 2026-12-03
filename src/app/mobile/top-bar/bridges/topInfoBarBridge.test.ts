import { afterEach, describe, expect, test, vi } from "vitest";

import {
	ASTRA_CHAT_PICKER_CLASS,
	createTopInfoBarBridge,
	TOP_INFO_BAR_ID,
} from "@/app/mobile/top-bar/bridges/topInfoBarBridge";

function buildDocument() {
	document.body.innerHTML = `
		<div id="astra-chat-session-shell">
			<div id="astra-chat-top-bar-host">
				<div class="astra-chat-top-bar__identity">
					<div class="astra-chat-top-bar__name">Hero</div>
				</div>
				<div id="astra-chat-top-bar-actions">
					<button type="button" id="astra-search-action"></button>
					<span id="astra-chat-top-bar-foreign-actions"></span>
				</div>
			</div>
			<div id="sheld">
				<div id="${TOP_INFO_BAR_ID}">
					<i id="extensionTopBarToggleSidebar" class="fa-solid fa-box-archive"></i>
					<i id="extensionTopBarChatManager" class="fa-solid fa-address-book"></i>
					<i id="extensionTopBarRenameChat" class="fa-solid fa-edit"></i>
					<i id="extensionTopBarDeleteChat" class="fa-solid fa-trash"></i>
					<i id="extensionTopBarCloseChat" class="fa-solid fa-times"></i>
					<select id="extensionTopBarChatName"></select>
					<input id="extensionTopBarSearchInput" />
				</div>
				<div id="chat"></div>
			</div>
		</div>
	`;

	return {
		actionsHost: document.getElementById(
			"astra-chat-top-bar-foreign-actions",
		) as HTMLElement,
		bar: document.getElementById(TOP_INFO_BAR_ID) as HTMLElement,
		identity: document.querySelector(
			".astra-chat-top-bar__identity",
		) as HTMLElement,
		chat: document.getElementById("chat") as HTMLElement,
		name: document.querySelector(
			".astra-chat-top-bar__name",
		) as HTMLElement,
		picker: document.getElementById(
			"extensionTopBarChatName",
		) as HTMLSelectElement,
		sheld: document.getElementById("sheld") as HTMLElement,
	};
}

afterEach(() => {
	document.body.innerHTML = "";
	vi.restoreAllMocks();
});

describe("createTopInfoBarBridge", () => {
	test("adopts only rename, delete and close, in that order", () => {
		const { actionsHost, bar } = buildDocument();
		const bridge = createTopInfoBarBridge({ documentRef: document });

		bridge.sync();

		expect(Array.from(actionsHost.children).map((node) => node.id)).toEqual(
			[
				"extensionTopBarRenameChat",
				"extensionTopBarDeleteChat",
				"extensionTopBarCloseChat",
			],
		);
		// Sidebar, chat manager and the second search stay behind, hidden with the bar.
		expect(
			bar.querySelector("#extensionTopBarToggleSidebar"),
		).not.toBeNull();
		expect(bar.querySelector("#extensionTopBarChatManager")).not.toBeNull();
		expect(bar.querySelector("#extensionTopBarSearchInput")).not.toBeNull();

		bridge.dispose();
	});

	test("lays the chat picker over the chat name", () => {
		const { identity, picker } = buildDocument();
		const bridge = createTopInfoBarBridge({ documentRef: document });

		bridge.sync();

		// Not inside the name: React rewrites that div's text on chat changes.
		expect(picker.parentElement).toBe(identity);
		expect(picker.classList.contains(ASTRA_CHAT_PICKER_CLASS)).toBe(true);

		bridge.dispose();

		expect(picker.classList.contains(ASTRA_CHAT_PICKER_CLASS)).toBe(false);
	});

	test("re-adopts the controls when the header is unmounted and rebuilt", () => {
		const { actionsHost, picker } = buildDocument();
		const bridge = createTopInfoBarBridge({ documentRef: document });
		bridge.sync();

		// Message-search panel replaces the whole header row, then closes again.
		actionsHost.remove();
		document
			.querySelector(".astra-chat-top-bar__identity")
			?.replaceWith(document.createElement("div"));

		bridge.sync();

		const rebuilt = document.createElement("div");
		rebuilt.id = "astra-chat-top-bar-foreign-actions";
		document
			.getElementById("astra-chat-top-bar-actions")
			?.appendChild(rebuilt);

		const identity = document.querySelector(
			".astra-chat-top-bar__identity",
		);
		if (!identity) {
			const fresh = document.createElement("div");
			fresh.className = "astra-chat-top-bar__identity";
			document
				.getElementById("astra-chat-top-bar-host")
				?.appendChild(fresh);
		}

		bridge.sync();

		expect(Array.from(rebuilt.children).map((node) => node.id)).toEqual([
			"extensionTopBarRenameChat",
			"extensionTopBarDeleteChat",
			"extensionTopBarCloseChat",
		]);
		expect(picker.parentElement?.className).toBe(
			"astra-chat-top-bar__identity",
		);

		// Icons must come back with the nodes, not just the buttons.
		for (const control of Array.from(rebuilt.children)) {
			expect(
				control.querySelector('[data-astra-icon-slot="true"] svg'),
			).not.toBeNull();
		}

		bridge.dispose();
	});

	test("swaps the Font Awesome glyph for an Astra icon", () => {
		const { actionsHost } = buildDocument();
		const bridge = createTopInfoBarBridge({ documentRef: document });

		bridge.sync();

		const control = actionsHost.querySelector(
			"#extensionTopBarRenameChat",
		) as HTMLElement;

		expect(control.dataset.astraIcon).toBe("true");
		expect(
			control.querySelector('[data-astra-icon-slot="true"] svg'),
		).not.toBeNull();
		expect(control.querySelector(".lucide-square-pen")).not.toBeNull();

		bridge.dispose();

		expect(control.dataset.astraIcon).toBeUndefined();
		expect(control.querySelector("svg")).toBeNull();
	});

	test("returns the controls and picker to the bar on dispose", () => {
		const { bar, chat, picker, sheld } = buildDocument();
		const bridge = createTopInfoBarBridge({ documentRef: document });

		bridge.sync();
		bridge.dispose();

		expect(bar.querySelector("#extensionTopBarRenameChat")).not.toBeNull();
		expect(bar.querySelector("#extensionTopBarDeleteChat")).not.toBeNull();
		expect(bar.querySelector("#extensionTopBarCloseChat")).not.toBeNull();
		expect(picker.parentElement).toBe(bar);
		expect(bar.parentElement).toBe(sheld);
		expect(bar.nextElementSibling).toBe(chat);
	});

	test("is a no-op when TopInfoBar is not installed", () => {
		document.body.innerHTML = `
			<div id="astra-chat-session-shell">
				<div class="astra-chat-top-bar__name">Hero</div>
				<span id="astra-chat-top-bar-foreign-actions"></span>
			</div>
			<div id="sheld"><div id="chat"></div></div>
		`;

		const host = document.getElementById(
			"astra-chat-top-bar-foreign-actions",
		) as HTMLElement;
		const bridge = createTopInfoBarBridge({ documentRef: document });

		expect(() => bridge.sync()).not.toThrow();
		expect(host.childElementCount).toBe(0);

		bridge.dispose();
	});
});
