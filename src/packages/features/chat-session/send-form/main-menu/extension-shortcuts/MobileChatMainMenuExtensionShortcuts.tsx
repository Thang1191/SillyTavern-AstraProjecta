import * as React from "react";

import { translateAstra } from "@/packages/core/i18n";
import {
	ASTRA_CHAT_MAIN_MENU_CHARACTER_EDITOR_SHORTCUT_ID,
	ASTRA_CHAT_MAIN_MENU_CHARACTER_LIBRARY_SHORTCUT_ID,
	ASTRA_CHAT_MAIN_MENU_COMPLETION_PRESET_SHORTCUT_ID,
	ASTRA_CHAT_MAIN_MENU_EXTENSION_SHORTCUTS_SECTION_ID,
	ASTRA_CHAT_MAIN_MENU_MEMORY_GRAPH_SHORTCUT_ID,
	ASTRA_CHAT_MAIN_MENU_ORCHESTRATOR_SHORTCUT_ID,
} from "@/packages/features/chat-session/send-form/contracts/dom";
import type { LukerWorkbenchTool } from "@/packages/features/chat-session/send-form/main-menu/extension-shortcuts/lukerWorkbenchOpener";
import { splitMobileChatMainMenuTileLabel } from "@/packages/features/chat-session/send-form/main-menu/tiles";

export interface MobileChatMainMenuExtensionShortcutsProps {
	onRequestCharacterLibrary(): void;
	onRequestWorkbenchTool?(tool: LukerWorkbenchTool): void;
}

interface ExtensionShortcutTileProps {
	iconClassName: string;
	id: string;
	label: string;
	labelLines: readonly number[];
	onClick(): void;
}

function ExtensionShortcutTile({
	iconClassName,
	id,
	label,
	labelLines,
	onClick,
}: ExtensionShortcutTileProps) {
	const lines = splitMobileChatMainMenuTileLabel(label, labelLines);

	return (
		<div className="astra-chat-main-menu-drawer__tile-shell">
			<button
				aria-label={label}
				className="astra-chat-main-menu-drawer__tile"
				id={id}
				onClick={onClick}
				type="button"
			>
				<span
					aria-hidden={true}
					className="astra-chat-main-menu-drawer__tile-glow"
				/>
				<span
					aria-hidden={true}
					className={`astra-chat-main-menu-drawer__tile-icon astra-chat-main-menu-extension-shortcuts__icon ${iconClassName}`}
				/>
				<span
					aria-hidden={true}
					className={`astra-chat-main-menu-drawer__tile-deco-icon astra-chat-main-menu-extension-shortcuts__icon ${iconClassName}`}
				/>
				<span
					aria-hidden={true}
					className="astra-chat-main-menu-drawer__tile-fade"
				/>
				<span className="astra-chat-main-menu-drawer__tile-title">
					{lines.map((line, index) => (
						<span
							className="astra-chat-main-menu-drawer__tile-title-line"
							key={`${line}-${index}`}
						>
							{line}
						</span>
					))}
				</span>
			</button>
		</div>
	);
}

export function MobileChatMainMenuExtensionShortcuts({
	onRequestCharacterLibrary,
	onRequestWorkbenchTool,
}: MobileChatMainMenuExtensionShortcutsProps) {
	const requestTool = (tool: LukerWorkbenchTool) => {
		onRequestWorkbenchTool?.(tool);
	};

	return (
		<section
			aria-label={translateAstra(
				"sendForm.mainMenu.extensionShortcuts.region",
			)}
			className="astra-chat-main-menu-extension-shortcuts"
			id={ASTRA_CHAT_MAIN_MENU_EXTENSION_SHORTCUTS_SECTION_ID}
		>
			<div className="astra-chat-main-menu-extension-shortcuts__content">
				<div className="astra-chat-main-menu-extension-shortcuts__grid">
					<ExtensionShortcutTile
						iconClassName="fa-solid fa-layer-group"
						id={ASTRA_CHAT_MAIN_MENU_CHARACTER_LIBRARY_SHORTCUT_ID}
						label={translateAstra(
							"sendForm.mainMenu.extensionShortcuts.characterLibrary",
						)}
						labelLines={[1, 1]}
						onClick={onRequestCharacterLibrary}
					/>
					<ExtensionShortcutTile
						iconClassName="fa-solid fa-diagram-project"
						id={ASTRA_CHAT_MAIN_MENU_MEMORY_GRAPH_SHORTCUT_ID}
						label={translateAstra(
							"sendForm.mainMenu.extensionShortcuts.memoryGraph",
						)}
						labelLines={[1, 1]}
						onClick={() => {
							requestTool("memory");
						}}
					/>
					<ExtensionShortcutTile
						iconClassName="fa-solid fa-sitemap"
						id={ASTRA_CHAT_MAIN_MENU_ORCHESTRATOR_SHORTCUT_ID}
						label={translateAstra(
							"sendForm.mainMenu.extensionShortcuts.orchestrator",
						)}
						labelLines={[1]}
						onClick={() => {
							requestTool("orchestration");
						}}
					/>
					<ExtensionShortcutTile
						iconClassName="fa-solid fa-user-pen"
						id={ASTRA_CHAT_MAIN_MENU_CHARACTER_EDITOR_SHORTCUT_ID}
						label={translateAstra(
							"sendForm.mainMenu.extensionShortcuts.characterEditorAssistant",
						)}
						labelLines={[1, 1, 1]}
						onClick={() => {
							requestTool("characterEditor");
						}}
					/>
					<ExtensionShortcutTile
						iconClassName="fa-solid fa-sliders"
						id={ASTRA_CHAT_MAIN_MENU_COMPLETION_PRESET_SHORTCUT_ID}
						label={translateAstra(
							"sendForm.mainMenu.extensionShortcuts.completionPresetAssistant",
						)}
						labelLines={[1, 1, 1]}
						onClick={() => {
							requestTool("completionPreset");
						}}
					/>
				</div>
			</div>
		</section>
	);
}
