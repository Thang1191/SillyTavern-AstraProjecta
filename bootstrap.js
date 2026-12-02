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

fetch(manifestUrl, { cache: "no-cache" })
	.then((response) => response.json())
	.then((manifest) => {
		const version = encodeURIComponent(String(manifest?.version ?? "0"));

		const link = document.createElement("link");
		link.rel = "stylesheet";
		link.href = `${styleUrl.href}?v=${version}`;
		document.head.appendChild(link);

		return import(`./dist/index.js?v=${version}`);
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
