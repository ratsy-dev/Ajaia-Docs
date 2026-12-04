import { useEditorState } from '@tiptap/react';

function Btn({ onClick, active, disabled, title, children }) {
  return (
    <button
      type="button"
      className={`tb-btn ${active ? 'active' : ''}`}
      onMouseDown={(e) => e.preventDefault()} // keep the editor selection
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      aria-pressed={active}
    >
      {children}
    </button>
  );
}

export default function Toolbar({ editor, disabled, onInsertFile }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      block: e.isActive('heading', { level: 1 }) ? 'h1'
        : e.isActive('heading', { level: 2 }) ? 'h2'
        : e.isActive('heading', { level: 3 }) ? 'h3' : 'p',
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();
  const setBlock = (v) => {
    if (v === 'p') chain().setParagraph().run();
    else chain().setHeading({ level: Number(v[1]) }).run();
  };

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <Btn title="Undo (Ctrl+Z)" disabled={disabled || !s.canUndo} onClick={() => chain().undo().run()}>↶</Btn>
      <Btn title="Redo (Ctrl+Shift+Z)" disabled={disabled || !s.canRedo} onClick={() => chain().redo().run()}>↷</Btn>
      <span className="tb-sep" />
      <select
        className="tb-select"
        value={s.block}
        disabled={disabled}
        onChange={(e) => setBlock(e.target.value)}
        aria-label="Text style"
      >
        <option value="p">Normal text</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
      </select>
      <span className="tb-sep" />
      <Btn title="Bold (Ctrl+B)" active={s.bold} disabled={disabled} onClick={() => chain().toggleBold().run()}><b>B</b></Btn>
      <Btn title="Italic (Ctrl+I)" active={s.italic} disabled={disabled} onClick={() => chain().toggleItalic().run()}><i>I</i></Btn>
      <Btn title="Underline (Ctrl+U)" active={s.underline} disabled={disabled} onClick={() => chain().toggleUnderline().run()}><u>U</u></Btn>
      <Btn title="Strikethrough" active={s.strike} disabled={disabled} onClick={() => chain().toggleStrike().run()}><s>S</s></Btn>
      <span className="tb-sep" />
      <Btn title="Bulleted list" active={s.bullet} disabled={disabled} onClick={() => chain().toggleBulletList().run()}>• ≡</Btn>
      <Btn title="Numbered list" active={s.ordered} disabled={disabled} onClick={() => chain().toggleOrderedList().run()}>1. ≡</Btn>
      <Btn title="Quote" active={s.quote} disabled={disabled} onClick={() => chain().toggleBlockquote().run()}>❝</Btn>
      <span className="tb-sep" />
      <Btn title="Insert content from a .txt, .md or .docx file" disabled={disabled} onClick={onInsertFile}>⇪ Insert file</Btn>
    </div>
  );
}
