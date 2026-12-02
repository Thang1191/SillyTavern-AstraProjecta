/**
 * Boots the AstraProjecta bundle with a cache-busting query.
 *
 * SillyTavern loads an extension's `manifest.js` by bare URL (no `?v=`), so a
 * browser is free to serve a stale `dist/index.js` until its own cache expires —
 * which left phones running a build from hours earlier after a redeploy. Reading
 * the version out of the manifest and appending it to the bundle URL makes a
 * version bump the single lever that refreshes every client.
 */
const manifestUrl = new URL("./manifest.json", import.meta.url);

const styleUrl = new URL("./dist/style.css", import.meta.url);

/**
 * `?astra-diag` paints the measured geometry of the header shell and any
 * third-party header bar. Remote layout reports ("the bar sits on top of the
 * header") are otherwise guesswork — this turns them into numbers.
 */
function reportGeometryOnRequest(version) {
	if (!new URLSearchParams(window.location.search).has("astra-diag")) {
		return;
	}

	window.setTimeout(() => {
		const selectors = [
			"#astra-chat-top-bar-host",
			"#astra-chat-top-info-bar-host",
			"#extensionTopBar",
			"#sheld",
			"#chat",
		];

		const rows = selectors.map((selector) => {
			const element = document.querySelector(selector);
			if (!element) {
				return `${selector}: missing`;
			}

			const rect = element.getBoundingClientRect();
			const style = window.getComputedStyle(element);
			const parent = element.parentElement;

			return `${selector}: top=${Math.round(rect.top)} h=${Math.round(rect.height)} pos=${style.position} z=${style.zIndex} parent=${parent?.id || parent?.nodeName}`;
		});

		rows.push(
			`vw=${window.innerWidth} vh=${window.innerHeight} scrollY=${Math.round(window.scrollY)} v=${version}`,
		);

		const panel = document.createElement("pre");
		panel.id = "astra-projecta-diag";
		panel.textContent = rows.join("\n");
		Object.assign(panel.style, {
			position: "fixed",
			insetInline: "6px",
			bottom: "6px",
			zIndex: "99999",
			margin: "0",
			padding: "8px",
			borderRadius: "10px",
			background: "rgba(0, 0, 0, 0.82)",
			color: "#9ef",
			font: "10px/1.35 monospace",
			whiteSpace: "pre-wrap",
		});
		document.body.appendChild(panel);
	}, 4000);
}

fetch(manifestUrl, { cache: "no-cache" })
	.then((response) => response.json())
	.then((manifest) => {
		const version = encodeURIComponent(String(manifest?.version ?? "0"));

		const link = document.createElement("link");
		link.rel = "stylesheet";
		link.href = `${styleUrl.href}?v=${version}`;
		document.head.appendChild(link);

		import(`./dist/index.js?v=${version}`).then(() => {
			reportGeometryOnRequest(version);
		});
	})
	.catch((error) => {
		console.error("[AstraProjecta] failed to load the bundle", error);

		/*
		 * A failed boot leaves SillyTavern's native chrome in place, which looks
		 * like "Astra is broken" from a screenshot with no detail. Surface the
		 * reason so it can be reported instead of guessed at.
		 */
		const panel = document.createElement("div");
		panel.id = "astra-projecta-boot-error";
		panel.textContent = `AstraProjecta failed to load: ${error?.message ?? error}`;
		Object.assign(panel.style, {
			position: "fixed",
			insetInline: "8px",
			bottom: "8px",
			zIndex: "99999",
			padding: "8px 10px",
			borderRadius: "10px",
			background: "rgba(120, 10, 20, 0.92)",
			color: "#fff",
			font: "12px/1.4 monospace",
			whiteSpace: "pre-wrap",
		});
		document.body.appendChild(panel);
	});
