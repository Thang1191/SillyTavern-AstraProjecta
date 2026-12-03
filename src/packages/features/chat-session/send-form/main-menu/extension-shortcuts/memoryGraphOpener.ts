import { getStContext } from "@/packages/core/st/context";
import { isRecord } from "@/packages/core/st/shared";

export type MemoryGraphOpenResult =
	| {
			kind: "opened";
	  }
	| {
			kind: "missing";
	  };

type WorkbenchLike = {
	open(options: Record<string, unknown>): unknown;
};

/**
 * Memory Graph is a Luker Workbench workspace rather than a SillyTavern panel,
 * so the only supported entry point is the Workbench opener it publishes on the
 * context. Anything older than Luker has no `workbench`, which reads as missing.
 */
function resolveWorkbench(): WorkbenchLike | null {
	try {
		const context = getStContext();
		if (!isRecord(context)) {
			return null;
		}

		const workbench = (context as { workbench?: unknown }).workbench;
		if (!isRecord(workbench)) {
			return null;
		}

		const open = (workbench as { open?: unknown }).open;
		if (typeof open !== "function") {
			return null;
		}

		return workbench as unknown as WorkbenchLike;
	} catch {
		return null;
	}
}

export function openMemoryGraph(): MemoryGraphOpenResult {
	const workbench = resolveWorkbench();
	if (!workbench) {
		return { kind: "missing" };
	}

	try {
		const pending = workbench.open({ ws: "memory" }) as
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
