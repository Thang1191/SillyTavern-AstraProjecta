/**
 * Chat Top Bar (Cohee's "Extension-TopInfoBar") ships a second header row inside
 * `#sheld`: sidebar toggle, connection profiles, chat picker, in-chat search,
 * chat manager, new chat, rename, delete, close.
 *
 * Astra keeps only the chat-scoped controls, and not as a second row:
 *   - the chat picker becomes the chat name: the extension's own `<select>` is
 *     parked invisibly over the name, so tapping the name opens the native chat
 *     list while the look stays Astra's
 *   - rename / delete / close join the header's action group, right of search
 *   - the rest of the bar is hidden by `mobile-chat-top-bar.css`
 *
 * The controls are the extension's own nodes — its listeners, i18n and
 * `not-in-chat` state keep working because it holds module-level references
 * rather than querying inside the bar. `restore()` puts every node back.
 *
 * Two things this has to survive:
 *   - React owning the header: opening the message-search panel unmounts the
 *     whole row, detaching these nodes. They are held by reference and re-adopted
 *     on the next sync instead of being looked up again.
 *   - TopInfoBar loading before or after Astra boots: hence the observer plus the
 *     retries.
 *
 * Absent extension ⇒ every lookup misses and every operation is a no-op.
 */
import { createForeignIconSlots } from "@/packages/core/dom/foreignIconSlots";
import { SquarePen, Trash2, X } from "@/components/ui/shared/icons";
import {
	ASTRA_CHAT_TOP_BAR_FOREIGN_ACTIONS_ID,
	ASTRA_CHAT_SESSION_SHELL_ID,
	NATIVE_SHELD_ID,
} from "@/app/mobile/top-bar/contracts/dom";

export const TOP_INFO_BAR_ID = "extensionTopBar";
export const TOP_INFO_BAR_CHAT_PICKER_ID = "extensionTopBarChatName";
export const NATIVE_CHAT_ID = "chat";
export const ASTRA_CHAT_IDENTITY_SELECTOR = ".astra-chat-top-bar__identity";
export const ASTRA_CHAT_PICKER_CLASS = "astra-chat-top-bar__chat-picker";

/** Adopted controls, in header order (rename → delete → close). */
export const TOP_INFO_BAR_ACTION_IDS = [
	"extensionTopBarRenameChat",
	"extensionTopBarDeleteChat",
	"extensionTopBarCloseChat",
] as const;

/**
 * TopInfoBar paints Font Awesome glyphs on `<i>` controls; these are the Lucide
 * equivalents, by control id.
 */
export const TOP_INFO_BAR_ICON_BY_CONTROL_ID = {
	extensionTopBarDeleteChat: Trash2,
	extensionTopBarRenameChat: SquarePen,
	extensionTopBarCloseChat: X,
} as const;

export interface TopInfoBarBridge {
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
	let observer: MutationObserver | null = null;
	let timerId: number | null = null;

	/**
	 * Nodes are captured once and then owned by reference: the header unmounts
	 * while the message-search panel is open, and a document lookup would lose
	 * them for good.
	 */
	const captured = new Map<string, HTMLElement>();

	const view = documentRef.defaultView ?? window;

	const iconSlots = createForeignIconSlots({
		documentRef,
		iconByElementId: TOP_INFO_BAR_ICON_BY_CONTROL_ID,
	});

	function resolve(id: string): HTMLElement | null {
		const nodes = Array.from(
			documentRef.querySelectorAll(`[id="${id}"]`),
		).filter(isHTMLElement);

		return nodes[0] ?? null;
	}

	function capture(id: string): HTMLElement | null {
		const existing = captured.get(id);
		if (existing) {
			return existing;
		}

		const found = resolve(id);
		if (found) {
			captured.set(id, found);
		}

		return found;
	}

	function resolveActionsHost(): HTMLElement | null {
		return documentRef.getElementById(
			ASTRA_CHAT_TOP_BAR_FOREIGN_ACTIONS_ID,
		);
	}

	function resolveIdentity(): HTMLElement | null {
		const node = documentRef.querySelector(ASTRA_CHAT_IDENTITY_SELECTOR);
		return isHTMLElement(node) ? node : null;
	}

	/**
	 * The picker is a real `<select>` so the extension's `change` listener keeps
	 * working. It is laid over the chat name at full size but fully transparent,
	 * so a tap lands on the select itself and the browser opens the native list —
	 * `showPicker()` is unavailable in some mobile browsers, and this needs no
	 * gesture rules to work.
	 *
	 * It hangs off the identity row rather than inside the name element: React
	 * rewrites that div's text when the chat changes, which would wipe it.
	 */
	function adoptPicker(): HTMLSelectElement | null {
		const picker = capture(TOP_INFO_BAR_CHAT_PICKER_ID);
		if (!(picker instanceof HTMLSelectElement)) {
			return null;
		}

		picker.classList.add(ASTRA_CHAT_PICKER_CLASS);

		const identity = resolveIdentity();
		if (identity && picker.parentElement !== identity) {
			identity.appendChild(picker);
		}

		return picker;
	}

	function sync() {
		const host = resolveActionsHost();

		if (host) {
			for (const id of TOP_INFO_BAR_ACTION_IDS) {
				const control = capture(id);
				if (!control || control.parentElement === host) {
					continue;
				}

				host.appendChild(control);
			}
		}

		adoptPicker();
		iconSlots.sync();
	}

	function scheduleSync() {
		if (timerId !== null) {
			return;
		}

		timerId = view.setTimeout(() => {
			timerId = null;
			sync();
		}, 0);
	}

	/**
	 * Astra renders the header from React and TopInfoBar loads on its own schedule,
	 * so either side can arrive first. Watch Astra's own shell: that subtree is ours
	 * and survives `#sheld` being replaced by the chat reconciler.
	 */
	const shell = documentRef.getElementById(ASTRA_CHAT_SESSION_SHELL_ID);
	const scope = isHTMLElement(shell)
		? shell
		: documentRef.getElementById(NATIVE_SHELD_ID);

	if (isHTMLElement(scope)) {
		observer = new MutationObserver(() => {
			scheduleSync();
		});
		observer.observe(scope, { childList: true, subtree: true });
	}

	function restore() {
		const bar = resolve(TOP_INFO_BAR_ID);
		const sheld = documentRef.getElementById(NATIVE_SHELD_ID);

		if (bar) {
			for (const id of TOP_INFO_BAR_ACTION_IDS) {
				const control = captured.get(id) ?? resolve(id);
				if (!control || control.parentElement === bar) {
					continue;
				}

				bar.appendChild(control);
			}

			const picker = captured.get(TOP_INFO_BAR_CHAT_PICKER_ID);
			if (picker && picker.parentElement !== bar) {
				bar.insertBefore(picker, bar.firstChild);
			}

			picker?.classList.remove(ASTRA_CHAT_PICKER_CLASS);

			if (isHTMLElement(sheld) && bar.parentElement !== sheld) {
				const chat = documentRef.getElementById(NATIVE_CHAT_ID);
				sheld.insertBefore(
					bar,
					isHTMLElement(chat) && chat.parentElement === sheld
						? chat
						: null,
				);
			}
		}
	}

	return {
		dispose() {
			observer?.disconnect();
			observer = null;

			if (timerId !== null) {
				view.clearTimeout(timerId);
				timerId = null;
			}

			iconSlots.dispose();
			restore();
			captured.clear();
		},
		restore,
		sync,
	};
}
