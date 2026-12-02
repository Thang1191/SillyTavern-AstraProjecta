import type { LucideIcon } from "@/components/ui/shared/icons";
import {
	ArrowRight,
	Bookmark,
	BookOpen,
	Brain,
	Dog,
	FastForward,
	FileText,
	History,
	Send,
	SpellCheck,
	Trash2,
	Undo2,
	UserPen,
	UserRound,
	Users,
	UsersRound,
} from "@/components/ui/shared/icons";

/**
 * GuidedGenerations paints its buttons with Font Awesome glyph classes. Astra's
 * chrome is Lucide, so each GG button id gets the Lucide icon that carries the
 * same meaning. Ids are the only stable contract GG offers; anything missing
 * from this map keeps its original glyph.
 *
 * Adding a row = one import + one entry. Removing it restores GG's own icon.
 */
export const GUIDED_GENERATIONS_ICON_BY_BUTTON_ID: Readonly<
	Record<string, LucideIcon>
> = {
	gg_menu_button: Bookmark,
	pg_menu_button: BookOpen,
	gg_simple_send_button: Send,
	gg_recover_input_button: Undo2,
	gg_edit_intros_button: UserPen,
	gg_corrections_button: FileText,
	gg_separated_thinking_button: Brain,
	gg_spellchecker_button: SpellCheck,
	gg_clear_input_button: Trash2,
	gg_impersonate_button: UserRound,
	gg_impersonate_button_2nd: UsersRound,
	gg_impersonate_button_3rd: Users,
	gg_swipe_button: FastForward,
	gg_response_button: Dog,
	gg_continue_button: ArrowRight,
	gg_undo_button: Undo2,
	gg_revert_button: History,
};
