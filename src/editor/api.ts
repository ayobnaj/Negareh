import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { toggleLinePrefix, toggleWrappedSelection } from "./commands";
import { scanDocumentLinks, scanHashtags, scanReferences } from "./syntax";
import type { EditorApi, EditorDialogue, EditorDocumentLink, EditorDocumentLinkEvent, EditorHashtag, EditorReference, EditorReferenceEvent } from "./features";

const dialoguePattern = /^<([^:\n>]+):([^\n>]*)>$/u;

export function createEditorApi(view: EditorView): EditorApi {
  const getReferences = (): EditorReference[] => {
    const results: EditorReference[] = [];
    for (let lineNo = 1; lineNo <= view.state.doc.lines; lineNo += 1) {
      const line = view.state.doc.line(lineNo);
      for (const token of scanReferences(line.text, line.from)) {
        results.push({ name: token.value.slice(1), from: token.from, to: token.to });
      }
    }
    return results;
  };

  const getHashtags = (): EditorHashtag[] => {
    const results: EditorHashtag[] = [];
    for (let lineNo = 1; lineNo <= view.state.doc.lines; lineNo += 1) {
      const line = view.state.doc.line(lineNo);
      for (const token of scanHashtags(line.text, line.from)) {
        results.push({ tag: token.value.slice(1), from: token.from, to: token.to });
      }
    }
    return results;
  };

  const referenceAtPosition = (position: number): EditorReference | null => {
    if (position < 0 || position > view.state.doc.length) return null;
    const line = view.state.doc.lineAt(position);
    const reference = scanReferences(line.text, line.from).find(item =>
      position >= item.from && position < item.to,
    );
    return reference
      ? { name: reference.value.slice(1), from: reference.from, to: reference.to }
      : null;
  };

  const getDocumentLinks = (): EditorDocumentLink[] => {
    const results: EditorDocumentLink[] = [];
    for (let lineNo = 1; lineNo <= view.state.doc.lines; lineNo += 1) {
      const line = view.state.doc.line(lineNo);
      for (const token of scanDocumentLinks(line.text, line.from)) {
        results.push({ label: token.label, documentId: token.documentId, from: token.from, to: token.to });
      }
    }
    return results;
  };

  const getDocumentLinkAt = (position: number): EditorDocumentLink | null =>
    getDocumentLinks().find(link => position >= link.from && position < link.to) ?? null;

  const linkReference = (reference: EditorReference, documentId: string): boolean => {
    if (view.state.facet(EditorState.readOnly) || !/^[a-zA-Z0-9-]+$/u.test(documentId)) return false;
    const current = view.state.sliceDoc(reference.from, reference.to);
    if (current !== `@${reference.name}`) return false;
    const target = `[${reference.name}](negareh://document/${documentId})`;
    view.dispatch({ changes: { from: reference.from, to: reference.to, insert: target } });
    view.focus();
    return true;
  };

  const insertDocumentLink = (documentId: string, label: string): void => {
    if (view.state.facet(EditorState.readOnly)) return;
    const safeLabel = label.split(String.fromCharCode(92)).join("").split("]").join("").trim();
    if (!safeLabel || !/^[a-zA-Z0-9-]+$/u.test(documentId)) return;
    view.dispatch(view.state.replaceSelection(`[${safeLabel}](negareh://document/${documentId})`));
    view.focus();
  };

  const documentLinkAtCoordinates = (event: MouseEvent): EditorDocumentLinkEvent | null => {
    const coordinates = view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (coordinates === null) return null;
    const link = getDocumentLinkAt(coordinates);
    return link
      ? { link, position: coordinates, clientX: event.clientX, clientY: event.clientY }
      : null;
  };

  const referenceAtCoordinates = (event: MouseEvent): EditorReferenceEvent | null => {
    const coordinates = view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (coordinates === null) return null;
    const reference = referenceAtPosition(coordinates);
    return reference
      ? { reference, position: coordinates, clientX: event.clientX, clientY: event.clientY }
      : null;
  };

  return {
    getReferences,
    getReferenceAt(position) {
      return referenceAtPosition(position);
    },
    getDocumentLinks,
    getDocumentLinkAt,
    linkReference,
    insertDocumentLink,
    onReferenceHover(listener) {
      let activeRange = "";
      const handleMove = (event: MouseEvent) => {
        const result = referenceAtCoordinates(event);
        const nextRange = result ? `${result.reference.from}:${result.reference.to}` : "";
        if (nextRange === activeRange) return;
        activeRange = nextRange;
        listener(result);
      };
      const handleLeave = (event: MouseEvent) => {
        const nextTarget = event.relatedTarget;
        if (nextTarget instanceof Element && nextTarget.closest("[data-reference-popup]")) return;
        if (!activeRange) return;
        activeRange = "";
        listener(null);
      };
      view.dom.addEventListener("mousemove", handleMove);
      view.dom.addEventListener("mouseleave", handleLeave);
      return () => {
        view.dom.removeEventListener("mousemove", handleMove);
        view.dom.removeEventListener("mouseleave", handleLeave);
      };
    },
    onReferenceClick(listener) {
      const handleClick = (event: MouseEvent) => {
        const result = referenceAtCoordinates(event);
        if (result) listener(result);
      };
      view.dom.addEventListener("click", handleClick);
      return () => view.dom.removeEventListener("click", handleClick);
    },
    onDocumentLinkClick(listener) {
      const handleClick = (event: MouseEvent) => {
        const result = documentLinkAtCoordinates(event);
        if (!result) return;
        event.preventDefault();
        listener(result);
      };
      view.dom.addEventListener("click", handleClick);
      return () => view.dom.removeEventListener("click", handleClick);
    },
    getHashtags,
    getHashtagAt(position) {
      return getHashtags().find(item => position >= item.from && position <= item.to) ?? null;
    },
    getDialogues(): EditorDialogue[] {
      const results: EditorDialogue[] = [];
      for (let lineNo = 1; lineNo <= view.state.doc.lines; lineNo += 1) {
        const line = view.state.doc.line(lineNo);
        const match = dialoguePattern.exec(line.text);
        if (match) results.push({
          speaker: match[1].trim(),
          text: match[2],
          from: line.from,
          to: line.to,
        });
      }
      return results;
    },
    focus: () => view.focus(),
    insertText: text => {
      if (!view.state.facet(EditorState.readOnly)) view.dispatch(view.state.replaceSelection(text));
    },
    getSelectedText: () => view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to),
    formatSelection: (before, after = before) => toggleWrappedSelection(view, before, after),
    toggleLinePrefix: prefix => toggleLinePrefix(view, prefix),
    replaceSelectionWithDialogue(speaker) {
      if (view.state.facet(EditorState.readOnly)) return false;
      const selection = view.state.selection.main;
      if (selection.empty) return false;

      const safeSpeaker = speaker.trim().replace(/[:<>\r\n]/gu, " ");
      if (!safeSpeaker) return false;

      const selectedText = view.state.sliceDoc(selection.from, selection.to);
      const dialogue = selectedText.split("\n").map(line =>
        line.length > 0 ? `<${safeSpeaker}:${line}>` : "",
      ).join("\n");
      view.dispatch(view.state.replaceSelection(dialogue));
      view.focus();
      return true;
    },
  };
}
