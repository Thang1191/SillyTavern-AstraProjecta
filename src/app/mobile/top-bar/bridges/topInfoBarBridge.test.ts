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
				<div class="astra-chat-top-bar__name">Hero</div>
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

	test("parks the chat picker inside the chat name and opens it on tap", () => {
		const { name, picker } = buildDocument();
		const bridge = createTopInfoBarBridge({ documentRef: document });
		const showPicker = vi.fn();
		Object.assign(picker, { showPicker });

		bridge.sync();

		expect(picker.parentElement).toBe(name);
		expect(picker.classList.contains(ASTRA_CHAT_PICKER_CLASS)).toBe(true);
		expect(name.dataset.astraChatPicker).toBe("true");

		name.click();

		expect(showPicker).toHaveBeenCalledTimes(1);

		bridge.dispose();

		expect(name.dataset.astraChatPicker).toBeUndefined();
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
