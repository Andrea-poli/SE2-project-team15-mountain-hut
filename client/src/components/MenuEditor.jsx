// MH-10 FE1/FE2 – the menu editor, moved out of MenuEditorDialog by I1 (issue #123) so that the New slot form
// (NewSlotPage) has the same editor as "Add menu" / "Edit menu" in the week view.
// "Reuse a previous menu" (PreviousMenus) copies an earlier menu into the text, to change it before saving.
// The menu is free text with a little formatting (utils/menuFormat.js): the toolbar adds the marks around the
// selection (bold, italic) or at the start of the selected lines (list item, sub-item), the preview shows the
// result with the same safe renderer as the meals page (MenuText).
// The parent keeps the text and checks it: value, onChange(text), onBlur and error, as for a FormField.
// slotId: the slot whose saved menu is left out of the previous menus while the text is the same (no slot = none).
import { Bold, History, IndentIncrease, Italic, List } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import Button from 'react-bootstrap/Button';
import ButtonGroup from 'react-bootstrap/ButtonGroup';
import ButtonToolbar from 'react-bootstrap/ButtonToolbar';
import FormField from './FormField.jsx';
import MenuText from './MenuText.jsx';
import PreviousMenus from './PreviousMenus.jsx';
import './MenuEditorDialog.css';
import { formatDate } from '../utils/format.js';
import { MENU_MAX_LENGTH, prefixLines, wrapSelection } from '../utils/menuFormat.js';

// Toolbar buttons: what they do to the text and selection of the textarea.
const TOOLS = [
  { name: 'Bold', icon: Bold, apply: (value, start, end) => wrapSelection(value, start, end, '**') },
  { name: 'Italic', icon: Italic, apply: (value, start, end) => wrapSelection(value, start, end, '*') },
  { name: 'List item', icon: List, apply: (value, start, end) => prefixLines(value, start, end, 'item') },
  { name: 'Sub-item', icon: IndentIncrease, apply: (value, start, end) => prefixLines(value, start, end, 'subItem') },
];

export default function MenuEditor({ id: menuId, label = 'Menu', slotId, value, onChange, onBlur, error, disabled }) {
  const id = useId();
  const previewId = `${id}-preview`;
  const [reuseOpen, setReuseOpen] = useState(false);
  // "Menu of … copied" after a reuse, announced to screen readers; cleared by the next change.
  const [reused, setReused] = useState(null);
  const textareaRef = useRef(null);

  // The selection to restore after a toolbar change, once React has put the new text in the textarea.
  // useLayoutEffect: the caret is in place before the browser paints, so the next key goes to the right spot.
  const pendingSelection = useRef(null);
  useLayoutEffect(() => {
    const selection = pendingSelection.current;
    if (!selection) return;
    pendingSelection.current = null;
    textareaRef.current.focus();
    textareaRef.current.setSelectionRange(selection.start, selection.end);
  });

  function applyTool(tool) {
    const { selectionStart, selectionEnd } = textareaRef.current;
    const next = tool.apply(value, selectionStart, selectionEnd);
    if (next.value === value) {
      // Only the caret moves (e.g. after a closing mark): React does not render again, so it is moved here.
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(next.start, next.end);
      return;
    }
    onChange(next.value);
    setReused(null);
    pendingSelection.current = { start: next.start, end: next.end };
  }

  function reuseMenu(text, previous) {
    onChange(text);
    setReuseOpen(false);
    setReused(`Menu of ${previous.label}, ${formatDate(previous.date)} copied: change it if needed, then save.`);
    pendingSelection.current = { start: text.length, end: text.length };
  }

  return (
    <>
      <Button
        variant="outline-primary"
        size="sm"
        className="d-inline-flex align-items-center gap-1 mb-3"
        aria-expanded={reuseOpen}
        aria-controls={`${id}-reuse`}
        disabled={disabled}
        onClick={() => setReuseOpen((open) => !open)}
      >
        <History aria-hidden="true" size={16} />
        {reuseOpen ? 'Hide previous menus' : 'Reuse a previous menu'}
      </Button>
      {reuseOpen && (
        <div id={`${id}-reuse`} className="mh-menu-reuse mb-3">
          <PreviousMenus slotId={slotId} editorText={value} onUse={reuseMenu} disabled={disabled} />
        </div>
      )}

      <ButtonToolbar className="mb-2" role="toolbar" aria-label="Menu formatting" aria-controls={menuId}>
        <ButtonGroup size="sm">
          {TOOLS.map((tool) => (
            <Button
              key={tool.name}
              variant="outline-secondary"
              title={tool.name}
              aria-label={tool.name}
              disabled={disabled}
              // The textarea keeps the focus (and its selection) when a button is clicked with the mouse.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => applyTool(tool)}
            >
              <tool.icon aria-hidden="true" size={16} />
            </Button>
          ))}
        </ButtonGroup>
      </ButtonToolbar>
      <FormField
        id={menuId}
        label={label}
        as="textarea"
        rows={8}
        ref={textareaRef}
        value={value}
        error={error}
        help='Select some text and use the buttons, or type: **bold**, *italic*, "- " at the start of a line for an item, two spaces and "- " for a sub-item. An empty line starts a new paragraph.'
        characterLimit={MENU_MAX_LENGTH}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value);
          setReused(null);
        }}
        onBlur={onBlur}
      />
      <p className="small text-success mb-3" aria-live="polite">
        {reused}
      </p>

      <section aria-labelledby={previewId}>
        <h3 id={previewId} className="h6">
          Preview
        </h3>
        <div className="mh-menu-preview rounded-2 p-3">
          {value.trim() ? (
            <MenuText menu={value} />
          ) : (
            <p className="text-body-secondary mb-0">The menu appears here as hikers will see it.</p>
          )}
        </div>
      </section>
    </>
  );
}
