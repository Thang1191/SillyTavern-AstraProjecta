/**
 * GuidedGenerations (third-party) injects its own button row into `#send_form`
 * and styles it with hard outlines that do not belong to Astra's chrome. This
 * bridge reparents GG's two button containers into Astra's shortcuts toolbar,
 * so the buttons keep their own click handlers but inherit Astra's visuals.
 *
 * The only stable thing GG exposes is its DOM ids:
 *   #gg-action-button-container     GG's row — never moved, it stays in #send_form
 *   #gg-menu-buttons-container      bookmark + persistent-guides menus   -> moved
 *   #gg-regular-buttons-container   person / continue / impersonate…     -> moved
 *   #gg-qr-container                GG's lazy Quick Reply plumbing       -> not touched
 *
 * `#gg-qr-container` is deliberately left behind: GG moves the native
 * `#qr--bar` into it, and Astra already owns that bar through its own bridge.
 *
 * GG rewrites its row (`buttonContainer.innerHTML = ""`) every time its
 * settings change, so containers are re-resolved on each sync and stale copies
 * left in our host are dropped. Absent extension ⇒ every lookup returns null
 * and every operation is a no-op. `restore()` puts both containers back in GG's
 * original order (menu before the QR container, regular buttons last).
 */
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import type { Root } from "react-dom/client";

import { UiIcon } from "@/components/ui/shared/icon";
import { GUIDED_GENERATIONS_ICON_BY_BUTTON_ID } from "@/packages/features/chat-session/send-form/bridges/guidedGenerationsActionIcons";
import { NATIVE_SEND_FORM_ID } from "@/packages/features/chat-session/send-form/contracts/dom";

export const GUIDED_GENERATIONS_ACTION_CONTAINER_ID =
	"gg-action-button-container";
export const GUIDED_GENERATIONS_MENU_CONTAINER_ID = "gg-menu-buttons-container";
export const GUIDED_GENERATIONS_REGULAR_CONTAINER_ID =
	"gg-regular-buttons-container";
export const GUIDED_GENERATIONS_QR_CONTAINER_ID = "gg-qr-container";

const MOVED_CONTAINER_IDS = [
	GUIDED_GENERATIONS_MENU_CONTAINER_ID,
	GUIDED_GENERATIONS_REGULAR_CONTAINER_ID,
] as const;

export interface GuidedGenerationsActionsBridge {
	attachTo(host: HTMLElement): void;
	dispose(): void;
	restore(): void;
	sync(): void;
}

function isHTMLElementForDocument(
	documentRef: Document,
	value: unknown,
): value is HTMLElement {
	const HTMLElementConstructor =
		documentRef.defaultView?.HTMLElement ??
		(typeof HTMLElement === "function" ? HTMLElement : null);
	return Boolean(
		HTMLElementConstructor && value instanceof HTMLElementConstructor,
	);
}

export function createGuidedGenerationsActionsBridge({
	documentRef = document,
}: {
	documentRef?: Document;
} = {}): GuidedGenerationsActionsBridge {
	let attachedHost: HTMLElement | null = null;
	let rowObserver: MutationObserver | null = null;
	let rowSourceObserver: MutationObserver | null = null;
	let observedRow: HTMLElement | null = null;
	let frameId: number | null = null;
	let isSyncing = false;

	const iconRoots = new Map<HTMLElement, Root>();

	const view = documentRef.defaultView ?? window;

	function cancelFrame(id: number) {
		if (typeof view.cancelAnimationFrame === "function") {
			view.cancelAnimationFrame(id);
			return;
		}

		view.clearTimeout(id);
	}

	function requestFrame(callback: FrameRequestCallback): number {
		if (typeof view.requestAnimationFrame === "function") {
			return view.requestAnimationFrame(callback);
		}

		return view.setTimeout(() => {
			callback(view.performance?.now() ?? Date.now());
		}, 0);
	}

	function resolveConnectedHost(): HTMLElement | null {
		if (
			isHTMLElementForDocument(documentRef, attachedHost) &&
			attachedHost.isConnected
		) {
			return attachedHost;
		}

		return null;
	}

	/**
	 * GG can leave a detached-after-rebuild copy in our host while a fresh node
	 * with the same id lands back in its own row. Prefer the copy that is not
	 * already ours so a rebuild is followed rather than pinned to the stale node.
	 */
	function resolveContainer(
		id: string,
		host: HTMLElement,
	): HTMLElement | null {
		const candidates = resolveContainers(id);

		if (candidates.length === 0) {
			return null;
		}

		return (
			candidates.find((node) => node.parentElement !== host) ??
			candidates[0]
		);
	}

	/**
	 * `getElementById` is not enough here: GuidedGenerations reuses ids, so a
	 * rebuilt copy and the copy we already moved both exist for a moment. Query
	 * the document in tree order and decide by parent instead.
	 */
	function resolveContainers(id: string): HTMLElement[] {
		return Array.from(documentRef.querySelectorAll(`[id="${id}"]`)).filter(
			(node) => isHTMLElementForDocument(documentRef, node),
		) as HTMLElement[];
	}

	function dropStaleCopies(host: HTMLElement, id: string, keep: HTMLElement) {
		for (const child of Array.from(host.children)) {
			if (child === keep) {
				continue;
			}

			if (
				isHTMLElementForDocument(documentRef, child) &&
				child.id === id
			) {
				child.remove();
			}
		}
	}

	/**
	 * GG renders Font Awesome glyphs. Swap them for Astra's Lucide set so the row
	 * matches the surrounding buttons; the glyph itself is suppressed in CSS
	 * (`::before { content: none }`), the node we add is the visible icon.
	 */
	function injectIcons() {
		const host = resolveConnectedHost();
		if (!host) {
			return;
		}

		for (const [buttonId, icon] of Object.entries(
			GUIDED_GENERATIONS_ICON_BY_BUTTON_ID,
		)) {
			const buttons = resolveContainers(buttonId);
			for (const button of buttons) {
				if (
					button.dataset.astraGgIcon === "true" ||
					!host.contains(button)
				) {
					continue;
				}

				const slot = documentRef.createElement("span");
				slot.setAttribute("data-astra-gg-icon", "true");
				button.appendChild(slot);

				const root = createRoot(slot);
				flushSync(() => {
					root.render(
						createElement(UiIcon, {
							"aria-hidden": true,
							icon,
							size: "md",
						}),
					);
				});

				button.dataset.astraGgIcon = "true";
				iconRoots.set(button, root);
			}
		}

		releaseDetachedIcons();
	}

	/**
	 * GG throws its buttons away on every settings change. Unmount the roots that
	 * point at those dead nodes so they are not kept alive by the map.
	 */
	function releaseDetachedIcons() {
		for (const [button, root] of Array.from(iconRoots)) {
			if (button.isConnected) {
				continue;
			}

			root.unmount();
			iconRoots.delete(button);
		}
	}

	/** Hand the buttons back to GG with their original glyphs. */
	function removeIcons() {
		for (const [button, root] of iconRoots) {
			root.unmount();
			delete button.dataset.astraGgIcon;
			button.querySelector('[data-astra-gg-icon="true"]')?.remove();
		}

		iconRoots.clear();
	}

	function sync() {
		const host = resolveConnectedHost();
		if (!host) {
			return;
		}

		isSyncing = true;
		try {
			for (const id of MOVED_CONTAINER_IDS) {
				const container = resolveContainer(id, host);
				if (!container) {
					continue;
				}

				dropStaleCopies(host, id, container);

				if (container.parentElement !== host) {
					host.appendChild(container);
				}
			}

			injectIcons();
		} finally {
			isSyncing = false;
		}
	}

	function scheduleSync() {
		if (frameId !== null) {
			cancelFrame(frameId);
		}

		frameId = requestFrame(() => {
			frameId = null;
			sync();
		});
	}

	function restore() {
		const row = documentRef.getElementById(
			GUIDED_GENERATIONS_ACTION_CONTAINER_ID,
		);
		if (!isHTMLElementForDocument(documentRef, row)) {
			return;
		}

		const host = isHTMLElementForDocument(documentRef, attachedHost)
			? attachedHost
			: null;

		function pickMoved(id: string): HTMLElement | null {
			const candidates = resolveContainers(id);
			if (candidates.length === 0) {
				return null;
			}

			return (
				candidates.find(
					(node) => host && node.parentElement === host,
				) ?? candidates[0]
			);
		}

		const qrContainer = documentRef.getElementById(
			GUIDED_GENERATIONS_QR_CONTAINER_ID,
		);
		const anchor =
			isHTMLElementForDocument(documentRef, qrContainer) &&
			qrContainer.parentElement === row
				? qrContainer
				: null;

		const menu = pickMoved(GUIDED_GENERATIONS_MENU_CONTAINER_ID);
		if (menu && menu.parentElement !== row) {
			row.insertBefore(menu, anchor);
		}

		const regular = pickMoved(GUIDED_GENERATIONS_REGULAR_CONTAINER_ID);
		if (regular && regular.parentElement !== row) {
			row.appendChild(regular);
		}
	}

	/**
	 * Scope matters: an earlier version watched `document.body` with `subtree`,
	 * which perturbed every other mutation consumer on the page (including
	 * SillyTavern's own menu observers). Watch only the two nodes involved —
	 * `#send_form` for GG's row appearing, and GG's row for its children being
	 * rebuilt.
	 */
	function startObserving() {
		const sendForm = documentRef.getElementById(NATIVE_SEND_FORM_ID);
		if (!isHTMLElementForDocument(documentRef, sendForm)) {
			return;
		}

		rowSourceObserver = new MutationObserver(() => {
			const row = resolveRow();
			if (!row) {
				return;
			}

			observeRow(row);
			sync();
		});
		rowSourceObserver.observe(sendForm, { childList: true });

		const existingRow = resolveRow();
		if (existingRow) {
			observeRow(existingRow);
		}
	}

	function resolveRow(): HTMLElement | null {
		const rows = resolveContainers(GUIDED_GENERATIONS_ACTION_CONTAINER_ID);
		return rows[0] ?? null;
	}

	function observeRow(row: HTMLElement) {
		if (observedRow === row) {
			return;
		}

		rowObserver?.disconnect();
		observedRow = row;
		rowObserver = new MutationObserver(() => {
			if (isSyncing) {
				return;
			}

			scheduleSync();
		});
		rowObserver.observe(row, { childList: true });
	}

	startObserving();

	return {
		attachTo(host: HTMLElement) {
			attachedHost = host;
			sync();
		},
		dispose() {
			rowSourceObserver?.disconnect();
			rowSourceObserver = null;
			rowObserver?.disconnect();
			rowObserver = null;
			observedRow = null;

			if (frameId !== null) {
				cancelFrame(frameId);
				frameId = null;
			}

			removeIcons();
			restore();
			attachedHost = null;
		},
		restore,
		sync,
	};
}
