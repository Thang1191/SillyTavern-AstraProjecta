import { getStContext } from "@/packages/core/st/context";
import { isRecord } from "@/packages/core/st/shared";

export type LukerWorkbenchTool =
	| "characterEditor"
	| "completionPreset"
	| "memory"
	| "orchestration";

export type LukerWorkbenchOpenResult =
	| {
			kind: "opened";
	  }
	| {
			kind: "missing";
	  };

type WorkbenchLike = {
	open(options: Record<string, unknown>): unknown;
};

type ContextWithWorkbench = {
	characterId?: unknown;
	characters?: unknown;
	workbench?: unknown;
};

function resolveContext(): ContextWithWorkbench | null {
	try {
		const context = getStContext();
		return isRecord(context) ? (context as ContextWithWorkbench) : null;
	} catch {
		return null;
	}
}

function resolveWorkbench(context: ContextWithWorkbench): WorkbenchLike | null {
	const workbench = context.workbench;
	if (!isRecord(workbench)) {
		return null;
	}

	const open = (workbench as { open?: unknown }).open;
	if (typeof open !== "function") {
		return null;
	}

	return workbench as unknown as WorkbenchLike;
}

/** The Card Editor workspace is scoped to one character, so it needs their avatar. */
function resolveCharacterAvatar(context: ContextWithWorkbench): string {
	const { characterId, characters } = context;
	if (!Array.isArray(characters)) {
		return "";
	}

	// SillyTavern publishes the active index as a string ("62"), not a number.
	const index =
		typeof characterId === "number"
			? characterId
			: typeof characterId === "string" && characterId.trim() !== ""
				? Number(characterId)
				: Number.NaN;
	if (!Number.isInteger(index) || index < 0) {
		return "";
	}

	const character = characters[index];
	if (!isRecord(character)) {
		return "";
	}

	const avatar = (character as { avatar?: unknown }).avatar;
	return typeof avatar === "string" ? avatar.trim() : "";
}

function buildToolOptions(
	context: ContextWithWorkbench,
	tool: LukerWorkbenchTool,
): Record<string, unknown> | null {
	switch (tool) {
		case "memory":
			return { ws: "memory" };
		case "orchestration":
			return { page: "ai", ws: "orch" };
		case "completionPreset":
			return { page: "ai", ws: "preset", scope: "preset" };
		case "characterEditor": {
			const avatar = resolveCharacterAvatar(context);
			if (!avatar) {
				return null;
			}

			return {
				page: "ai",
				scope: "character",
				scopeOwner: { avatar, scope: "character" },
				ws: "card",
			};
		}
		default:
			return null;
	}
}

/**
 * Luker ships several of its tools as Workbench workspaces rather than SillyTavern
 * panels, so their only supported entry point is the `workbench.open` the host
 * publishes on the context. These mirror the options each Luker extension itself
 * passes, so opening from here lands on the same screen as its native button.
 */
export function openLukerWorkbenchTool(
	tool: LukerWorkbenchTool,
): LukerWorkbenchOpenResult {
	const context = resolveContext();
	if (!context) {
		return { kind: "missing" };
	}

	const workbench = resolveWorkbench(context);
	if (!workbench) {
		return { kind: "missing" };
	}

	const options = buildToolOptions(context, tool);
	if (!options) {
		return { kind: "missing" };
	}

	try {
		const pending = workbench.open(options) as
			| { catch?: (handler: () => void) => void }
			| undefined;
		// The opener resolves once the Workbench mounts; a rejection only means the
		// host never installed a handler, which must not surface as an unhandled one.
		if (pending && typeof pending.catch === "function") {
			pending.catch(() => {});
		}

		return { kind: "opened" };
	} catch {
		return { kind: "missing" };
	}
}
