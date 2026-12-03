import * as React from "react";

import { fireEvent, render, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import {
	HatGlasses,
	MessageCirclePlus,
	RefreshCcw,
} from "@/components/ui/shared/icons";
import type { ChatContextUsageSnapshot } from "@/packages/core/st/chatContextUsage";
import { MobileSendFormShortcutsToolbar } from "@/packages/features/chat-session/send-form/shell/MobileSendFormShortcutsToolbar";

function createContextUsageSnapshot(): ChatContextUsageSnapshot {
	return {
		activityStatus: "idle",
		characterTokens: 0,
		chatHistoryTokens: 0,
		hasDetailedBreakdown: false,
		hasPreparedContext: false,
		mainApi: "",
		maxContextTokens: 0,
		otherPromptTokens: null,
		personaTokens: 0,
		promptBudgetTokens: 0,
		reservedResponseTokens: 0,
		status: "idle",
		updatedAt: 0,
		usagePercent: 0,
		usedContextTokens: 0,
		usedPromptTokens: 0,
		worldInfoTokens: 0,
	};
}

describe("MobileSendFormShortcutsToolbar", () => {
	test("renders every shortcut as a div item wrapper with an icon-only button", () => {
		const onPermanentShortcutClick = vi.fn();
		const onQuickShortcutClick = vi.fn();

		const { container } = render(
			<MobileSendFormShortcutsToolbar
				contextUsageSnapshot={createContextUsageSnapshot()}
				label="Chat shortcuts"
				permanentShortcutActions={[
					{
						icon: MessageCirclePlus,
						id: "start-new-chat",
						label: "Start new chat",
					},
					{
						icon: RefreshCcw,
						id: "reload-page",
						label: "Reload page",
					},
				]}
				showContextUsageShortcut={false}
				visibleQuickShortcuts={[
					{
						icon: HatGlasses,
						id: "impersonate",
						label: "Ask AI to write your message for you",
					},
				]}
				onPermanentShortcutClick={onPermanentShortcutClick}
				onQuickShortcutClick={onQuickShortcutClick}
			/>,
		);

		const strip = container.querySelector(
			".mobile-send-form-shortcuts__strip",
		) as HTMLElement;
		const regularGroup = strip.querySelector(
			".mobile-send-form-shortcuts__regular-group",
		) as HTMLElement;

		// The featured ST-menu item is gone; the strip holds the regular group only.
		expect(Array.from(strip.children)).toEqual([regularGroup]);
		expect(
			container.querySelector(
				".mobile-send-form-shortcuts__featured-group",
			),
		).toBeNull();

		const startNewChatItem = document.getElementById(
			"astra-send-form-shortcut-item-start-new-chat",
		);
		const reloadPageItem = document.getElementById(
			"astra-send-form-shortcut-item-reload-page",
		);
		const impersonateItem = document.getElementById(
			"astra-send-form-shortcut-item-impersonate",
		);

		expect(startNewChatItem?.tagName).toBe("DIV");
		expect(reloadPageItem?.tagName).toBe("DIV");
		expect(impersonateItem?.tagName).toBe("DIV");
		expect(Array.from(regularGroup.children)).toEqual([
			startNewChatItem,
			reloadPageItem,
			impersonateItem,
		]);

		const startNewChat = within(regularGroup).getByRole("button", {
			name: "Start new chat",
		});
		const reloadPage = within(regularGroup).getByRole("button", {
			name: "Reload page",
		});
		const impersonate = within(regularGroup).getByRole("button", {
			name: "Ask AI to write your message for you",
		});

		expect(startNewChat.textContent).toBe("");
		expect(reloadPage.textContent).toBe("");
		expect(impersonate.textContent).toBe("");

		fireEvent.click(startNewChat);
		fireEvent.click(reloadPage);
		fireEvent.click(impersonate);

		expect(onPermanentShortcutClick).toHaveBeenNthCalledWith(
			1,
			"start-new-chat",
		);
		expect(onPermanentShortcutClick).toHaveBeenNthCalledWith(
			2,
			"reload-page",
		);
		expect(onQuickShortcutClick).toHaveBeenCalledWith("impersonate");
	});
});
