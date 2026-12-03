/**
 * Character Library (SillyTavern-CharacterLibrary) opens as a fixed overlay
 * (`#charlib-embedded-container`) inside `document.body`, sized from
 * `--topBarBlockSize`.
 *
 * Three things do not fit Astra out of the box:
 *   - SillyTavern publishes ~35px in that variable, so the overlay started inside
 *     Astra's 52px header and covered its lower half. Fixed in
 *     `mobile-chat-top-bar.css` by publishing our header height under
 *     `body.astra-projecta-mobile-layout`.
 *   - the extension's own close control is force-hidden on mobile
 *     (`html.cl-mobile .embedded-back-btn { display: none !important }`) and its
 *     own top bar is hidden with it, so it expects the host's top bar to close the
 *     pane. Astra's header has no Character Library control, so there was no way
 *     out: a close button joins the header's action group while the pane is open.
 *   - it ships its own blue-on-navy theme. Its colours are almost entirely custom
 *     properties, so Astra's palette is applied by overriding those tokens inside
 *     the iframe instead of editing the extension.
 *
 * Everything here is a no-op when the extension is not installed or never opened.
 */
export const CHARACTER_LIBRARY_CONTAINER_ID = "charlib-embedded-container";
export const CHARACTER_LIBRARY_IFRAME_ID = "charlib-embedded-iframe";
export const ASTRA_CHARACTER_LIBRARY_CLOSE_ID = "astra-charlib-close";
export const ASTRA_CHARACTER_LIBRARY_THEME_ID = "astra-charlib-theme";

/**
 * Character Library is theme-driven (362 `var(--accent*)` uses alone), so the
 * palette can be applied from here. Values mirror `--astra-projecta-theme-*` in
 * `globals.css`: base #0a0a0a, raised #171717, foreground #f5f5f5, muted #a3a3a3,
 * 8% borders, and a white accent that takes dark foreground text.
 */
export const CHARACTER_LIBRARY_THEME_CSS = `
	:root {
		--bg-primary: rgb(10 10 10);
		--bg-secondary: rgb(23 23 23);
		--text-primary: rgb(245 245 245);
		--text-secondary: rgb(163 163 163);
		--text-faint: rgb(143 143 143);
		--text-muted: rgb(111 111 111);
		--accent: rgb(245 245 245);
		--accent-rgb: 245, 245, 245;
		--accent-hover: rgb(255 255 255);
		--accent-glow: rgb(245 245 245 / 18%);
		--accent-secondary: rgb(212 212 212);
		--accent-secondary-rgb: 212, 212, 212;
		--accent-text: rgb(10 10 10);
		--glass-bg: rgb(23 23 23 / 72%);
		--glass-border: rgb(255 255 255 / 8%);
		--card-bg: rgb(255 255 255 / 4%);
		--modal-bg: rgb(23 23 23 / 92%);

		/* Astra's radii scale from 10px, not 8px. */
		--radius-sm: 6px;
		--radius-sm-alt: 6px;
		--radius-md: 8px;
		--radius-lg: 10px;
		--radius-xl: 12px;
		--radius-2xl: 14px;
		--radius-2xl-alt: 16px;
	}

	/* Same stack as --astra-projecta-font-sans. */
	body,
	button,
	input,
	select,
	textarea {
		font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
			"Segoe UI", sans-serif;
	}
`;

export interface CharacterLibraryBridge {
	dispose(): void;
}

function isHTMLElement(value: unknown): value is HTMLElement {
	return typeof HTMLElement !== "undefined" && value instanceof HTMLElement;
}

export function createCharacterLibraryBridge({
	documentRef = document,
}: {
	documentRef?: Document;
} = {}): CharacterLibraryBridge {
	let bodyObserver: MutationObserver | null = null;
	let containerObserver: MutationObserver | null = null;
	let shellObserver: MutationObserver | null = null;
	let observedContainer: HTMLElement | null = null;
	let retryTimer: number | null = null;

	const view = documentRef.defaultView ?? window;

	function resolveContainer(): HTMLElement | null {
		const node = documentRef.getElementById(CHARACTER_LIBRARY_CONTAINER_ID);
		return isHTMLElement(node) ? node : null;
	}

	function resolveIframe(): HTMLIFrameElement | null {
		const node = documentRef.getElementById(CHARACTER_LIBRARY_IFRAME_ID);
		return node instanceof HTMLIFrameElement ? node : null;
	}

	function resolveActionsHost(): HTMLElement | null {
		return documentRef.getElementById("astra-chat-top-bar-foreign-actions");
	}

	function isPaneOpen(container: HTMLElement | null): boolean {
		return Boolean(container && container.style.display !== "none");
	}

	function requestClose() {
		/*
		 * The host extension listens on the top window, so the message has to land
		 * there — posting to the iframe's own window (the obvious-looking
		 * `iframe.contentWindow.postMessage`) delivers it to the app instead, which
		 * ignores it.
		 */
		view.postMessage(
			{ source: "character-library", type: "cl-close" },
			view.location.origin,
		);
	}

	/** Astra's header gains an X while the pane is open; it closes the same way. */
	function syncCloseButton(open: boolean) {
		const existing = documentRef.getElementById(
			ASTRA_CHARACTER_LIBRARY_CLOSE_ID,
		);

		if (!open) {
			existing?.remove();
			return;
		}

		const host = resolveActionsHost();
		if (!host) {
			return;
		}

		if (existing) {
			if (existing.parentElement !== host) {
				host.appendChild(existing);
			}
			return;
		}

		const button = documentRef.createElement("button");
		button.id = ASTRA_CHARACTER_LIBRARY_CLOSE_ID;
		button.type = "button";
		button.className = "astra-chat-top-bar__overlay-close";
		button.setAttribute("aria-label", "Back to chat");
		button.title = "Back to chat";
		// Arrow, not a second X: the header already has one for closing the chat.
		button.innerHTML =
			'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>';
		button.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();
			requestClose();
		});

		host.appendChild(button);
	}

	/** Colours have to land after the app's own stylesheet, and after any reload. */
	function installTheme(): boolean {
		const doc = resolveIframe()?.contentDocument;
		if (!doc?.head) {
			return false;
		}

		if (!doc.getElementById(ASTRA_CHARACTER_LIBRARY_THEME_ID)) {
			const style = doc.createElement("style");
			style.id = ASTRA_CHARACTER_LIBRARY_THEME_ID;
			style.textContent = CHARACTER_LIBRARY_THEME_CSS;
			doc.head.appendChild(style);
		}

		return true;
	}

	function sync() {
		const container = resolveContainer();
		const open = isPaneOpen(container);

		syncCloseButton(open);

		if (open) {
			installTheme();
		}
	}

	/** The pane's iframe is created lazily and loads its app after insertion. */
	function scheduleRetry() {
		if (retryTimer !== null) {
			return;
		}

		retryTimer = view.setTimeout(() => {
			retryTimer = null;
			sync();

			if (!isPaneOpen(resolveContainer())) {
				return;
			}

			if (!installTheme()) {
				scheduleRetry();
			}
		}, 250);
	}

	function watchContainer(container: HTMLElement) {
		if (observedContainer === container) {
			return;
		}

		containerObserver?.disconnect();
		observedContainer = container;

		containerObserver = new MutationObserver(() => {
			sync();
			scheduleRetry();
		});
		containerObserver.observe(container, {
			attributeFilter: ["style"],
			attributes: true,
		});

		sync();
	}

	const container = resolveContainer();
	if (container) {
		watchContainer(container);
	}

	bodyObserver = new MutationObserver(() => {
		const found = resolveContainer();
		if (found) {
			watchContainer(found);
			sync();
		}
	});
	bodyObserver.observe(documentRef.body, { childList: true });

	/** The header remounts (message search, chat switches), so re-place the X. */
	const shell = documentRef.getElementById("astra-chat-session-shell");
	if (isHTMLElement(shell)) {
		shellObserver = new MutationObserver(() => {
			sync();
		});
		shellObserver.observe(shell, { childList: true, subtree: true });
	}

	const onFrameLoad = () => {
		sync();
	};
	documentRef.addEventListener("load", onFrameLoad, true);

	return {
		dispose() {
			bodyObserver?.disconnect();
			bodyObserver = null;
			containerObserver?.disconnect();
			containerObserver = null;
			shellObserver?.disconnect();
			shellObserver = null;
			observedContainer = null;
			documentRef.removeEventListener("load", onFrameLoad, true);

			if (retryTimer !== null) {
				view.clearTimeout(retryTimer);
				retryTimer = null;
			}

			documentRef
				.getElementById(ASTRA_CHARACTER_LIBRARY_CLOSE_ID)
				?.remove();
			resolveIframe()
				?.contentDocument?.getElementById(
					ASTRA_CHARACTER_LIBRARY_THEME_ID,
				)
				?.remove();
		},
	};
}
