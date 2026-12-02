import { afterEach, describe, expect, test } from "vitest";

import {
	createTopInfoBarBridge,
	TOP_INFO_BAR_ID,
} from "@/app/mobile/top-bar/bridges/topInfoBarBridge";

function buildDocument() {
	document.body.innerHTML = `
		<div id="sheld">
			<div id="${TOP_INFO_BAR_ID}">
				<i id="extensionTopBarToggleSidebar" class="fa-solid fa-box-archive"></i>
				<select id="extensionTopBarChatName"></select>
				<input id="extensionTopBarSearchInput" />
			</div>
			<div id="chat"></div>
		</div>
		<div id="astra-chat-top-bar-host"></div>
		<div id="astra-chat-top-info-bar-host"></div>
	`;

	return {
		bar: document.getElementById(TOP_INFO_BAR_ID) as HTMLElement,
		chat: document.getElementById("chat") as HTMLElement,
		host: document.getElementById(
			"astra-chat-top-info-bar-host",
		) as HTMLElement,
		sheld: document.getElementById("sheld") as HTMLElement,
	};
}

afterEach(() => {
	document.body.innerHTML = "";
});

describe("createTopInfoBarBridge", () => {
	test("re-hosts the bar under Astra's header slot", () => {
		const { bar, host, sheld } = buildDocument();
		const bridge = createTopInfoBarBridge({ documentRef: document });

		bridge.attachTo(host);

		expect(bar.parentElement).toBe(host);
		expect(sheld.children).toHaveLength(1);
		expect(
			(bar as HTMLElement).querySelector(
				'i [data-astra-icon-slot="true"] svg',
			),
		).not.toBeNull();

		bridge.dispose();
	});

	test("swaps the Font Awesome glyph for an Astra icon", () => {
		const { host } = buildDocument();
		const bridge = createTopInfoBarBridge({ documentRef: document });
		bridge.attachTo(host);

		const control = document.getElementById(
			"extensionTopBarToggleSidebar",
		) as HTMLElement;

		expect(control.dataset.astraIcon).toBe("true");
		expect(
			control.querySelector('[data-astra-icon-slot="true"] svg'),
		).not.toBeNull();
		expect(control.querySelector(".lucide-panel-left")).not.toBeNull();

		bridge.dispose();

		expect(control.dataset.astraIcon).toBeUndefined();
		expect(control.querySelector("svg")).toBeNull();
	});

	test("returns the bar to #sheld before #chat on dispose", () => {
		const { bar, chat, host, sheld } = buildDocument();
		const bridge = createTopInfoBarBridge({ documentRef: document });
		bridge.attachTo(host);
		bridge.dispose();

		expect(bar.parentElement).toBe(sheld);
		expect(bar.nextElementSibling).toBe(chat);
	});

	test("is a no-op when TopInfoBar is not installed", () => {
		document.body.innerHTML = `<div id="sheld"><div id="chat"></div></div>`;
		const host = document.createElement("div");
		document.body.appendChild(host);

		const bridge = createTopInfoBarBridge({ documentRef: document });

		expect(() => bridge.attachTo(host)).not.toThrow();
		expect(host.children).toHaveLength(0);

		bridge.dispose();
	});
});
