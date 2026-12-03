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
 *     out: a back button joins the header's action group while the pane is open.
 *   - it ships its own blue-on-navy, Font-Awesome-flavoured UI. Astra's design
 *     language is monochrome (#0a0a0a base, #171717 raised, #f5f5f5 foreground,
 *     #a3a3a3 muted, 8% hairlines, 10px radii, system sans, Lucide icons), so the
 *     extension's tokens and chrome are restyled inside the iframe rather than
 *     editing it.
 *
 * Everything here is a no-op when the extension is not installed or never opened.
 */
import * as Icons from "@/components/ui/shared/icons";
import type { LucideIcon } from "@/components/ui/shared/icons";

export const CHARACTER_LIBRARY_CONTAINER_ID = "charlib-embedded-container";
export const CHARACTER_LIBRARY_IFRAME_ID = "charlib-embedded-iframe";
export const ASTRA_CHARACTER_LIBRARY_CLOSE_ID = "astra-charlib-close";
export const ASTRA_CHARACTER_LIBRARY_THEME_ID = "astra-charlib-theme";
export const ASTRA_CHARACTER_LIBRARY_EXIT_CLASS = "astra-charlib-closing";

/** Matches `astra-charlib-pane-out` in `mobile-chat-top-bar.css`. */
const CHAR_LIBRARY_EXIT_MS = 260;
const EXIT_CLASS = ASTRA_CHARACTER_LIBRARY_EXIT_CLASS;

/**
 * Palette, mirroring `--astra-projecta-theme-*` and the canonical tint ramp in
 * `globals.css`, plus a few local ramps so the chrome below reads in Astra terms.
 */
const CHARACTER_LIBRARY_TOKENS_CSS = `
	:root {
		color-scheme: dark;
		--bg-primary: rgb(10 10 10) !important;
		--bg-secondary: rgb(23 23 23) !important;
		--text-primary: rgb(245 245 245) !important;
		--text-secondary: rgb(163 163 163) !important;
		--text-faint: rgb(143 143 143) !important;
		--text-muted: rgb(111 111 111) !important;
		--accent: rgb(245 245 245) !important;
		--accent-rgb: 245, 245, 245 !important;
		--accent-hover: rgb(255 255 255) !important;
		--accent-glow: rgb(245 245 245 / 12%) !important;
		--accent-secondary: rgb(212 212 212) !important;
		--accent-secondary-rgb: 212, 212, 212 !important;
		--accent-text: rgb(10 10 10) !important;
		--glass-bg: rgb(23 23 23 / 84%) !important;
		--glass-border: rgb(255 255 255 / 8%) !important;
		--card-bg: rgb(255 255 255 / 4%) !important;
		--modal-bg: rgb(23 23 23 / 96%) !important;

		/* Astra's radius scale is derived from 10px. */
		--radius-sm: 6px !important;
		--radius-sm-alt: 6px !important;
		--radius-md: 8px !important;
		--radius-lg: 10px !important;
		--radius-xl: 12px !important;
		--radius-2xl: 14px !important;
		--radius-2xl-alt: 16px !important;
		--radius-3xl: 18px !important;

		--astra-cl-base: rgb(245 245 245) !important;
		--astra-cl-base-t80: rgb(245 245 245 / 80%) !important;
		--astra-cl-muted: rgb(163 163 163) !important;
		--astra-cl-surface-t5: rgb(255 255 255 / 5%) !important;
		--astra-cl-surface-t10: rgb(255 255 255 / 10%) !important;
		--astra-cl-border: rgb(255 255 255 / 8%) !important;
		--astra-cl-border-t20: rgb(255 255 255 / 20%) !important;
		--astra-cl-on-accent: rgb(10 10 10) !important;
	}

	body,
	button,
	input,
	select,
	textarea {
		font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
			"Segoe UI", sans-serif;
	}
`;

/**
 * Character Library draws Font Awesome glyphs; Astra's language is Lucide's
 * 2px-stroke set. Each mapped class loses its glyph and paints the Lucide shape
 * as a mask in `currentColor`, so sizing, colour and hover states keep working.
 */
const FA_ICON_BY_CLASS: Record<string, LucideIcon> = {
	"fa-arrow-left": Icons.ArrowLeft,
	"fa-arrow-right": Icons.ArrowRight,
	"fa-arrows-rotate": Icons.RefreshCw,
	"fa-ban": Icons.Ban,
	"fa-check": Icons.Check,
	"fa-check-circle": Icons.CircleCheck,
	"fa-chevron-down": Icons.ChevronDown,
	"fa-chevron-left": Icons.ChevronLeft,
	"fa-chevron-right": Icons.ChevronRight,
	"fa-circle-check": Icons.CircleCheck,
	"fa-circle-info": Icons.Info,
	"fa-clone": Icons.Copy,
	"fa-clock-rotate-left": Icons.History,
	"fa-comments": Icons.MessagesSquare,
	"fa-copy": Icons.Copy,
	"fa-download": Icons.Download,
	"fa-ellipsis-vertical": Icons.EllipsisVertical,
	"fa-expand": Icons.Maximize,
	"fa-eye": Icons.Eye,
	"fa-eye-slash": Icons.EyeOff,
	"fa-filter": Icons.Filter,
	"fa-folder": Icons.FolderOpen,
	"fa-gear": Icons.Settings,
	"fa-globe": Icons.Globe,
	"fa-heart": Icons.Heart,
	"fa-image": Icons.Image,
	"fa-images": Icons.Images,
	"fa-info-circle": Icons.Info,
	"fa-key": Icons.Key,
	"fa-layer-group": Icons.Layers,
	"fa-lightbulb": Icons.Lightbulb,
	"fa-link": Icons.Link,
	"fa-magnifying-glass": Icons.Search,
	"fa-minus": Icons.Minus,
	"fa-mobile-screen": Icons.Smartphone,
	"fa-pencil": Icons.Pencil,
	"fa-plus": Icons.Plus,
	"fa-puzzle-piece": Icons.Puzzle,
	"fa-search": Icons.Search,
	"fa-share-nodes": Icons.Share2,
	"fa-sliders": Icons.SlidersHorizontal,
	"fa-star": Icons.Star,
	"fa-stop": Icons.Square,
	"fa-tag": Icons.Tag,
	"fa-tags": Icons.Tags,
	"fa-trash": Icons.Trash2,
	"fa-triangle-exclamation": Icons.TriangleAlert,
	"fa-upload": Icons.Upload,
	"fa-user": Icons.User,
	"fa-users": Icons.Users,
	"fa-wand-magic-sparkles": Icons.WandSparkles,
	"fa-xmark": Icons.X,
	"fa-times": Icons.X,
};

type IconNode = Array<[string, Record<string, string>]>;

/**
 * Lucide icons expose their primitives as `iconNode`, which avoids pulling a
 * server renderer in just to serialise a mask.
 */
function iconNodeOf(icon: LucideIcon): IconNode {
	const render = (
		icon as unknown as {
			render?: (
				props: unknown,
				ref: unknown,
			) => { props?: { iconNode?: IconNode } };
		}
	).render;

	return render?.({}, null)?.props?.iconNode ?? [];
}

function iconMaskUrl(node: IconNode): string {
	const body = node
		.map(([tag, attributes]) => {
			const attrs = Object.entries(attributes)
				.filter(([name]) => name !== "key")
				.map(([name, value]) => `${name}="${value}"`)
				.join(" ");

			return `<${tag} ${attrs}/>`;
		})
		.join("");

	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" ` +
		`stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
		`${body}</svg>`;

	return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function buildIconCss(): string {
	const variables: string[] = [];
	const rules: string[] = [];

	for (const [className, icon] of Object.entries(FA_ICON_BY_CLASS)) {
		const node = iconNodeOf(icon);
		if (node.length === 0) {
			continue;
		}

		const variable = `--astra-cl-icon-${className.replace("fa-", "")}`;

		variables.push(`\t\t${variable}: ${iconMaskUrl(node)};`);
		rules.push(`
	html.cl-mobile i.${className}::before,
	body.embedded-mode i.${className}::before {
		content: none !important;
	}

	i.${className}:not(.fa-spin) {
		display: inline-block;
		width: 1em;
		height: 1em;
		flex: 0 0 auto;
		background-color: currentColor;
		border-radius: 999px;
		-webkit-mask: var(${variable}) center / contain no-repeat;
		mask: var(${variable}) center / contain no-repeat;
	}`);
	}

	return `\n\t:root {\n${variables.join("\n")}\n\t}\n${rules.join("\n")}\n`;
}

/**
 * Chrome, in Astra's terms: flat monochrome surfaces, 8% hairline borders, pills
 * for controls, muted labels, no lift-on-hover, no accent underlines.
 */
const CHARACTER_LIBRARY_CHROME_CSS = `
	html.cl-mobile body {
		background: var(--bg-primary);
		color: var(--text-primary);
		-webkit-tap-highlight-color: transparent;
	}

	/* ---- Bottom navigation: glass bar, tinted pill instead of an underline ---- */
	html.cl-mobile .mobile-bottom-nav {
		background: rgb(23 23 23 / 62%);
		border-top: 1px solid var(--astra-cl-border);
		backdrop-filter: blur(24px) saturate(1.1);
		-webkit-backdrop-filter: blur(24px) saturate(1.1);
	}

	html.cl-mobile .mobile-bottom-nav-tab,
	html.cl-mobile .mobile-bottom-nav-action {
		color: var(--astra-cl-muted);
		transition: color 120ms ease;
	}

	html.cl-mobile .mobile-bottom-nav-tab.active {
		color: var(--astra-cl-base);
	}

	html.cl-mobile .mobile-bottom-nav-tab.active::before {
		display: none;
	}

	html.cl-mobile .mobile-bottom-nav-tab:active,
	html.cl-mobile .mobile-bottom-nav-action:active {
		background: transparent;
	}

	html.cl-mobile .mobile-bottom-nav-label {
		font-size: 10px;
		font-weight: 500;
		letter-spacing: 0.01em;
	}

	/* ---- Floating action button: Astra's primary is white ink on dark ---- */
	html.cl-mobile .mobile-fab {
		background: var(--astra-cl-base);
		color: var(--astra-cl-on-accent);
		border: 0;
		border-radius: 999px;
		box-shadow: 0 8px 24px rgb(0 0 0 / 48%);
	}

	html.cl-mobile .mobile-fab:hover {
		background: var(--accent-hover);
	}

	/* ---- Cards ---- */
	html.cl-mobile .char-card {
		background: var(--card-bg);
		border: 1px solid var(--astra-cl-border);
		border-radius: var(--radius-xl);
		transition: border-color 150ms ease, background-color 150ms ease;
	}

	html.cl-mobile .char-card:hover {
		transform: none;
		box-shadow: none;
		background: var(--astra-cl-surface-t5);
		border-color: var(--astra-cl-border-t20);
	}

	html.cl-mobile .card-name {
		font-size: 12px;
		font-weight: 600;
		color: var(--astra-cl-base);
	}

	html.cl-mobile .card-tag {
		padding: 1px 6px;
		border: 1px solid var(--astra-cl-border);
		border-radius: 999px;
		background: rgb(10 10 10 / 55%);
		color: var(--astra-cl-base-t80);
	}

	/* ---- Controls ---- */
	html.cl-mobile #mobileSearchBtn,
	html.cl-mobile #mobileSettingsBtn,
	html.cl-mobile #mobileMenuBtn,
	html.cl-mobile .glass-btn {
		background: var(--astra-cl-surface-t5);
		border: 1px solid var(--astra-cl-border);
		border-radius: var(--radius-lg);
		color: var(--astra-cl-base);
		box-shadow: none;
		transition: background-color 120ms ease, border-color 120ms ease;
	}

	html.cl-mobile .glass-btn:hover,
	html.cl-mobile #mobileSearchBtn:active,
	html.cl-mobile #mobileSettingsBtn:active,
	html.cl-mobile #mobileMenuBtn:active {
		background: var(--astra-cl-surface-t10);
		border-color: var(--astra-cl-border-t20);
	}

	html.cl-mobile .glass-btn.icon-only,
	html.cl-mobile .glass-btn-round {
		border-radius: 999px;
	}

	html.cl-mobile .glass-btn.primary,
	html.cl-mobile .glass-btn.accent,
	html.cl-mobile .glass-btn.btn-primary {
		background: var(--astra-cl-base);
		border-color: transparent;
		color: var(--astra-cl-on-accent);
	}

	/* ---- Search fields ---- */
	html.cl-mobile .search-box,
	html.cl-mobile .mobile-search-overlay .search-box {
		background: var(--astra-cl-surface-t5);
		border: 1px solid var(--astra-cl-border);
		border-radius: 999px;
		box-shadow: none;
		transition: border-color 120ms ease, background-color 120ms ease;
	}

	html.cl-mobile .search-box:focus-within,
	html.cl-mobile .mobile-search-overlay .search-box:focus-within {
		background: var(--astra-cl-surface-t10);
		border-color: var(--astra-cl-border-t20);
		box-shadow: none;
	}

	html.cl-mobile .search-box input {
		background: transparent;
		color: var(--astra-cl-base);
	}

	html.cl-mobile .search-box input::placeholder {
		color: var(--astra-cl-muted);
	}

	/* ---- Sheets, modals, menus: raised surface, hairline, no glow ---- */
	html.cl-mobile .modal-overlay,
	html.cl-mobile .cl-modal-overlay {
		background: rgb(0 0 0 / 62%);
		backdrop-filter: blur(6px);
		-webkit-backdrop-filter: blur(6px);
	}

	html.cl-mobile .cl-modal,
	html.cl-mobile .modal-content,
	html.cl-mobile .confirm-modal .confirm-modal-box,
	html.cl-mobile .mobile-filters-sheet,
	html.cl-mobile .mobile-more-sheet,
	html.cl-mobile .mobile-online-search-panel {
		background: rgb(23 23 23 / 82%);
		border: 1px solid var(--astra-cl-border);
		border-radius: var(--radius-2xl);
		box-shadow: 0 24px 60px rgb(0 0 0 / 55%);
		backdrop-filter: blur(22px) saturate(1.1);
		-webkit-backdrop-filter: blur(22px) saturate(1.1);
	}

	html.cl-mobile .mobile-filters-sheet,
	html.cl-mobile .mobile-more-sheet,
	html.cl-mobile .mobile-online-search-panel {
		border-radius: var(--radius-2xl) var(--radius-2xl) 0 0;
		border-bottom: 0;
	}

	/* ---- Chips and segmented controls ---- */
	html.cl-mobile .filter-chip,
	html.cl-mobile .active-filter-chip,
	html.cl-mobile .view-toggle-btn,
	html.cl-mobile .chip {
		background: transparent;
		border: 1px solid var(--astra-cl-border);
		border-radius: 999px;
		color: var(--astra-cl-muted);
	}

	html.cl-mobile .filter-chip.active,
	html.cl-mobile .filter-chip.selected,
	html.cl-mobile .view-toggle-btn.active,
	html.cl-mobile .chip.active {
		background: var(--astra-cl-surface-t10);
		border-color: var(--astra-cl-border-t20);
		color: var(--astra-cl-base);
	}

	/* ---- Toasts ---- */
	html.cl-mobile .toast {
		background: rgb(23 23 23 / 86%);
		backdrop-filter: blur(18px);
		-webkit-backdrop-filter: blur(18px);
		border: 1px solid var(--astra-cl-border);
		border-radius: var(--radius-xl);
		box-shadow: 0 16px 40px rgb(0 0 0 / 50%);
		color: var(--astra-cl-base);
	}

	/* ---- Typography: quiet labels, tight headings ---- */
	html.cl-mobile .section-title,
	html.cl-mobile .mobile-sheet-title,
	html.cl-mobile .gallery-header h2,
	html.cl-mobile .mobile-online-search-title {
		color: var(--astra-cl-base);
		font-weight: 600;
		letter-spacing: -0.01em;
	}

	html.cl-mobile .card-count,
	html.cl-mobile .gallery-count,
	html.cl-mobile .stat-label {
		color: var(--astra-cl-muted);
		font-size: 11px;
		letter-spacing: 0.01em;
	}

	/* ---- Inputs ---- */
	html.cl-mobile input[type="text"],
	html.cl-mobile input[type="search"],
	html.cl-mobile input[type="number"],
	html.cl-mobile textarea,
	html.cl-mobile select {
		background: var(--astra-cl-surface-t5);
		border: 1px solid var(--astra-cl-border);
		border-radius: var(--radius-lg);
		color: var(--astra-cl-base);
	}

	html.cl-mobile input:focus,
	html.cl-mobile textarea:focus,
	html.cl-mobile select:focus {
		border-color: var(--astra-cl-border-t20);
		box-shadow: none;
		outline: none;
	}

	/* ---- Literals the extension hardcodes outside its token system ---- */
	html.cl-mobile .provider-link-search-btn,
	html.cl-mobile .provider-link-search-btn i,
	html.cl-mobile .import-source-btn.active,
	html.cl-mobile .import-source-btn.active i,
	html.cl-mobile .help-nav-item.active,
	html.cl-mobile .help-nav-item.active i,
	html.cl-mobile .settings-nav-item.active,
	html.cl-mobile .settings-nav-item.active i {
		color: var(--astra-cl-base) !important;
	}

	html.cl-mobile .import-source-btn.active,
	html.cl-mobile .help-nav-item.active,
	html.cl-mobile .settings-nav-item.active {
		background: var(--astra-cl-surface-t10) !important;
		border-color: var(--astra-cl-border-t20) !important;
	}

	html.cl-mobile .settings-action-btn.primary {
		background: var(--astra-cl-base) !important;
		border-color: transparent !important;
		color: var(--astra-cl-on-accent) !important;
	}

	html.cl-mobile .char-card .playlist-indicator {
		border-color: var(--astra-cl-border) !important;
	}

	html.cl-mobile .diff-badge.tags-diff {
		background: var(--astra-cl-surface-t10) !important;
		border-color: var(--astra-cl-border-t20) !important;
		color: var(--astra-cl-base) !important;
	}

	html.cl-mobile .scrolling-text code,
	html.cl-mobile .content-fullscreen-body .content-wrapper code,
	html.cl-mobile .content-fullscreen-body .greeting-content code {
		color: var(--astra-cl-base-t80) !important;
	}

	html.cl-mobile .scrolling-text a:hover,
	html.cl-mobile .content-fullscreen-body .content-wrapper a:hover {
		color: var(--astra-cl-base) !important;
	}

	html.cl-mobile .bulk-summary-source.embedded .source-header,
	html.cl-mobile .bulk-summary-source.gallery .source-header,
	html.cl-mobile .bulk-summary-source .source-stat.renamed,
	html.cl-mobile .bulk-summary-item .char-stats .renamed,
	html.cl-mobile .bulk-summary-item .media-source-group.embedded .source-icon,
	html.cl-mobile .bulk-summary-item .media-source-group.gallery .source-icon,
	html.cl-mobile .related-pill.creator,
	html.cl-mobile .orphaned-file-icon.audio {
		color: var(--astra-cl-muted) !important;
	}

	/* Status hues, mapped onto Astra's destructive/warning tokens. */
	html.cl-mobile .settings-action-btn.danger,
	html.cl-mobile .settings-action-btn.danger i {
		color: rgb(248 113 113) !important;
	}

	/* ---- Scrollbars ---- */
	html.cl-mobile ::-webkit-scrollbar {
		width: 6px;
		height: 6px;
	}

	html.cl-mobile ::-webkit-scrollbar-thumb {
		background: var(--astra-cl-border-t20);
		border-radius: 999px;
	}

	html.cl-mobile ::-webkit-scrollbar-track {
		background: transparent;
	}
`;

export const CHARACTER_LIBRARY_THEME_CSS = `${CHARACTER_LIBRARY_TOKENS_CSS}${buildIconCss()}${CHARACTER_LIBRARY_CHROME_CSS}`;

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
	let previousOpen = false;
	let closing = false;
	let retryTimer: number | null = null;
	let exitTimer: number | null = null;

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

	/** Astra's header gains a back button while the pane is open. */
	/** While the pane is open the chat header goes dark; the class drives that. */
	function syncBodyState(open: boolean) {
		documentRef.body.classList.toggle("astra-charlib-open", open);
	}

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

	/** The skin has to land after the app's own stylesheet, and after any reload. */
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
		const open = isPaneOpen(container) && !isClosing();

		syncBodyState(open);
		syncCloseButton(open);

		if (open) {
			installTheme();
		}
	}

	function isClosing(): boolean {
		return closing;
	}

	/**
	 * The extension closes by setting `display: none` outright, which leaves no room
	 * for an exit transition. Catch that, hand the pane back to the browser long
	 * enough to play the slide-out, then let it go. Mutation callbacks run before
	 * the next paint, so the hidden frame never reaches the screen.
	 */
	function playExitAnimation(container: HTMLElement) {
		if (closing) {
			return;
		}

		closing = true;
		container.classList.add(EXIT_CLASS);
		container.style.display = "block";

		const finish = () => {
			if (exitTimer !== null) {
				view.clearTimeout(exitTimer);
				exitTimer = null;
			}

			container.removeEventListener("animationend", finish);
			container.classList.remove(EXIT_CLASS);
			// Hide before the closing flag drops, or the observer reads this
			// display:none as a fresh close and re-runs the exit forever.
			container.style.display = "none";
			previousOpen = false;
			closing = false;
		};

		container.addEventListener("animationend", finish, { once: true });
		exitTimer = view.setTimeout(finish, CHAR_LIBRARY_EXIT_MS + 120);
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
			const closed = container.style.display === "none";

			if (closed && previousOpen && !closing) {
				playExitAnimation(container);
			}

			previousOpen = !closed && !closing;

			sync();
			scheduleRetry();
		});
		containerObserver.observe(container, {
			attributeFilter: ["style"],
			attributes: true,
		});

		previousOpen = isPaneOpen(container);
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

	/** The header remounts (message search, chat switches), so re-place the button. */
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

			if (observedContainer) {
				observedContainer.classList.remove(EXIT_CLASS);
			}

			observedContainer = null;
			documentRef.removeEventListener("load", onFrameLoad, true);

			if (retryTimer !== null) {
				view.clearTimeout(retryTimer);
				retryTimer = null;
			}

			if (exitTimer !== null) {
				view.clearTimeout(exitTimer);
				exitTimer = null;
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
