import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { RevisionBar } from "@/packages/features/chat-session/message-actions/RevisionBar";

describe("RevisionBar", () => {
	test("renders undo and calls it, without regenerate or continue", () => {
		const onUndo = vi.fn();

		render(<RevisionBar canUndo isBusy={false} onUndo={onUndo} />);

		fireEvent.click(
			screen.getByRole("button", { name: "Revert one step" }),
		);

		expect(
			screen
				.getByRole("button", { name: "Revert one step" })
				.querySelector(".lucide-undo-dot"),
		).toBeInTheDocument();
		expect(onUndo).toHaveBeenCalledTimes(1);

		// Composer owns these; the message footer must not repeat them.
		expect(screen.queryByRole("button", { name: "Regenerate" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
	});

	test("hides itself when no revision actions are available", () => {
		const { container } = render(
			<RevisionBar canUndo={false} isBusy={false} onUndo={vi.fn()} />,
		);

		expect(container.querySelector(".astra-revisionBar")).toBeNull();
	});

	test("renders a history button when revision history is available without other revision actions", () => {
		const onHistoryOpen = vi.fn();

		render(
			<RevisionBar
				canUndo={false}
				historyAction={{
					onClick: onHistoryOpen,
				}}
				isBusy={false}
				onUndo={vi.fn()}
			/>,
		);

		const historyButton = screen.getByRole("button", {
			name: "Revision history",
		});
		fireEvent.click(historyButton);

		expect(historyButton.closest(".astra-revisionBar")).toBeInTheDocument();
		expect(
			historyButton.querySelector(".lucide-history"),
		).toBeInTheDocument();
		expect(onHistoryOpen).toHaveBeenCalledTimes(1);
	});

	test("disables visible actions while revision operations are busy", () => {
		const onUndo = vi.fn();

		render(<RevisionBar canUndo isBusy onUndo={onUndo} />);

		fireEvent.click(
			screen.getByRole("button", { name: "Revert one step" }),
		);

		expect(
			screen.getByRole("button", { name: "Revert one step" }),
		).toBeDisabled();
		expect(onUndo).not.toHaveBeenCalled();
	});
});
