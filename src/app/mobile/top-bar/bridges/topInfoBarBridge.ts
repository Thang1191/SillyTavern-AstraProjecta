/**
 * Chat Top Bar (Cohee's "Extension-TopInfoBar") ships a second header row inside
 * `#sheld`: sidebar toggle, connection profiles, chat picker, in-chat search,
 * chat manager, new chat, rename, delete, close.
 *
 * Astra keeps only the chat-scoped controls, and not as a second row:
 *   - the chat picker moves onto Astra's own chat name — tapping the name opens
 *     the same native `<select>` popup, so the look stays Astra's
 *   - rename / delete / close join the header's action group, right of search
 *   - the rest of the bar is hidden by `mobile-chat-top-bar.css`
 *
 * The controls are the extension's own nodes: its listeners, i18n and
 * `not-in-chat` state keep working because it holds module-level references
 * rather than querying inside the bar. `restore()` puts every node back where
 * TopInfoBar built it.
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
export const ASTRA_CHAT_NAME_SELECTOR = ".astra-chat-top-bar__name";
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
	let chatNameElement: HTMLElement | null = null;
	let pickerHandler: ((event: Event) => void) | null = null;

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

	function resolveActionsHost(): HTMLElement | null {
		return documentRef.getElementById(
			ASTRA_CHAT_TOP_BAR_FOREIGN_ACTIONS_ID,
		);
	}

	function resolveChatName(): HTMLElement | null {
		const node = documentRef.querySelector(ASTRA_CHAT_NAME_SELECTOR);
		return isHTMLElement(node) ? node : null;
	}

	function resolvePicker(): HTMLSelectElement | null {
		const node = resolve(TOP_INFO_BAR_CHAT_PICKER_ID);
		return node instanceof HTMLSelectElement ? node : null;
	}

	/**
	 * The picker stays a real `<select>` so the extension's `change` listener keeps
	 * working, but it is parked invisibly inside the chat name and opened through
	 * `showPicker()` — the shown list is the extension's own chat list.
	 */
	function adoptPicker(picker: HTMLSelectElement, name: HTMLElement) {
		picker.classList.add(ASTRA_CHAT_PICKER_CLASS);

		if (picker.parentElement !== name) {
			name.appendChild(picker);
		}

		if (chatNameElement === name && pickerHandler) {
			return;
		}

		detachPickerHandler();
		chatNameElement = name;
		pickerHandler = (event: Event) => {
			if (event.type === "keydown") {
				const key = (event as KeyboardEvent).key;
				if (key !== "Enter" && key !== " ") {
					return;
				}
			}

			event.preventDefault();
			event.stopPropagation();

			try {
				picker.showPicker?.();
			} catch {
				// showPicker only opens inside a user gesture; the click already is one.
			}
		};

		name.dataset.astraChatPicker = "true";
		name.setAttribute("aria-haspopup", "listbox");
		name.addEventListener("click", pickerHandler);
		name.addEventListener("keydown", pickerHandler);
	}

	function detachPickerHandler() {
		if (chatNameElement && pickerHandler) {
			chatNameElement.removeEventListener("click", pickerHandler);
			chatNameElement.removeEventListener("keydown", pickerHandler);
			delete chatNameElement.dataset.astraChatPicker;
			chatNameElement.removeAttribute("aria-haspopup");
		}

		chatNameElement = null;
		pickerHandler = null;
	}

	function sync() {
		const host = resolveActionsHost();

		if (host) {
			for (const id of TOP_INFO_BAR_ACTION_IDS) {
				const control = resolve(id);
				if (!control || control.parentElement === host) {
					continue;
				}

				host.appendChild(control);
			}
		}

		const picker = resolvePicker();
		const name = resolveChatName();
		if (picker && name) {
			adoptPicker(picker, name);
		}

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
		detachPickerHandler();

		const bar = resolve(TOP_INFO_BAR_ID);
		const sheld = documentRef.getElementById(NATIVE_SHELD_ID);
		if (!bar || !isHTMLElement(sheld)) {
			return;
		}

		for (const id of TOP_INFO_BAR_ACTION_IDS) {
			const control = resolve(id);
			if (!control || control.parentElement === bar) {
				continue;
			}

			bar.appendChild(control);
		}

		const picker = resolvePicker();
		if (picker && picker.parentElement !== bar) {
			bar.insertBefore(picker, bar.firstChild);
		}

		if (bar.parentElement !== sheld) {
			const chat = documentRef.getElementById(NATIVE_CHAT_ID);
			sheld.insertBefore(
				bar,
				isHTMLElement(chat) && chat.parentElement === sheld
					? chat
					: null,
			);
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
		},
		restore,
		sync,
	};
}
