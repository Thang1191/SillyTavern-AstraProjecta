/**
 * Home screen state bridge.
 *
 * SillyTavern renders its welcome panel (`.welcomePanel`) as the first child of
 * `#chat` while no chat is loaded, and the greeting messages ST seeds a new chat
 * with sit right after it in the same transcript. The home screen restyle needs
 * to tell those two contexts apart, but ST publishes no class for it, so the
 * bridge tags `#chat` itself.
 *
 * Additive and reversible: the only thing written is one class, and removing the
 * panel (or unmounting the feature) takes the class off again.
 */
export const HOME_ACTIVE_CLASS = "astra-home-active";

const CHAT_SELECTOR = "chat";
const SHELL_SELECTOR = "astra-chat-session-shell";
const WELCOME_PANEL_SELECTOR = ":scope > .welcomePanel";

export interface HomeScreenFeature {
	mount(): void;
	unmount(): void;
	dispose(): void;
}

export function createHomeScreenFeature({
	documentRef = document,
}: {
	documentRef?: Document;
} = {}): HomeScreenFeature {
	let observer: MutationObserver | null = null;
	let chat: HTMLElement | null = null;

	const sync = () => {
		if (!chat || !chat.isConnected) {
			chat = documentRef.getElementById(CHAT_SELECTOR);
		}

		if (!chat) {
			return;
		}

		const isHome = chat.querySelector(WELCOME_PANEL_SELECTOR) !== null;
		// The shell carries the class too: `#chat` is only as tall as its
		// transcript, so the home scrim has to be painted by the element that
		// actually fills the viewport.
		const targets = [
			chat,
			documentRef.getElementById(SHELL_SELECTOR),
		].filter((element): element is HTMLElement => element !== null);

		for (const target of targets) {
			if (target.classList.contains(HOME_ACTIVE_CLASS) !== isHome) {
				target.classList.toggle(HOME_ACTIVE_CLASS, isHome);
			}
		}
	};

	const mount = () => {
		if (observer) {
			return;
		}

		sync();

		const observationTarget = chat ?? documentRef.body;
		if (!observationTarget) {
			return;
		}

		observer = new MutationObserver(() => {
			sync();
		});
		observer.observe(observationTarget, {
			childList: true,
			subtree: observationTarget !== chat,
		});
	};

	const unmount = () => {
		observer?.disconnect();
		observer = null;
		for (const selector of [CHAT_SELECTOR, SHELL_SELECTOR]) {
			documentRef
				.getElementById(selector)
				?.classList.remove(HOME_ACTIVE_CLASS);
		}
		chat?.classList.remove(HOME_ACTIVE_CLASS);
		chat = null;
	};

	return {
		dispose: unmount,
		mount,
		unmount,
	};
}
