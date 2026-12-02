import { afterEach, describe, expect, test } from "vitest";

import {
	createGuidedGenerationsActionsBridge,
	GUIDED_GENERATIONS_ACTION_CONTAINER_ID,
	GUIDED_GENERATIONS_MENU_CONTAINER_ID,
	GUIDED_GENERATIONS_QR_CONTAINER_ID,
	GUIDED_GENERATIONS_REGULAR_CONTAINER_ID,
} from "@/packages/features/chat-session/send-form/bridges/guidedGenerationsActionsBridge";
import { ASTRA_SEND_FORM_EXTENSION_ACTIONS_HOST_ID } from "@/packages/features/chat-session/send-form/contracts/dom";

function buildSendForm() {
	document.body.innerHTML = `
		<form id="send_form">
			<div id="nonQRFormItems"></div>
			<div id="${GUIDED_GENERATIONS_ACTION_CONTAINER_ID}"></div>
		</form>
		<div id="astra-chat-composer-host">
			<div id="${ASTRA_SEND_FORM_EXTENSION_ACTIONS_HOST_ID}"></div>
		</div>
	`;

	const row = document.getElementById(
		GUIDED_GENERATIONS_ACTION_CONTAINER_ID,
	) as HTMLDivElement;
	const host = document.getElementById(
		ASTRA_SEND_FORM_EXTENSION_ACTIONS_HOST_ID,
	) as HTMLDivElement;

	return { host, row };
}

function fillRow(row: HTMLElement) {
	row.innerHTML = `
		<div id="${GUIDED_GENERATIONS_MENU_CONTAINER_ID}"><div id="gg_menu_button"></div></div>
		<div id="${GUIDED_GENERATIONS_QR_CONTAINER_ID}"></div>
		<div id="${GUIDED_GENERATIONS_REGULAR_CONTAINER_ID}"><div class="gg-action-button"></div></div>
	`;

	return {
		menu: row.querySelector(
			`[id="${GUIDED_GENERATIONS_MENU_CONTAINER_ID}"]`,
		) as HTMLDivElement,
		qr: row.querySelector(
			`[id="${GUIDED_GENERATIONS_QR_CONTAINER_ID}"]`,
		) as HTMLDivElement,
		regular: row.querySelector(
			`[id="${GUIDED_GENERATIONS_REGULAR_CONTAINER_ID}"]`,
		) as HTMLDivElement,
	};
}

afterEach(() => {
	document.body.innerHTML = "";
});

describe("createGuidedGenerationsActionsBridge", () => {
	test("moves GuidedGenerations button containers into the Astra host", () => {
		const { host, row } = buildSendForm();
		const { menu, qr, regular } = fillRow(row);
		const bridge = createGuidedGenerationsActionsBridge({
			documentRef: document,
		});

		bridge.attachTo(host);

		expect(menu.parentElement).toBe(host);
		expect(regular.parentElement).toBe(host);
		// GG's Quick Reply plumbing stays where GG put it.
		expect(qr.parentElement).toBe(row);

		bridge.dispose();
	});

	test("follows a GuidedGenerations rebuild and drops the stale copies", () => {
		const { host, row } = buildSendForm();
		fillRow(row);
		const bridge = createGuidedGenerationsActionsBridge({
			documentRef: document,
		});
		bridge.attachTo(host);

		const rebuilt = fillRow(row);
		bridge.sync();

		expect(rebuilt.menu.parentElement).toBe(host);
		expect(rebuilt.regular.parentElement).toBe(host);
		expect(host.children).toHaveLength(2);

		bridge.dispose();
	});

	test("restores the original row order on dispose", () => {
		const { host, row } = buildSendForm();
		const { menu, qr, regular } = fillRow(row);
		const bridge = createGuidedGenerationsActionsBridge({
			documentRef: document,
		});
		bridge.attachTo(host);
		bridge.dispose();

		expect(row.children).toHaveLength(3);
		expect(menu.parentElement).toBe(row);
		expect(regular.parentElement).toBe(row);
		expect(row.children[0]).toBe(menu);
		expect(row.children[1]).toBe(qr);
		expect(row.children[2]).toBe(regular);
	});

	test("swaps GG's Font Awesome glyph for Astra's Lucide icon", () => {
		const { host, row } = buildSendForm();
		const { menu } = fillRow(row);
		const ggMenuButton = document.createElement("div");
		ggMenuButton.id = "gg_menu_button";
		ggMenuButton.className = "gg-menu-button fa-solid fa-bookmark";
		menu.appendChild(ggMenuButton);

		const bridge = createGuidedGenerationsActionsBridge({
			documentRef: document,
		});
		bridge.attachTo(host);

		expect(ggMenuButton.dataset.astraGgIcon).toBe("true");
		expect(
			ggMenuButton.querySelector('[data-astra-gg-icon="true"] svg'),
		).not.toBeNull();
		expect(ggMenuButton.querySelector(".lucide-bookmark")).not.toBeNull();

		bridge.dispose();

		expect(ggMenuButton.dataset.astraGgIcon).toBeUndefined();
		expect(ggMenuButton.querySelector("svg")).toBeNull();
	});

	test("is a no-op when GuidedGenerations is not installed", () => {
		const host = document.createElement("div");
		document.body.appendChild(host);

		const bridge = createGuidedGenerationsActionsBridge({
			documentRef: document,
		});

		expect(() => bridge.attachTo(host)).not.toThrow();
		expect(host.children).toHaveLength(0);

		bridge.dispose();
	});
});
