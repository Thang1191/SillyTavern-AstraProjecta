import { beforeEach, describe, expect, test } from "vitest";

import {
	createHomeScreenFeature,
	HOME_ACTIVE_CLASS,
} from "@/packages/features/chat-session/home-screen/createHomeScreenFeature";

function mountChat() {
	const shell = document.createElement("div");
	shell.id = "astra-chat-session-shell";
	const chat = document.createElement("div");
	chat.id = "chat";
	shell.append(chat);
	document.body.append(shell);
	return chat;
}

function addWelcomePanel(chat: HTMLElement) {
	const panel = document.createElement("div");
	panel.className = "welcomePanel";
	chat.append(panel);
	return panel;
}

const settle = async () => {
	await new Promise((resolve) => {
		setTimeout(resolve, 0);
	});
};

describe("home screen bridge", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
	});

	test("tags the transcript as home while ST's welcome panel is mounted", async () => {
		const chat = mountChat();
		const feature = createHomeScreenFeature({ documentRef: document });
		feature.mount();

		expect(chat).not.toHaveClass(HOME_ACTIVE_CLASS);

		addWelcomePanel(chat);
		await settle();
		expect(chat).toHaveClass(HOME_ACTIVE_CLASS);
		expect(document.getElementById("astra-chat-session-shell")).toHaveClass(
			HOME_ACTIVE_CLASS,
		);

		chat.querySelector(".welcomePanel")?.remove();
		await settle();
		expect(chat).not.toHaveClass(HOME_ACTIVE_CLASS);
		expect(
			document.getElementById("astra-chat-session-shell"),
		).not.toHaveClass(HOME_ACTIVE_CLASS);

		feature.dispose();
	});

	test("finds the transcript when it mounts before #chat exists", async () => {
		const feature = createHomeScreenFeature({ documentRef: document });
		feature.mount();

		const chat = mountChat();
		addWelcomePanel(chat);
		await settle();

		expect(chat).toHaveClass(HOME_ACTIVE_CLASS);
		feature.dispose();
	});

	test("leaves the class off once disposed", async () => {
		const chat = mountChat();
		addWelcomePanel(chat);

		const feature = createHomeScreenFeature({ documentRef: document });
		feature.mount();
		await settle();
		expect(chat).toHaveClass(HOME_ACTIVE_CLASS);

		feature.dispose();
		expect(chat).not.toHaveClass(HOME_ACTIVE_CLASS);

		addWelcomePanel(chat);
		await settle();
		expect(chat).not.toHaveClass(HOME_ACTIVE_CLASS);
	});
});
