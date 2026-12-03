import * as React from "react";

import { cn } from "@/lib/utils";
import { UiIcon } from "@/components/ui/shared/icon";
import { X } from "@/components/ui/shared/icons";

const MAX_GROUP_COLLAGE_IMAGES = 4;

export interface AstraChatAvatarProps {
	"aria-hidden"?: boolean;
	alt?: string;
	avatarUrl?: string;
	className?: string;
	collageClassName?: string;
	collageImageClassName?: string;
	fallbackClassName?: string;
	fallbackText?: string;
	/** Second try when the preferred source is missing (a 404, not a slow load). */
	fallbackUrl?: string;
	groupAvatarUrls?: string[];
	imageClassName?: string;
	loading?: "eager" | "lazy";
}

export function AstraChatAvatar({
	"aria-hidden": ariaHidden,
	alt = "",
	avatarUrl = "",
	className,
	collageClassName,
	collageImageClassName,
	fallbackClassName,
	fallbackText = "?",
	fallbackUrl,
	groupAvatarUrls = [],
	imageClassName,
	loading = "lazy",
}: AstraChatAvatarProps) {
	const collageUrls = groupAvatarUrls
		.filter(Boolean)
		.slice(0, MAX_GROUP_COLLAGE_IMAGES);

	if (collageUrls.length > 0) {
		return (
			<span
				aria-hidden={ariaHidden}
				className={cn(
					"astra-chat-avatar astra-chat-avatar--collage",
					className,
					collageClassName,
				)}
				data-count={collageUrls.length}
			>
				{collageUrls.map((groupAvatarUrl, index) => (
					<img
						alt=""
						className={cn(
							"astra-chat-avatar__collage-image",
							collageImageClassName,
						)}
						draggable={false}
						key={`${groupAvatarUrl}:${index}`}
						loading={loading}
						src={groupAvatarUrl}
					/>
				))}
			</span>
		);
	}

	return (
		<span
			aria-hidden={ariaHidden}
			className={cn(
				"astra-chat-avatar",
				avatarUrl
					? "astra-chat-avatar--image"
					: "astra-chat-avatar--fallback",
				className,
			)}
		>
			{avatarUrl ? (
				<img
					alt={alt}
					className={cn("astra-chat-avatar__image", imageClassName)}
					draggable={false}
					loading={loading}
					onError={
						fallbackUrl
							? (event) => {
									const image = event.currentTarget;

									if (
										image.dataset.fallbackApplied === "true"
									) {
										return;
									}

									image.dataset.fallbackApplied = "true";
									image.src = fallbackUrl;
								}
							: undefined
					}
					src={avatarUrl}
				/>
			) : (
				<span
					aria-hidden={true}
					className={cn(
						"astra-chat-avatar__fallback",
						fallbackClassName,
					)}
				>
					{fallbackText}
				</span>
			)}
		</span>
	);
}

/**
 * The circle that stands in when there is no chat to show at all. A plain X on
 * the raised surface: the same mark in the top bar, the sidebar scope and the
 * main menu, sized by whichever frame wraps it.
 */
export function AstraEmptyChatAvatar({ className }: { className?: string }) {
	return (
		<span
			aria-hidden={true}
			className={cn(
				"astra-chat-avatar",
				"astra-chat-avatar--empty",
				className,
			)}
		>
			<UiIcon
				aria-hidden={true}
				className="astra-chat-avatar__empty-icon"
				icon={X}
				size="sm"
			/>
		</span>
	);
}
