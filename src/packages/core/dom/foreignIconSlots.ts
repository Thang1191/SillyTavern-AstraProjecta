/**
 * Third-party buttons carry their own icon fonts (Font Awesome in this install).
 * Astra's chrome is Lucide, so those buttons look foreign next to it. This helper
 * renders an Astra icon *inside* the foreign element and the owning stylesheet
 * suppresses the original `::before` glyph.
 *
 * Contract:
 *   - everything is skipped when the element is missing or not in the document
 *   - one React root per element, unmounted when the element leaves the document
 *   - `dispose()` puts the elements back exactly as they arrived
 */
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";

import { UiIcon } from "@/components/ui/shared/icon";
import type { LucideIcon } from "@/components/ui/shared/icons";

const ICON_SLOT_ATTRIBUTE = "data-astra-icon-slot";

export interface ForeignIconSlots {
	dispose(): void;
	sync(): void;
}

export function createForeignIconSlots({
	documentRef = document,
	iconByElementId,
	rootsIn,
}: {
	documentRef?: Document;
	iconByElementId: Readonly<Record<string, LucideIcon>>;
	/** Optional container gate: only touch elements inside this node. */
	rootsIn?: () => HTMLElement | null;
}): ForeignIconSlots {
	const roots = new Map<HTMLElement, Root>();

	function findElements(id: string): HTMLElement[] {
		const nodes = Array.from(
			documentRef.querySelectorAll(`[id="${id}"]`),
		).filter((node): node is HTMLElement => node instanceof HTMLElement);

		const host = rootsIn?.() ?? null;
		return host ? nodes.filter((node) => host.contains(node)) : nodes;
	}

	function releaseDetached() {
		for (const [element, root] of Array.from(roots)) {
			if (element.isConnected) {
				continue;
			}

			/*
			 * The marker has to go with the unmount: a node that leaves the document
			 * (React unmounting the header) and comes back has to be re-injected, and
			 * a leftover marker would make `sync()` skip it — leaving the button
			 * present but iconless.
			 */
			root.unmount();
			delete element.dataset.astraIcon;
			element.querySelector(`[${ICON_SLOT_ATTRIBUTE}="true"]`)?.remove();
			roots.delete(element);
		}
	}

	function sync() {
		for (const [elementId, icon] of Object.entries(iconByElementId)) {
			for (const element of findElements(elementId)) {
				if (
					element.dataset.astraIcon === "true" ||
					roots.has(element)
				) {
					continue;
				}

				const slot = documentRef.createElement("span");
				slot.setAttribute(ICON_SLOT_ATTRIBUTE, "true");
				element.appendChild(slot);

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

				element.dataset.astraIcon = "true";
				roots.set(element, root);
			}
		}

		releaseDetached();
	}

	function dispose() {
		for (const [element, root] of roots) {
			root.unmount();
			delete element.dataset.astraIcon;
			element.querySelector(`[${ICON_SLOT_ATTRIBUTE}="true"]`)?.remove();
		}

		roots.clear();
	}

	return { dispose, sync };
}
