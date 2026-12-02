/**
 * Chat Top Bar (Cohee's "Extension-TopInfoBar") builds `#extensionTopBar` and
 * inserts it into `#sheld` right before `#chat`. Astra re-hosts `#sheld` inside
 * its own shell, so that bar ends up stacked against the message list instead of
 * sitting under Astra's top bar — and because it keeps its native panel styling
 * it reads as a foreign slab.
 *
 * This bridge moves the bar into a dedicated host slot directly under Astra's top
 * bar and keeps it in sync (the extension may load before or after Astra boots).
 * Styling lives in `mobile-chat-top-bar.css`; icons are swapped to Astra's set
 * through `foreignIconSlots`.
 *
 * Absent extension ⇒ every lookup returns null and every operation is a no-op.
 * `restore()` returns the bar to `#sheld` before `#chat`, where TopInfoBar put it.
 */
import { createForeignIconSlots } from "@/packages/core/dom/foreignIconSlots";
import {
	BookUser,
	MessagesSquare,
	PanelLeft,
	Plug,
	SquarePen,
	Trash2,
	X,
} from "@/components/ui/shared/icons";
import {
	ASTRA_CHAT_SESSION_SHELL_ID,
	NATIVE_SHELD_ID,
} from "@/app/mobile/top-bar/contracts/dom";

export const TOP_INFO_BAR_ID = "extensionTopBar";
export const NATIVE_CHAT_ID = "chat";

/**
 * TopInfoBar paints Font Awesome glyphs on `<i>` controls. These are the Lucide
 * equivalents, by control id.
 */
export const TOP_INFO_BAR_ICON_BY_CONTROL_ID = {
	extensionTopBarToggleSidebar: PanelLeft,
	extensionTopBarToggleConnectionProfiles: Plug,
	extensionTopBarChatManager: BookUser,
	extensionTopBarNewChat: MessagesSquare,
	extensionTopBarRenameChat: SquarePen,
	extensionTopBarDeleteChat: Trash2,
	extensionTopBarCloseChat: X,
} as const;

export interface TopInfoBarBridge {
	attachTo(host: HTMLElement): void;
	dispose(): void;
	restore(): void;
	sync(): void;
}

function isHTMLElement(value: unknown): value is HTMLElement {
	return typeof HTMLElement !== "undefined" && value instanceof HTMLElement;
}

export function createTopInfoBarBridge({
	documentRef = document,
}: {
	documentRef?: Document;
} = {}): TopInfoBarBridge {
	let attachedHost: HTMLElement | null = null;
	let sheldObserver: MutationObserver | null = null;
	let frameId: number | null = null;

	const view = documentRef.defaultView ?? window;

	const iconSlots = createForeignIconSlots({
		documentRef,
		iconByElementId: TOP_INFO_BAR_ICON_BY_CONTROL_ID,
		rootsIn: () =>
			isHTMLElement(attachedHost) && attachedHost.isConnected
				? attachedHost
				: null,
	});

	function resolveBar(): HTMLElement | null {
		const bars = Array.from(
			documentRef.querySelectorAll(`[id="${TOP_INFO_BAR_ID}"]`),
		).filter(isHTMLElement);

		return bars[0] ?? null;
	}

	function sync() {
		const host =
			isHTMLElement(attachedHost) && attachedHost.isConnected
				? attachedHost
				: null;
		const bar = resolveBar();

		if (!host || !bar) {
			return;
		}

		const wasMoved = bar.parentElement !== host;
		if (wasMoved) {
			host.appendChild(bar);
		}

		iconSlots.sync();

		/*
		 * Reparenting in the same tick as the extension's own insertion can leave
		 * the icon pass looking at a bar that is still settling. One follow-up
		 * sync converges; it cannot loop because the bar is already in the host.
		 */
		if (wasMoved) {
			scheduleSync();
		}
	}

	/**
	 * Run on a timeout rather than requestAnimationFrame: the bar is inserted by a
	 * third-party script at an arbitrary time and rAF is throttled while the tab is
	 * in the background, which left the bar unmoved until the next user action.
	 */
	function scheduleSync() {
		if (frameId !== null) {
			return;
		}

		frameId = view.setTimeout(() => {
			frameId = null;
			sync();
		}, 0);
	}

	/**
	 * TopInfoBar builds the bar when its script runs, which can be before or after
	 * Astra mounts — and SillyTavern's chat reconciler can replace `#sheld`
	 * wholesale, detaching an observer pinned to the old node. Watching Astra's own
	 * shell covers both: it is our markup, so the subtree stays put.
	 */
	function startObserving() {
		const shell = documentRef.getElementById(ASTRA_CHAT_SESSION_SHELL_ID);
		const scope = isHTMLElement(shell)
			? shell
			: documentRef.getElementById(NATIVE_SHELD_ID);

		if (!isHTMLElement(scope)) {
			return;
		}

		sheldObserver = new MutationObserver(() => {
			scheduleSync();
		});
		sheldObserver.observe(scope, { childList: true, subtree: true });
	}

	function restore() {
		const bar = resolveBar();
		const sheld = documentRef.getElementById(NATIVE_SHELD_ID);
		if (!bar || !isHTMLElement(sheld)) {
			return;
		}

		if (bar.parentElement === sheld) {
			return;
		}

		const chat = documentRef.getElementById(NATIVE_CHAT_ID);
		sheld.insertBefore(
			bar,
			isHTMLElement(chat) && chat.parentElement === sheld ? chat : null,
		);
	}

	startObserving();

	return {
		attachTo(host: HTMLElement) {
			attachedHost = host;
			sync();

			/*
			 * Extension scripts load after Astra boots, and some paths replace
			 * #sheld without a childList change on the node we watch. A couple of
			 * cheap retries converge without a polling loop.
			 */
			for (const delay of [250, 1000, 2500, 5000]) {
				view.setTimeout(() => {
					sync();
				}, delay);
			}
		},
		dispose() {
			sheldObserver?.disconnect();
			sheldObserver = null;

			if (frameId !== null) {
				view.clearTimeout(frameId);
				frameId = null;
			}

			iconSlots.dispose();
			restore();
			attachedHost = null;
		},
		restore,
		sync,
	};
}
