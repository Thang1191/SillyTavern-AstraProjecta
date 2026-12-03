/**
 * Character Library (SillyTavern-CharacterLibrary) opens as a fixed overlay
 * (`#charlib-embedded-container`) inside `document.body`, sized from
 * `--topBarBlockSize`.
 *
 * Two things break under Astra's header:
 *   - SillyTavern publishes ~35px in that variable, so the overlay started inside
 *     Astra's 52px header and covered its lower half. Fixed in
 *     `mobile-chat-top-bar.css` by publishing our header height under
 *     `body.astra-projecta-mobile-layout`.
 *   - the extension's own close control is force-hidden on mobile
 *     (`html.cl-mobile .embedded-back-btn { display: none !important }`) and its
 *     own top bar is hidden with it, so it expects the host's top bar to close the
 *     pane. Astra's header has no Character Library control, so there was no way
 *     out. This injects a close button into the pane that speaks the app's own
 *     `cl-close` message.
 *
 * Everything here is a no-op when the extension is not installed or never opened.
 */
export const CHARACTER_LIBRARY_CONTAINER_ID = "charlib-embedded-container";
export const CHARACTER_LIBRARY_IFRAME_ID = "charlib-embedded-iframe";
export const ASTRA_CHARACTER_LIBRARY_CLOSE_ID = "astra-charlib-close";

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

	/**
	 * The app's own close control is hidden on mobile, along with its top bar, so
	 * the pane gets one from Astra. It posts the app's `cl-close` message, which the
	 * host extension turns into `hideEmbedded()` — the same path its back button
	 * takes.
	 */
	function installCloseButton(): boolean {
		const frame = resolveIframe();
		const doc = frame?.contentDocument;
		const win = frame?.contentWindow;

		if (!frame || !doc?.body || !win) {
			return false;
		}

		if (doc.getElementById(ASTRA_CHARACTER_LIBRARY_CLOSE_ID)) {
			return true;
		}

		const button = doc.createElement("button");
		button.id = ASTRA_CHARACTER_LIBRARY_CLOSE_ID;
		button.type = "button";
		button.setAttribute("aria-label", "Close Character Library");
		button.innerHTML =
			'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

		Object.assign(button.style, {
			alignItems: "center",
			backdropFilter: "blur(8px)",
			background: "rgba(0, 0, 0, 0.45)",
			border: "0",
			borderRadius: "999px",
			color: "#f5f5f5",
			cursor: "pointer",
			display: "inline-flex",
			height: "36px",
			justifyContent: "center",
			position: "fixed",
			right: "10px",
			top: "10px",
			width: "36px",
			zIndex: "2147483000",
		});

		button.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();

			/*
			 * The host extension listens on the top window, so the message has to
			 * land there — posting to the iframe's own window (the obvious-looking
			 * `win.postMessage`) delivers it to the app instead, which ignores it.
			 */
			view.postMessage(
				{ source: "character-library", type: "cl-close" },
				view.location.origin,
			);
		});

		doc.body.appendChild(button);
		return true;
	}

	/** The iframe is created lazily and loads its app after insertion. */
	function scheduleInstall() {
		if (retryTimer !== null) {
			return;
		}

		retryTimer = view.setTimeout(() => {
			retryTimer = null;

			if (!installCloseButton()) {
				scheduleInstall();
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
			if (container.style.display !== "none") {
				scheduleInstall();
			}
		});
		containerObserver.observe(container, {
			attributeFilter: ["style"],
			attributes: true,
		});

		scheduleInstall();
	}

	const container = resolveContainer();
	if (container) {
		watchContainer(container);
	}

	bodyObserver = new MutationObserver(() => {
		const found = resolveContainer();
		if (found) {
			watchContainer(found);
		}
	});
	bodyObserver.observe(documentRef.body, { childList: true });

	/** A reloaded iframe rebuilds its body and loses the button. */
	const onFrameLoad = () => {
		scheduleInstall();
	};
	documentRef.addEventListener("load", onFrameLoad, true);

	return {
		dispose() {
			bodyObserver?.disconnect();
			bodyObserver = null;
			containerObserver?.disconnect();
			containerObserver = null;
			observedContainer = null;
			documentRef.removeEventListener("load", onFrameLoad, true);

			if (retryTimer !== null) {
				view.clearTimeout(retryTimer);
				retryTimer = null;
			}

			resolveIframe()
				?.contentDocument?.getElementById(
					ASTRA_CHARACTER_LIBRARY_CLOSE_ID,
				)
				?.remove();
		},
	};
}
