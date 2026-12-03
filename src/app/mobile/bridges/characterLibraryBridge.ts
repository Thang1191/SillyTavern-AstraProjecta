/**
 * Character Library (SillyTavern-CharacterLibrary) opens as a fixed overlay
 * (`#charlib-embedded-container`) inside `document.body`, sized from
 * `--topBarBlockSize`.
 *
 * Two things break under Astra's header:
 *   - SillyTavern's own `--topBarBlockSize` is ~35px, so the overlay starts
 *     inside Astra's 52px header and covers its lower half. Fixed in
 *     `mobile-chat-top-bar.css` by publishing Astra's header height under
 *     `body.astra-projecta-mobile-layout`.
 *   - with `showTopBar=1` the extension hides its own back button and expects the
 *     host's top bar to provide the way out. Astra's header has no Character
 *     Library control, so the pane could not be closed. The extension exposes
 *     `cl-show-topbar` for exactly this: send `value: false` and its back button
 *     comes back.
 *
 * Everything here is a no-op when the extension is not installed or never opened.
 */
export const CHARACTER_LIBRARY_CONTAINER_ID = "charlib-embedded-container";
export const CHARACTER_LIBRARY_IFRAME_ID = "charlib-embedded-iframe";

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

	const view = documentRef.defaultView ?? window;

	function resolveContainer(): HTMLElement | null {
		const node = documentRef.getElementById(CHARACTER_LIBRARY_CONTAINER_ID);
		return isHTMLElement(node) ? node : null;
	}

	function resolveIframe(): HTMLIFrameElement | null {
		const node = documentRef.getElementById(CHARACTER_LIBRARY_IFRAME_ID);
		return node instanceof HTMLIFrameElement ? node : null;
	}

	/** Ask the app to show its own back button, since Astra supplies no close. */
	function offerBackButton() {
		const frame = resolveIframe();
		const target = frame?.contentWindow;

		if (!target) {
			return;
		}

		try {
			target.postMessage(
				{
					source: "character-library-host",
					type: "cl-show-topbar",
					value: false,
				},
				view.location.origin,
			);
		} catch {
			// Cross-origin iframe (should not happen): nothing to do.
		}
	}

	function watchContainer(container: HTMLElement) {
		if (observedContainer === container) {
			return;
		}

		containerObserver?.disconnect();
		observedContainer = container;

		containerObserver = new MutationObserver(() => {
			if (container.style.display !== "none") {
				offerBackButton();
			}
		});
		containerObserver.observe(container, {
			attributeFilter: ["style"],
			attributes: true,
		});

		offerBackButton();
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

	/**
	 * A reload of the iframe (the app rebuilding itself) drops the flag it was
	 * given, so re-send once it has loaded.
	 */
	const onFrameLoad = () => {
		offerBackButton();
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
		},
	};
}
