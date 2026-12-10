'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import { Extension, Mark } from '@tiptap/core';
import Document from '@tiptap/extension-document';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import Italic from '@tiptap/extension-italic';
import Bold from '@tiptap/extension-bold';
import Underline from '@tiptap/extension-underline';
import { Placeholder, UndoRedo } from '@tiptap/extensions';
import type { RichText } from '@/lib/model/types';
import { emptyDoc } from '@/lib/render/richtext';

/** Gray text, for pronunciation guides and asides. */
const Gray = Mark.create({
  name: 'gray',
  parseHTML: () => [{ tag: 'span.pron' }],
  renderHTML: () => ['span', { class: 'pron' }, 0],
  addKeyboardShortcuts() {
    return { 'Mod-Shift-g': () => this.editor.commands.toggleMark('gray') };
  },
});

/** Fields are a single line of prose: Enter doesn't start a new paragraph. */
const NoEnter = Extension.create({
  name: 'noEnter',
  addKeyboardShortcuts: () => ({ Enter: () => true, 'Shift-Enter': () => true }),
});

// ── The shared formatting toolbar acts on whichever field was focused last ──

type ActiveField = { editor: Editor; showPowerButton: boolean } | null;
const ActiveFieldContext = createContext<{ active: ActiveField; setActive: React.Dispatch<React.SetStateAction<ActiveField>> } | null>(null);

export function FormattingProvider({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState<ActiveField>(null);
  return <ActiveFieldContext.Provider value={{ active, setActive }}>{children}</ActiveFieldContext.Provider>;
}

export function FormatToolbar() {
  const ctx = useContext(ActiveFieldContext);
  const editor = ctx?.active?.editor ?? null;
  const marks = useEditorState({
    editor,
    selector: ({ editor: e }) => (e ? {
      italic: e.isActive('italic'), bold: e.isActive('bold'), underline: e.isActive('underline'), gray: e.isActive('gray'),
      editable: e.isEditable,
    } : null),
  });
  const enabled = !!editor && !!marks?.editable;
  const btn = (label: React.ReactNode, title: string, on: boolean, run: (e: Editor) => void) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={on}
      disabled={!enabled}
      // Keep focus in the field.
      onMouseDown={(ev) => ev.preventDefault()}
      onClick={() => editor && run(editor)}
      className={`min-w-8 h-8 px-2 rounded-md border text-[14px] ${on ? 'bg-ink text-paper border-ink' : 'bg-paper border-rule hover:border-ink-faint'} disabled:opacity-40`}
    >{label}</button>
  );
  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-1.5">
      {btn(<i className="font-serif">I</i>, 'Italic (⌘I)', !!marks?.italic, (e) => e.chain().focus().toggleItalic().run())}
      {btn(<b className="font-serif">B</b>, 'Bold (⌘B)', !!marks?.bold, (e) => e.chain().focus().toggleBold().run())}
      {btn(<u className="font-serif">U</u>, 'Underline (⌘U)', !!marks?.underline, (e) => e.chain().focus().toggleUnderline().run())}
      {btn(<b className="font-serif"><u>Req</u></b>, 'Required part of the answer: bold + underline', !!marks?.bold && !!marks?.underline, (e) => {
        const on = e.isActive('bold') && e.isActive('underline');
        e.chain().focus()[on ? 'unsetBold' : 'setBold']()[on ? 'unsetUnderline' : 'setUnderline']().run();
      })}
      {btn(<span className="font-serif text-pron">pron.</span>, 'Gray text for pronunciation guides (⌘⇧G)', !!marks?.gray, (e) => e.chain().focus().toggleMark('gray').run())}
      {ctx?.active?.showPowerButton && btn(<span className="font-serif font-bold">(*)</span>, 'Insert the power mark (*)', false, (e) => e.chain().focus().insertContent('(*)').run())}
    </div>
  );
}

// ── The field ──

export type RichTextFieldProps = {
  value: RichText;
  onChange(v: RichText): void;
  readOnly: boolean;
  /** Called on pointer-down or focus; the parent acquires the lock here. Return true once editable. */
  onActivate(): Promise<boolean> | void;
  placeholder?: string;
  showPowerButton?: boolean;
  label: string;
  className?: string;
};

export function RichTextField({ value, onChange, readOnly, onActivate, placeholder, showPowerButton, label, className }: RichTextFieldProps) {
  const ctx = useContext(ActiveFieldContext);
  const lastEmitted = useRef<string>(JSON.stringify(value));
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !readOnly,
    extensions: [
      Document, Paragraph, Text, Italic, Bold, Underline, Gray, UndoRedo, NoEnter,
      Placeholder.configure({ placeholder: placeholder ?? '' }),
    ],
    content: value ?? emptyDoc(),
    editorProps: { attributes: { 'aria-label': label, 'aria-multiline': 'false', role: 'textbox' } },
    onUpdate: ({ editor: e }) => {
      const json = e.getJSON() as RichText;
      lastEmitted.current = JSON.stringify(json);
      onChangeRef.current(json);
    },
    onFocus: ({ editor: e }) => ctx?.setActive({ editor: e, showPowerButton: !!showPowerButton }),
  });

  // Outside changes (someone else's edit, a re-sort) replace the content without echoing back.
  useEffect(() => {
    if (!editor) return;
    const incoming = JSON.stringify(value);
    if (incoming !== lastEmitted.current) {
      lastEmitted.current = incoming;
      editor.commands.setContent(value ?? emptyDoc(), { emitUpdate: false });
    }
  }, [editor, value]);

  useEffect(() => { editor?.setEditable(!readOnly); }, [editor, readOnly]);

  // A field that goes away stops being the toolbar's target.
  const setActive = ctx?.setActive;
  useEffect(() => () => { setActive?.((a) => (a?.editor === editor ? null : a)); }, [editor, setActive]);

  async function activate() {
    if (!readOnly) return;
    const ok = await onActivate();
    if (ok && editor) {
      editor.setEditable(true);
      // Focus synchronously (commands.focus defers a frame) so the very next keystroke lands in the field.
      editor.view.focus();
      editor.commands.setTextSelection(editor.state.doc.content.size);
    }
  }

  return (
    <div
      className={`rt-field ${readOnly ? 'readonly' : ''} ${className ?? ''}`}
      onPointerDown={() => { void activate(); }}
    >
      <EditorContent editor={editor} />
    </div>
  );
}
