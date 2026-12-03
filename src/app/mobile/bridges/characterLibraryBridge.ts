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
 * Bridge contract (per `src/app/mobile/AGENTS.md`, SillyTavern Touchpoints):
 *   - source: Astra owns the launcher (`.charlib-launcher-item[data-action]`) and
 *     the host nodes `#charlib-embedded-container` / `#charlib-embedded-iframe`;
 *     everything under the iframe is the extension's own DOM — `html.cl-mobile`,
 *     `#charModal`, `#chatPreviewModal`, provider `.browse-char-modal` previews,
 *     `#mobileOnlineSearchOverlay`, and the tab strips.
 *   - target: the iframe document itself — one `<style id="astra-charlib-theme">`
 *     plus class and node injection. Nothing is reparented out of the iframe.
 *   - restore: remove the style, disconnect every observer, un-wrap
 *     `closeModal` / `maybeCloseModal`, drop injected classes, ghost nodes, and
 *     inline overrides.
 *   - trigger: attach on launcher activation, re-`sync` on iframe load, `dispose`
 *     on close; a MutationObserver carries it from there, with no polling.
 *   - fallback / no-op: every install step is conditional on the node it targets,
 *     so a missing container, iframe, or sheet skips that step and mounts nothing.
 *   - cleanup: observers disconnect in `dispose`, exit timers live in a WeakMap
 *     and are cleared on re-open, and `.astra-cl-exit-ghost` nodes are gone within
 *     420 ms.
 *
 * Motion invariants — each one cost a shipped regression:
 *   - Never write a class unconditionally from inside a `class` MutationObserver.
 *     Blink queues a record for `attributeName="class"` even when the removed
 *     classes were never there, so the callback re-enters itself and starves the
 *     main thread. That is the "tap does nothing / phone overheats" bug: track
 *     state in `openState` and only write when it disagrees.
 *   - The exit must be ungated when the entry is. Entry is a CSS keyframe, so
 *     gating the JS exit on `prefers-reduced-motion` snaps on phones that report
 *     `reduce`.
 *   - Never touch the app's `hidden` class during an exit. Un-hiding and re-hiding
 *     on a timer leaves an invisible full-screen overlay eating every tap;
 *     `astra-cl-closing` forces the sheet back on screen instead.
 *   - Animate a snapshot, not the live sheet: `closeModal()` empties the sheet
 *     synchronously. The ghost sheds `modal-glass` and every id, because the
 *     sheet's geometry rules are id-scoped, and its close control leaves
 *     `.modal-controls` so the mirrored chrome survives the id-scoped hide rule.
 *   - The online search sheet has no close button and is dismissed by scrim tap,
 *     submit, or Back, so it needs its own exit: the panel slides while the scrim
 *     carries the only fade (fading both halves the perceived duration).
 *   - No backticks inside the CSS template literal, comments included. One opens a
 *     nested template, the build fails `TS1005`, and `dist` keeps the old bundle.
 *
 * Everything here is a no-op when the extension is not installed or never opened.
 */
import * as Icons from "@/components/ui/shared/icons";
import type { LucideIcon } from "@/components/ui/shared/icons";

export const CHARACTER_LIBRARY_CONTAINER_ID = "charlib-embedded-container";
export const CHARACTER_LIBRARY_IFRAME_ID = "charlib-embedded-iframe";
export const ASTRA_CHARACTER_LIBRARY_CLOSE_ID = "astra-charlib-close";
export const ASTRA_CHARACTER_LIBRARY_THEME_ID = "astra-charlib-theme";

/** Applied to an overlay for the length of its exit animation. */
const EXITING_CLASS = "astra-cl-closing";

/** The moving underline under the active detail tab. */
const TAB_LINE_CLASS = "astra-cl-tab-line";

/** Anything that closes a sheet. */
const CLOSE_CONTROL_SELECTOR =
	"#modalClose, .modal-controls .close-btn, .close-btn, .modal-close, .mobile-sheet-close, [data-action='close']";

/** The moving underline under the selected main tab. */
const NAV_LINE_CLASS = "astra-cl-nav-line";

/** Marks the library view that just became visible, so CSS can animate it in. */
const VIEW_CLASS = "astra-cl-view-in";

const VIEW_ELEMENT_BY_KEY: Record<string, string> = {
	characters: "characterGrid",
	chats: "chatsView",
	online: "onlineView",
};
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
		--astra-cl-line: rgb(255 255 255) !important;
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
	"fa-align-left": Icons.AlignLeft,
	"fa-arrow-down": Icons.ArrowDown,
	"fa-arrow-down-a-z": Icons.ArrowDownAZ,
	"fa-arrow-down-short-wide": Icons.ArrowDownNarrowWide,
	"fa-arrow-down-wide-short": Icons.ArrowDownWideNarrow,
	"fa-arrow-left": Icons.ArrowLeft,
	"fa-arrow-right": Icons.ArrowRight,
	"fa-arrow-right-arrow-left": Icons.ArrowLeftRight,
	"fa-arrow-up": Icons.ArrowUp,
	"fa-arrow-up-right-from-square": Icons.ExternalLink,
	"fa-arrow-up-z-a": Icons.ArrowUpZA,
	"fa-arrows-rotate": Icons.RefreshCw,
	"fa-asterisk": Icons.Asterisk,
	"fa-ban": Icons.Ban,
	"fa-bell": Icons.Bell,
	"fa-book": Icons.BookOpen,
	"fa-book-bookmark": Icons.BookMarked,
	"fa-bookmark": Icons.Bookmark,
	"fa-broom": Icons.Brush,
	"fa-calendar": Icons.Calendar,
	"fa-calendar-plus": Icons.CalendarPlus,
	"fa-camera": Icons.Camera,
	"fa-cat": Icons.Cat,
	"fa-chart-bar": Icons.ChartColumn,
	"fa-check": Icons.Check,
	"fa-check-circle": Icons.CircleCheck,
	"fa-check-double": Icons.CheckCheck,
	"fa-chevron-down": Icons.ChevronDown,
	"fa-chevron-left": Icons.ChevronLeft,
	"fa-chevron-right": Icons.ChevronRight,
	"fa-circle": Icons.Circle,
	"fa-circle-check": Icons.CircleCheck,
	"fa-circle-exclamation": Icons.CircleAlert,
	"fa-circle-info": Icons.Info,
	"fa-circle-notch": Icons.LoaderCircle,
	"fa-circle-question": Icons.CircleHelp,
	"fa-circle-xmark": Icons.CircleX,
	"fa-clipboard-check": Icons.ClipboardCheck,
	"fa-clock": Icons.Clock,
	"fa-clock-rotate-left": Icons.History,
	"fa-cloud-arrow-down": Icons.CloudDownload,
	"fa-cloud-arrow-up": Icons.CloudUpload,
	"fa-code": Icons.Code,
	"fa-code-branch": Icons.GitBranch,
	"fa-comment": Icons.MessageSquare,
	"fa-comments": Icons.MessagesSquare,
	"fa-compass": Icons.Compass,
	"fa-cookie-bite": Icons.Cookie,
	"fa-copy": Icons.Copy,
	"fa-desktop": Icons.Monitor,
	"fa-download": Icons.Download,
	"fa-droplet": Icons.Droplet,
	"fa-ellipsis-vertical": Icons.EllipsisVertical,
	"fa-eraser": Icons.Eraser,
	"fa-exclamation-triangle": Icons.TriangleAlert,
	"fa-expand": Icons.Maximize,
	"fa-expand-alt": Icons.Maximize2,
	"fa-external-link-alt": Icons.ExternalLink,
	"fa-eye": Icons.Eye,
	"fa-eye-slash": Icons.EyeOff,
	"fa-feather": Icons.Feather,
	"fa-file": Icons.FileText,
	"fa-file-alt": Icons.FileText,
	"fa-file-code": Icons.FileCode,
	"fa-file-image": Icons.FileImage,
	"fa-file-import": Icons.FileInput,
	"fa-file-lines": Icons.FileText,
	"fa-file-pen": Icons.FilePen,
	"fa-filter": Icons.Filter,
	"fa-filter-circle-xmark": Icons.FilterX,
	"fa-fingerprint": Icons.Fingerprint,
	"fa-fire": Icons.Flame,
	"fa-flask": Icons.FlaskConical,
	"fa-floppy-disk": Icons.Save,
	"fa-folder": Icons.FolderOpen,
	"fa-folder-minus": Icons.FolderMinus,
	"fa-folder-open": Icons.FolderOpen,
	"fa-folder-tree": Icons.FolderTree,
	"fa-forward": Icons.Forward,
	"fa-gear": Icons.Settings,
	"fa-ghost": Icons.Ghost,
	"fa-globe": Icons.Globe,
	"fa-grip": Icons.GripVertical,
	"fa-grip-lines": Icons.GripHorizontal,
	"fa-grip-vertical": Icons.GripVertical,
	"fa-hand-pointer": Icons.Pointer,
	"fa-heart": Icons.Heart,
	"fa-highlighter": Icons.Highlighter,
	"fa-hourglass": Icons.Hourglass,
	"fa-image": Icons.Image,
	"fa-images": Icons.Images,
	"fa-info-circle": Icons.Info,
	"fa-key": Icons.Key,
	"fa-keyboard": Icons.Keyboard,
	"fa-layer-group": Icons.Layers,
	"fa-lightbulb": Icons.Lightbulb,
	"fa-link": Icons.Link,
	"fa-lock": Icons.Lock,
	"fa-lock-open": Icons.LockOpen,
	"fa-magnifying-glass": Icons.Search,
	"fa-magnifying-glass-minus": Icons.ZoomOut,
	"fa-magnifying-glass-plus": Icons.ZoomIn,
	"fa-map": Icons.Map,
	"fa-microscope": Icons.Microscope,
	"fa-minus": Icons.Minus,
	"fa-mobile-screen": Icons.Smartphone,
	"fa-mouse": Icons.Mouse,
	"fa-mug-hot": Icons.Coffee,
	"fa-music": Icons.Music,
	"fa-object-group": Icons.Group,
	"fa-paintbrush": Icons.Paintbrush,
	"fa-palette": Icons.Palette,
	"fa-pen": Icons.Pencil,
	"fa-pen-nib": Icons.PenTool,
	"fa-pen-to-square": Icons.SquarePen,
	"fa-photo-film": Icons.Film,
	"fa-play": Icons.Play,
	"fa-plug": Icons.Plug,
	"fa-plus": Icons.Plus,
	"fa-plus-circle": Icons.CirclePlus,
	"fa-puzzle-piece": Icons.Puzzle,
	"fa-question-circle": Icons.CircleHelp,
	"fa-quote-left": Icons.Quote,
	"fa-refresh": Icons.RefreshCw,
	"fa-right-from-bracket": Icons.LogOut,
	"fa-right-to-bracket": Icons.LogIn,
	"fa-robot": Icons.Bot,
	"fa-rotate": Icons.RotateCw,
	"fa-rotate-left": Icons.Undo2,
	"fa-ruler": Icons.Ruler,
	"fa-save": Icons.Save,
	"fa-scroll": Icons.Scroll,
	"fa-search": Icons.Search,
	"fa-shield-halved": Icons.Shield,
	"fa-shuffle": Icons.Shuffle,
	"fa-sign-in-alt": Icons.LogIn,
	"fa-signature": Icons.Signature,
	"fa-sliders": Icons.SlidersHorizontal,
	"fa-sort": Icons.ArrowUpDown,
	"fa-square": Icons.Square,
	"fa-square-check": Icons.SquareCheck,
	"fa-square-minus": Icons.SquareMinus,
	"fa-star": Icons.Star,
	"fa-stethoscope": Icons.Stethoscope,
	"fa-sticky-note": Icons.StickyNote,
	"fa-stop": Icons.Square,
	"fa-sync": Icons.RefreshCw,
	"fa-tag": Icons.Tag,
	"fa-tags": Icons.Tags,
	"fa-terminal": Icons.Terminal,
	"fa-thumbtack": Icons.Pin,
	"fa-times": Icons.X,
	"fa-times-circle": Icons.CircleX,
	"fa-toggle-off": Icons.ToggleLeft,
	"fa-toggle-on": Icons.ToggleRight,
	"fa-trash": Icons.Trash2,
	"fa-trash-can": Icons.Trash2,
	"fa-triangle-exclamation": Icons.TriangleAlert,
	"fa-truck-moving": Icons.Truck,
	"fa-undo": Icons.Undo2,
	"fa-unlink": Icons.Unlink,
	"fa-unlock": Icons.Unlock,
	"fa-up-right-and-down-left-from-center": Icons.Minimize,
	"fa-up-right-from-square": Icons.ExternalLink,
	"fa-upload": Icons.Upload,
	"fa-user": Icons.User,
	"fa-user-pen": Icons.UserPen,
	"fa-user-plus": Icons.UserPlus,
	"fa-users": Icons.Users,
	"fa-utensils": Icons.Utensils,
	"fa-video": Icons.Video,
	"fa-wand-magic-sparkles": Icons.WandSparkles,
	"fa-weight-hanging": Icons.Weight,
	"fa-window-maximize": Icons.Maximize,
	"fa-window-restore": Icons.Minimize,
	"fa-wrench": Icons.Wrench,
	"fa-xmark": Icons.X,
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

	/* ---- Character detail: hero portrait, floating chat, sheet entry ---- */
	html.cl-mobile #charModal .modal-glass {
		position: relative;
		background: var(--bg-primary) !important;
	}

	html.cl-mobile .modal-overlay:not(.hidden) > .modal-glass {
		animation: astra-cl-detail-in 380ms cubic-bezier(0.32, 0.72, 0, 1) both;
	}

	/* The header rides on top of the portrait instead of pushing it down. */
	html.cl-mobile #charModal .modal-header {
		position: absolute;
		inset: 0 0 auto 0;
		z-index: 4;
		border-bottom: 0 !important;
		background: linear-gradient(
			to bottom,
			rgb(0 0 0 / 58%) 0%,
			rgb(0 0 0 / 18%) 62%,
			transparent 100%
		);
	}

	html.cl-mobile #charModal .modal-header h2 {
		color: var(--astra-cl-base);
		text-shadow: 0 1px 12px rgb(0 0 0 / 70%);
	}

	/*
	 * Back control: the same glass pill the online previews already use, and the
	 * title starts far enough right that the pill never touches it.
	 */
	html.cl-mobile #charModal .modal-header {
		padding-left: 68px !important;
	}

	html.cl-mobile #charModal #modalClose {
		position: absolute;
		top: 10px;
		left: 12px;
		/* The app centres it with translateY(-50%) from top: 32px. */
		transform: none;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid rgb(255 255 255 / 10%);
		border-radius: 999px;
		background: rgb(10 10 10 / 55%);
		color: var(--astra-cl-base);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		box-shadow: 0 6px 18px rgb(0 0 0 / 35%);
		z-index: 5;
	}

	html.cl-mobile #charModal #modalClose::before {
		font-size: 18px;
		line-height: 1;
	}

	html.cl-mobile #charModal #modalClose:active {
		background: rgb(10 10 10 / 78%);
		border-color: rgb(255 255 255 / 18%);
	}

	/* Portraits, not tags and playlists, are what the sidebar is for here. */
	html.cl-mobile #charModal .modal-sidebar {
		display: block !important;
		flex: 0 0 auto;
		width: 100% !important;
		max-width: none !important;
		min-width: 0 !important;
	}

	html.cl-mobile #charModal .modal-sidebar > .sidebar-section {
		display: none !important;
	}

	html.cl-mobile #charModal .char-portrait-container {
		width: 100% !important;
		height: 52vh;
		min-height: 300px;
		max-height: 460px;
		margin: 0 !important;
		border: 0 !important;
		border-radius: 0 !important;
		box-shadow: none !important;
		background: var(--bg-secondary);
	}

	html.cl-mobile #charModal .char-portrait-container img {
		width: 100%;
		height: 100%;
		max-height: none;
		object-fit: cover;
		object-position: center top;
	}

	/* The hero already shows the portrait. */
	html.cl-mobile #charModal .mobile-header-avatar {
		display: none !important;
	}

	html.cl-mobile #charModal .modal-body {
		padding-top: 0 !important;
		padding-bottom: 108px !important;
	}

	/* Chat becomes a thumb-reachable floating button over the sheet. */
	html.cl-mobile #charModal #modalChatBtn,
	html.cl-mobile #charModal .astra-cl-exit-fab {
		position: fixed;
		right: 18px;
		bottom: calc(18px + env(safe-area-inset-bottom, 0px));
		z-index: 6;
		display: inline-flex !important;
		align-items: center;
		gap: 8px;
		padding: 14px 22px;
		border: 0;
		border-radius: 999px;
		background: var(--astra-cl-base);
		color: var(--astra-cl-on-accent);
		font-size: 14px;
		font-weight: 600;
		box-shadow: 0 14px 36px rgb(0 0 0 / 58%);
		animation: astra-cl-fab-in 420ms cubic-bezier(0.2, 0.9, 0.3, 1.15) 160ms
			both;
	}

	html.cl-mobile #charModal #modalChatBtn i,
	html.cl-mobile #charModal .astra-cl-exit-fab i {
		/* The glyph sits on a white pill; the app paints it white. */
		color: var(--astra-cl-on-accent) !important;
		background-color: currentColor;
	}

	@keyframes astra-cl-fab-in {
		from {
			opacity: 0;
			transform: translateY(44px) scale(0.62);
		}

		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}

	/* ---- Library view switch: Characters / Chats / Online ---- */
	html.cl-mobile .astra-cl-view-in {
		animation: astra-cl-view-next 320ms cubic-bezier(0.22, 0.61, 0.36, 1) both;
	}

	html.cl-mobile .astra-cl-view-in[data-astra-dir="prev"] {
		animation-name: astra-cl-view-prev;
	}

	@keyframes astra-cl-view-next {
		from {
			opacity: 0;
			transform: translateX(28px);
		}

		to {
			opacity: 1;
			transform: translateX(0);
		}
	}

	@keyframes astra-cl-view-prev {
		from {
			opacity: 0;
			transform: translateX(-28px);
		}

		to {
			opacity: 1;
			transform: translateX(0);
		}
	}

	/* The underline under the selected main tab, riding the bottom bar. */
	html.cl-mobile .mobile-bottom-nav {
		position: fixed;
	}

	html.cl-mobile .astra-cl-nav-line {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 3;
		width: 32px;
		height: 2px;
		border-radius: 0 0 2px 2px;
		background: var(--astra-cl-line);
		box-shadow: 0 0 8px rgb(255 255 255 / 40%);
		pointer-events: none;
		transition: transform 260ms cubic-bezier(0.22, 0.61, 0.36, 1),
			width 260ms cubic-bezier(0.22, 0.61, 0.36, 1);
	}

	html.cl-mobile .view-toggle {
		position: relative;
	}

	html.cl-mobile .view-toggle .astra-cl-nav-line {
		top: auto;
		bottom: 0;
		border-radius: 2px 2px 0 0;
	}

	/* ---- Detail tabs, Astra's line variant with a sliding indicator ---- */
	html.cl-mobile #charModal .tab-nav {
		position: relative;
		display: flex;
		align-items: center;
		gap: 2px;
		height: 38px;
		width: calc(100% - 24px);
		margin: 0 12px 10px;
		padding: 0 2px;
		background: transparent;
		border: 0 !important;
		border-bottom: 1px solid var(--astra-cl-border) !important;
		border-radius: 0;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
		-webkit-overflow-scrolling: touch;
	}

	html.cl-mobile #charModal .tab-nav::-webkit-scrollbar {
		display: none;
	}

	html.cl-mobile #charModal .tab-btn {
		flex: 1 0 auto;
		min-width: max-content;
		height: 100%;
		padding: 0 12px;
		border: 0 !important;
		border-radius: 0;
		background: transparent !important;
		color: rgb(245 245 245 / 55%) !important;
		font-size: 13px;
		font-weight: 500;
		line-height: 1;
		white-space: nowrap;
		transition: color 180ms ease;
	}

	html.cl-mobile #charModal .tab-btn:hover {
		background: transparent !important;
		color: var(--astra-cl-base) !important;
	}

	html.cl-mobile #charModal .tab-btn.active {
		background: transparent !important;
		color: var(--astra-cl-base) !important;
		font-weight: 600;
		box-shadow: none;
	}

	html.cl-mobile #charModal .tab-btn.hidden {
		display: none !important;
	}

	/* The underline itself; the bridge keeps its offset in sync. */
	html.cl-mobile #charModal .astra-cl-tab-line {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 0;
		height: 2px;
		border-radius: 999px;
		background: var(--astra-cl-line);
		box-shadow: 0 0 6px rgb(255 255 255 / 35%);
		pointer-events: none;
		transition: transform 280ms cubic-bezier(0.22, 0.61, 0.36, 1),
			width 280ms cubic-bezier(0.22, 0.61, 0.36, 1);
	}

	/* The bridge holds the overlay on screen for the length of this animation. */
	html.cl-mobile .modal-overlay.astra-cl-closing {
		/* The app has already set .hidden; paint the sheet one last time without
		   touching that class, so its open/close state never desyncs from ours. */
		display: flex !important;
		/* .modal-overlay.hidden sets opacity: 0 — without this the sheet animates
		   inside an invisible parent and the close reads as a snap. */
		opacity: 1;
		pointer-events: none;
		transition: none !important;
		animation: astra-cl-overlay-out 380ms ease forwards;
	}

	html.cl-mobile .modal-overlay.astra-cl-closing.astra-cl-ghosted {
		/* Let the ghost carry its own opacity curve without multiplying against a
		   fading parent overlay. */
		opacity: 1 !important;
		animation: astra-cl-scrim-out 380ms ease forwards;
	}

	html.cl-mobile .modal-overlay.astra-cl-closing * {
		pointer-events: none !important;
	}

	/* The chat list's CURRENT pill is background: var(--accent) with white text,
	   and Astra's accent is the white foreground — white on white. */
	html.cl-mobile .chat-card.active::before {
		background: var(--astra-cl-line);
		color: var(--astra-cl-on-accent);
	}

	html.cl-mobile .modal-overlay.astra-cl-closing .modal-glass {
		animation: astra-cl-sheet-out 380ms cubic-bezier(0.32, 0.72, 0, 1) forwards;
	}

	/* While a snapshot rides the exit, the app's own sheet is already empty. */
	html.cl-mobile .modal-overlay.astra-cl-ghosted > .modal-glass {
		visibility: hidden;
		animation: none;
	}

	html.cl-mobile .astra-cl-exit-ghost {
		position: fixed;
		z-index: 9;
		display: flex;
		flex-direction: column;
		margin: 0;
		overflow: hidden;
		box-sizing: border-box;
		pointer-events: none;
		animation: astra-cl-sheet-out 380ms cubic-bezier(0.32, 0.72, 0, 1) forwards;
		will-change: transform, opacity;
	}

	html.cl-mobile .astra-cl-exit-ghost * {
		animation: none !important;
	}

	html.cl-mobile .astra-cl-exit-ghost .astra-cl-exit-close {
		position: absolute;
		display: flex !important;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid rgb(255 255 255 / 10%);
		border-radius: 999px;
		background: rgb(10 10 10 / 55%);
		color: var(--astra-cl-base);
		z-index: 6;
	}

	html.cl-mobile .astra-cl-exit-ghost .astra-cl-exit-close::before {
		font-size: 18px;
		line-height: 1;
	}

	html.cl-mobile .astra-cl-exit-ghost.header-collapsed .modal-header {
		max-height: 0 !important;
		min-height: 0 !important;
		padding-top: 0 !important;
		padding-bottom: 0 !important;
		opacity: 0;
		border-bottom-color: transparent !important;
	}

	@keyframes astra-cl-overlay-out {
		to {
			opacity: 0;
		}
	}

	@keyframes astra-cl-scrim-out {
		to {
			background-color: transparent;
		}
	}

	@keyframes astra-cl-sheet-out {
		0% {
			opacity: 1;
			transform: translateY(0) scale(1);
		}

		35% {
			opacity: 0.85;
		}

		100% {
			opacity: 0;
			transform: translateY(64px) scale(0.96);
		}
	}

	/* Tab switching: the pane comes in from the side the tab sits on. */
	html.cl-mobile .tab-pane.active {
		animation: astra-cl-tab-next 300ms cubic-bezier(0.22, 0.61, 0.36, 1) both;
	}

	html.cl-mobile .tab-pane.active[data-astra-dir="prev"] {
		animation-name: astra-cl-tab-prev;
	}

	@keyframes astra-cl-tab-next {
		from {
			opacity: 0;
			transform: translateX(28px);
		}

		to {
			opacity: 1;
			transform: translateX(0);
		}
	}

	@keyframes astra-cl-tab-prev {
		from {
			opacity: 0;
			transform: translateX(-28px);
		}

		to {
			opacity: 1;
			transform: translateX(0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		html.cl-mobile .tab-pane.active,
		html.cl-mobile .astra-cl-view-in {
			animation: none;
		}
	}

	html.cl-mobile .mobile-online-search-overlay .mobile-online-search-panel {
		transition: transform 260ms cubic-bezier(0.32, 0.72, 0, 1), opacity
			200ms ease;
	}

	html.cl-mobile
		.mobile-online-search-overlay.hidden
		.mobile-online-search-panel {
		transform: translateY(24px);
		opacity: 0;
	}

	@media (prefers-reduced-motion: reduce) {
		html.cl-mobile .modal-overlay,
		html.cl-mobile .mobile-online-search-overlay,
		html.cl-mobile .modal-overlay .modal-glass,
		html.cl-mobile .mobile-online-search-overlay .mobile-online-search-panel {
			transition: none;
		}
	}

	@keyframes astra-cl-detail-in {
		from {
			opacity: 0;
			transform: translateY(64px) scale(0.96);
		}

		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		html.cl-mobile #charModal:not(.hidden) .modal-glass,
		html.cl-mobile #charModal #modalChatBtn {
			animation: none;
		}
	}

	/*
	 * The online search sheet is dismissed by scrim tap, submit or Back — there is
	 * no close button — so mirror its slide-down entry on the way out instead of
	 * letting display: none cut it dead.
	 */
	html.cl-mobile .mobile-online-search-overlay.astra-cl-closing {
		display: flex !important;
		pointer-events: none;
		animation: astra-cl-overlay-out 240ms ease forwards;
	}

	html.cl-mobile
		.mobile-online-search-overlay.astra-cl-closing
		.mobile-online-search-panel {
		/* The sheet's own hidden rule pre-fades the panel to zero; the scrim is
		   what should carry the fade, so the panel is only sliding here. */
		opacity: 1;
		transition: none !important;
		animation: astra-cl-sheet-up-out 240ms cubic-bezier(0.4, 0, 0.2, 1)
			forwards;
	}

	/* Slide only: the scrim already fades the whole thing, and fading twice
	   collapses the sheet in half the time it takes to travel. */
	@keyframes astra-cl-sheet-up-out {
		to {
			transform: translateY(-100%);
		}
	}

	/*
	 * Online previews are provider-owned modals (chub, saucepan, pygmalion …) that
	 * all share browse-char-* classes. Same treatment as local characters: the
	 * portrait is the hero, and mobile's quick-import control floats as a thumb
	 * button. Everything stays in normal flow so provider markup keeps working.
	 */
	html.cl-mobile .browse-char-modal {
		position: relative;
	}

	html.cl-mobile .browse-char-modal .modal-header {
		position: relative;
		display: block;
		height: auto;
		min-height: 0 !important;
		padding: 0 !important;
		border-bottom: 0 !important;
		background: var(--bg-secondary);
	}

	html.cl-mobile .browse-char-modal .browse-char-header-info {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 0;
		margin: 0 !important;
		overflow: visible;
		max-height: none;
	}

	html.cl-mobile .browse-char-modal .browse-char-avatar {
		flex: none;
		width: 100%;
		height: 44vh;
		object-fit: cover;
		object-position: center top;
		border: 0;
		border-radius: 0;
	}

	html.cl-mobile .browse-char-modal .browse-char-header-info > div {
		padding: 12px 16px 14px;
	}

	html.cl-mobile .browse-char-modal .browse-char-header-info h2 {
		color: var(--astra-cl-base);
		font-size: 18px;
		white-space: normal;
	}

	html.cl-mobile .browse-char-modal .browse-char-meta {
		display: flex !important;
		align-items: center;
		gap: 6px;
		color: var(--astra-cl-muted);
	}

	/* Header controls sit on the art as glass circles. */
	/* A scrim across the top of the portrait so the controls sit on a dark band
	   instead of straddling the artwork's corner. */
	html.cl-mobile .browse-char-modal .modal-header::before {
		content: "";
		position: absolute;
		inset: 0 0 auto 0;
		height: 132px;
		z-index: 3;
		pointer-events: none;
		background: linear-gradient(to bottom, rgb(0 0 0 / 62%), transparent);
	}

	html.cl-mobile .browse-char-modal .modal-controls {
		position: absolute;
		top: 26px;
		right: auto;
		left: 20px;
		z-index: 5;
		display: flex;
		gap: 8px;
		margin: 0;
	}

	html.cl-mobile .browse-char-modal .modal-controls .close-btn {
		position: static;
		width: 38px;
		height: 38px;
		border-radius: 999px;
		background: rgb(10 10 10 / 55%);
		color: var(--astra-cl-base);
		backdrop-filter: blur(6px);
		-webkit-backdrop-filter: blur(6px);
	}

	/* Import is the action that matters on a preview; put it under the thumb. */
	html.cl-mobile .browse-char-modal .mobile-quick-import-btn {
		position: fixed;
		right: 18px;
		bottom: calc(18px + env(safe-area-inset-bottom, 0px));
		z-index: 6;
		width: 60px;
		height: 60px;
		min-width: 60px;
		padding: 0;
		border: 0;
		border-radius: 999px;
		background: var(--astra-cl-base);
		color: var(--astra-cl-on-accent);
		font-size: 22px;
		box-shadow: 0 14px 36px rgb(0 0 0 / 58%);
		animation: astra-cl-fab-in 420ms cubic-bezier(0.2, 0.9, 0.3, 1.15) 160ms
			both;
	}

	html.cl-mobile .browse-char-modal .browse-char-body {
		padding-bottom: 104px;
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
	let motionObserver: MutationObserver | null = null;
	let motionDoc: Document | null = null;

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

	/**
	 * The app hides its overlays by adding a class whose `display: none` paints
	 * instantly, and it swaps tab panes by moving a class. CSS alone cannot hold a
	 * `display: none` back reliably (allow-discrete is still patchy), so the exit
	 * and the tab lift are driven from here with the Web Animations API: take the
	 * overlay back out of hiding for the length of the animation, then let it go.
	 */
	function installMotion(doc: Document) {
		const win = doc.defaultView;

		if (!win || (motionObserver && motionDoc === doc)) {
			return;
		}

		motionObserver?.disconnect();
		motionDoc = doc;

		const syncNavLine = (strip: HTMLElement, target?: HTMLElement) => {
			let line = strip.querySelector<HTMLElement>(`.${NAV_LINE_CLASS}`);

			if (!line) {
				line = doc.createElement("span");
				line.className = NAV_LINE_CLASS;
				line.setAttribute("aria-hidden", "true");
				strip.appendChild(line);
			}

			const active =
				target ??
				strip.querySelector<HTMLElement>(
					".mobile-bottom-nav-tab.active, .view-toggle-btn.active",
				);

			if (!active || active.offsetWidth < 16) {
				return;
			}

			const width = Math.max(Math.min(active.offsetWidth - 24, 40), 20);

			line.style.width = `${width}px`;
			line.style.transform = `translateX(${active.offsetLeft + (active.offsetWidth - width) / 2}px)`;
		};

		/* Clicks are the source of truth: the strip's own class churn is async and
		   the order the records arrive in cannot tell us which way we are going. */
		const onTabClick = (event: Event) => {
			const origin = event.target;

			if (!(origin instanceof win.Element)) {
				return;
			}

			const mainTab = origin.closest<HTMLElement>(
				".mobile-bottom-nav-tab, .view-toggle-btn",
			);

			if (mainTab) {
				const strip = mainTab.parentElement;
				const view = doc.getElementById(
					VIEW_ELEMENT_BY_KEY[mainTab.dataset.view ?? ""] ?? "",
				);

				if (strip) {
					const tabs = Array.from(
						strip.querySelectorAll<HTMLElement>(
							".mobile-bottom-nav-tab, .view-toggle-btn",
						),
					).filter(
						(candidate) => !candidate.classList.contains("hidden"),
					);
					const nextIndex = tabs.indexOf(mainTab);
					const currentIndex = tabs.findIndex((candidate) =>
						candidate.classList.contains("active"),
					);

					if (view && nextIndex >= 0 && currentIndex >= 0) {
						view.dataset.astraDir =
							nextIndex < currentIndex ? "prev" : "next";
						view.classList.remove(VIEW_CLASS);
						void view.offsetWidth;
						view.classList.add(VIEW_CLASS);
					}

					syncNavLine(strip, mainTab);
					win.setTimeout(() => syncNavLine(strip), 80);
				}

				return;
			}

			const button = origin.closest<HTMLElement>(".tab-btn");
			const nav = button?.closest<HTMLElement>(".tab-nav");

			if (!button || !nav) {
				return;
			}

			const buttons = Array.from(
				nav.querySelectorAll<HTMLElement>(".tab-btn"),
			).filter((candidate) => !candidate.classList.contains("hidden"));
			const nextIndex = buttons.indexOf(button);
			const currentIndex = buttons.findIndex((candidate) =>
				candidate.classList.contains("active"),
			);

			if (nextIndex < 0 || currentIndex < 0) {
				return;
			}

			const pane = doc.getElementById(`pane-${button.dataset.tab ?? ""}`);

			if (pane) {
				pane.dataset.astraDir =
					nextIndex < currentIndex ? "prev" : "next";
			}

			// Position on the tab that was just tapped, right now — this does not
			// wait for the app to flip `active`, so it cannot miss a switch.
			syncTabLine(nav, button);
			win.setTimeout(() => syncTabLine(nav), 80);
		};

		doc.addEventListener("click", onTabClick, true);

		const openState = new WeakMap<HTMLElement, boolean>();
		const exitTimers = new WeakMap<HTMLElement, number>();

		doc.querySelectorAll<HTMLElement>(
			".modal-overlay, .mobile-online-search-overlay",
		).forEach((overlay) => {
			openState.set(overlay, !overlay.classList.contains("hidden"));
		});

		const clearExitState = (overlay: HTMLElement) => {
			const timer = exitTimers.get(overlay);
			if (timer !== undefined) {
				win.clearTimeout(timer);
				exitTimers.delete(overlay);
			}

			overlay
				.querySelectorAll(".astra-cl-exit-ghost")
				.forEach((node) => node.remove());

			// Guard every classList write: Blink queues a MutationRecord for
			// attributeName="class" even when classList.remove() is a no-op, which
			// turns an unconditional remove inside motionObserver into an infinite
			// synchronous microtask loop on open.
			const stale: string[] = [];
			if (overlay.classList.contains(EXITING_CLASS)) {
				stale.push(EXITING_CLASS);
			}
			if (overlay.classList.contains("astra-cl-ghosted")) {
				stale.push("astra-cl-ghosted");
			}
			if (stale.length > 0) {
				overlay.classList.remove(...stale);
			}

			if (overlay.style.pointerEvents) {
				overlay.style.pointerEvents = "";
			}
			delete overlay.dataset.astraClosing;
			delete overlay.dataset.astraGhost;
		};

		/* Do not wait for the observer: by the time the app has added `hidden` the
		   sheet may already have painted closed. Starting on the close control
		   itself means the closing class is in place before that mutation. */
		const onCloseClick = (event: Event) => {
			const origin = event.target;

			if (!(origin instanceof win.Element)) {
				return;
			}

			const control = origin.closest(CLOSE_CONTROL_SELECTOR);

			if (!control) {
				return;
			}

			const overlay = control.closest(
				".modal-overlay, .mobile-online-search-overlay",
			);

			if (
				overlay instanceof win.HTMLElement &&
				!overlay.classList.contains("editing-unlocked")
			) {
				playSnapshotExit(overlay);
			}
		};

		const onEscape = (event: Event) => {
			if (
				!(event instanceof win.KeyboardEvent) ||
				event.key !== "Escape"
			) {
				return;
			}

			doc.querySelectorAll<HTMLElement>(
				".modal-overlay:not(.hidden), .mobile-online-search-overlay:not(.hidden)",
			).forEach((overlay) => {
				if (!overlay.classList.contains("editing-unlocked")) {
					playSnapshotExit(overlay);
				}
			});
		};

		doc.addEventListener("click", onCloseClick, true);
		doc.addEventListener("keydown", onEscape, true);

		const syncTabLine = (
			nav: HTMLElement,
			target?: HTMLElement,
			retries = 0,
		) => {
			let line = nav.querySelector<HTMLElement>(`.${TAB_LINE_CLASS}`);

			if (!line) {
				line = doc.createElement("span");
				line.className = TAB_LINE_CLASS;
				line.setAttribute("aria-hidden", "true");
				nav.appendChild(line);
			}

			const active =
				target ?? nav.querySelector<HTMLElement>(".tab-btn.active");

			if (!active) {
				return;
			}

			// A hidden sheet measures zero. Retry a couple of frames at most — an
			// unbounded retry here is an infinite rAF loop that thrashes layout on
			// every tap once the sheet is closed.
			if (active.offsetWidth < 24) {
				if (retries < 2 && active.getClientRects().length > 0) {
					win.requestAnimationFrame(() =>
						syncTabLine(nav, target, retries + 1),
					);
				}

				return;
			}

			// Inset the underline so it reads as a line under the label, not the
			// full width of the hit target.
			const inset = 12;

			line.style.width = `${Math.max(active.offsetWidth - inset * 2, 12)}px`;
			line.style.transform = `translateX(${active.offsetLeft + inset}px)`;
		};

		const syncAllTabLines = () => {
			doc.querySelectorAll<HTMLElement>(".tab-nav").forEach((nav) =>
				syncTabLine(nav),
			);
		};

		/**
		 * `closeModal()` wipes the sheet synchronously, so animating the live node
		 * only ever shows an empty box. Clone it first and animate the clone.
		 */
		const playSnapshotExit = (overlay: HTMLElement) => {
			if (overlay.dataset.astraClosing === "closing") {
				return;
			}

			clearExitState(overlay);
			openState.set(overlay, false);

			const glass = overlay.querySelector<HTMLElement>(".modal-glass");
			let ghost: HTMLElement | null = null;

			if (glass) {
				const rect = glass.getBoundingClientRect();
				const style = win.getComputedStyle(glass);
				const liveBody =
					glass.querySelector<HTMLElement>(".modal-body");
				const bodyScrollTop = liveBody?.scrollTop ?? 0;
				const liveClose =
					glass.querySelector<HTMLElement>(
						"#modalClose, .modal-controls .close-btn",
					) ?? glass.querySelector<HTMLElement>(".close-btn");
				const liveCloseRect = liveClose?.getBoundingClientRect();

				ghost = glass.cloneNode(true) as HTMLElement;

				// Keep the one control every sheet shows — its close — and drop the
				// rest of the action chrome. It has to leave `.modal-controls`:
				// the sheet hides that container's other children with id-scoped
				// rules, and the clone has no ids left to be recognised by.
				const closeControl =
					ghost.querySelector<HTMLElement>(
						"#modalClose, .modal-controls .close-btn",
					) ?? ghost.querySelector<HTMLElement>(".close-btn");
				const chatControl =
					ghost.querySelector<HTMLElement>("#modalChatBtn");

				closeControl?.remove();
				chatControl?.remove();
				ghost
					.querySelectorAll(".modal-controls")
					.forEach((node) => node.remove());
				ghost
					.querySelectorAll("[id]")
					.forEach((node) => node.removeAttribute("id"));

				if (closeControl) {
					// Keep `close-btn` for the glyph, tag it for the pill geometry.
					closeControl.className = "close-btn astra-cl-exit-close";

					// Park it where the live sheet had it, so the snapshot opens on
					// the same frame the sheet was on.
					if (liveCloseRect) {
						closeControl.style.top = `${liveCloseRect.top - rect.top}px`;
						closeControl.style.left = `${liveCloseRect.left - rect.left}px`;
					}

					ghost.appendChild(closeControl);
				}

				if (chatControl) {
					chatControl.className = "astra-cl-exit-fab";
					ghost.appendChild(chatControl);
				}
				// The ghost must not carry `modal-glass`: the sheet rules (position,
				// visibility) are id-scoped and would out-rank anything we set here.
				ghost.classList.remove("modal-glass");
				ghost.classList.add("astra-cl-exit-ghost");
				ghost.style.position = "fixed";
				ghost.style.background = style.backgroundColor;
				ghost.style.top = `${rect.top}px`;
				ghost.style.left = `${rect.left}px`;
				ghost.style.width = `${rect.width}px`;
				ghost.style.height = `${rect.height}px`;
				ghost.style.borderRadius = style.borderTopLeftRadius;
				overlay.appendChild(ghost);
				if (bodyScrollTop > 0) {
					const ghostBody =
						ghost.querySelector<HTMLElement>(".modal-body");
					if (ghostBody) {
						ghostBody.scrollTop = bodyScrollTop;
					}
				}
				overlay.classList.add("astra-cl-ghosted");
			}

			overlay.classList.add(EXITING_CLASS);
			overlay.style.pointerEvents = "none";
			overlay.dataset.astraClosing = "closing";
			overlay.dataset.astraGhost = ghost ? "1" : "";

			const timer = win.setTimeout(() => {
				exitTimers.delete(overlay);
				clearExitState(overlay);
			}, 420);
			exitTimers.set(overlay, timer);
		};

		motionObserver = new win.MutationObserver((records) => {
			for (const record of records) {
				const target = record.target;

				if (!(target instanceof win.HTMLElement)) {
					continue;
				}

				if (
					target.matches(".view-toggle-btn, .mobile-bottom-nav-tab")
				) {
					if (!target.classList.contains("active")) {
						continue;
					}

					const view = doc.getElementById(
						VIEW_ELEMENT_BY_KEY[
							target.getAttribute("data-view") ?? ""
						] ?? "",
					);

					if (view) {
						view.classList.remove(VIEW_CLASS);
						void view.offsetWidth;
						view.classList.add(VIEW_CLASS);
					}

					const strip = target.parentElement;

					if (strip) {
						syncNavLine(strip);
					}

					continue;
				}

				if (
					!target.matches(
						".modal-overlay, .mobile-online-search-overlay",
					)
				) {
					continue;
				}

				const nowOpen = !target.classList.contains("hidden");
				const prevOpen = openState.get(target);

				if (prevOpen === nowOpen) {
					continue;
				}

				openState.set(target, nowOpen);

				if (nowOpen) {
					// The app is opening it: drop any exit still in flight so the new
					// card is not stuck mid slide-out.
					clearExitState(target);

					// A freshly opened sheet re-renders the tab strip, which drops the
					// injected underline, so put it back once layout settles.
					win.requestAnimationFrame(() =>
						win.requestAnimationFrame(syncAllTabLines),
					);
					continue;
				}

				if (!target.dataset.astraClosing) {
					playSnapshotExit(target);
				}
			}
		});

		(["closeModal", "maybeCloseModal"] as const).forEach((name) => {
			const bag = win as unknown as Record<string, unknown>;
			const original = bag[name];

			if (
				typeof original !== "function" ||
				(original as { __astraWrapped?: boolean }).__astraWrapped
			) {
				return;
			}

			const wrapped = function (this: unknown, ...args: unknown[]) {
				const overlay = doc.getElementById("charModal");

				if (
					overlay &&
					!overlay.classList.contains("hidden") &&
					(name === "closeModal" ||
						!overlay.classList.contains("editing-unlocked"))
				) {
					playSnapshotExit(overlay);
				}

				return (original as (...rest: unknown[]) => unknown).apply(
					this,
					args,
				);
			};

			(wrapped as { __astraWrapped?: boolean }).__astraWrapped = true;
			bag[name] = wrapped;
		});

		syncAllTabLines();
		win.addEventListener("resize", syncAllTabLines);

		if (typeof win.ResizeObserver === "function") {
			const tabResize = new win.ResizeObserver(syncAllTabLines);
			doc.querySelectorAll(".tab-nav").forEach((nav) =>
				tabResize.observe(nav),
			);
		}
		win.setTimeout(syncAllTabLines, 120);
		win.setTimeout(syncAllTabLines, 600);

		motionObserver.observe(doc.body, {
			attributes: true,
			attributeFilter: ["class"],
			subtree: true,
		});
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

		installMotion(doc);

		// A sheet left mid-exit from a previous session would keep its closing class
		// and never paint when reopened.
		doc.querySelectorAll<HTMLElement>(".astra-cl-closing").forEach(
			(overlay) => {
				overlay.classList.remove(EXITING_CLASS);
				overlay.style.pointerEvents = "";
				delete overlay.dataset.astraClosing;
			},
		);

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
			motionObserver?.disconnect();
			motionObserver = null;
			motionDoc = null;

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
