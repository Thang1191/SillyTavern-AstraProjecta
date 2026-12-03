import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/components/ui/shadcn/tooltip";
import { UiIcon } from "@/components/ui/shared/icon";
import {
	History,
	type LucideIcon,
	UndoDot,
} from "@/components/ui/shared/icons";
import { translateAstra } from "@/packages/core/i18n";

export interface RevisionBarHistoryAction {
	disabled?: boolean;
	onClick: () => void;
}

export interface RevisionBarProps {
	canUndo: boolean;
	historyAction?: RevisionBarHistoryAction;
	isBusy: boolean;
	onUndo: () => void;
}

function RevisionBarButton({
	disabled,
	icon,
	label,
	onClick,
}: {
	disabled: boolean;
	icon: LucideIcon;
	label: string;
	onClick: () => void;
}) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					aria-label={label}
					className="astra-revisionBar__button"
					disabled={disabled}
					onClick={() => {
						if (!disabled) {
							onClick();
						}
					}}
					type="button"
				>
					<UiIcon aria-hidden="true" icon={icon} size="sm" />
				</button>
			</TooltipTrigger>
			<TooltipContent side="top" sideOffset={6}>
				{label}
			</TooltipContent>
		</Tooltip>
	);
}

/**
 * Undo and revision history only. Regenerate and continue live on the composer,
 * so repeating them under each message just doubles the controls.
 */
export function RevisionBar({
	canUndo,
	historyAction,
	isBusy,
	onUndo,
}: RevisionBarProps) {
	if (!canUndo && !historyAction) {
		return null;
	}

	return (
		<TooltipProvider delayDuration={0}>
			<div className="astra-revisionBar">
				{historyAction ? (
					<RevisionBarButton
						disabled={historyAction.disabled === true}
						icon={History}
						label={translateAstra(
							"messageActions.revisionHistory.open",
						)}
						onClick={historyAction.onClick}
					/>
				) : null}
				{canUndo ? (
					<RevisionBarButton
						disabled={isBusy}
						icon={UndoDot}
						label={translateAstra("messageActions.revision.undo")}
						onClick={onUndo}
					/>
				) : null}
			</div>
		</TooltipProvider>
	);
}
