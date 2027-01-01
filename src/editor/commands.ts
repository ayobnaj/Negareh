import { moveLineDown, moveLineUp, toggleComment } from "@codemirror/commands";
import { keymap } from "@codemirror/view";

// Core editor shortcuts. Feature-specific commands stay in the editor subsystem.
export const editorKeymap = keymap.of([
  { key: "Alt-ArrowUp", run: moveLineUp, preventDefault: true },
  { key: "Alt-ArrowDown", run: moveLineDown, preventDefault: true },
  { key: "Mod-/", run: toggleComment },
]);
