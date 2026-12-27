"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import { Selection } from "@tiptap/pm/state";
import { BlogImage, BlogAttachment } from "@/lib/blog-editor-assets";
import { api } from "@/lib/api";
import { blogAssetURL } from "@/lib/blog-assets";
import TextAlign from "@tiptap/extension-text-align";
import { Bold, Italic, Underline, Strikethrough, List, ListOrdered, Quote, Code2, Minus, Link2, Unlink, Undo2, Redo2, AlignLeft, AlignCenter, AlignRight, Check, X, Table2, ImagePlus, Paperclip, Trash2, LoaderCircle } from "lucide-react";
import { blogTypography, readBlogDocument, safeBlogLink } from "@/lib/blog-document";

function Tool({ icon: Icon, label, active, disabled, onClick }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={active === undefined ? undefined : !!active} disabled={disabled} onClick={onClick} className={`inline-flex size-9 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-40 ${active ? "bg-violet-100 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200" : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700"}`}><Icon size={16} aria-hidden="true" /></button>;
}
export default function BlogEditor({ value, onChange, disabled = false, onUploadChange }) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadNotice, setUploadNotice] = useState("");
  const imageInput = useRef(null);
  const fileInput = useRef(null);
  const uploadGuard = useRef(false);
  const uploadAlert = useRef(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState("");
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, defaultProtocol: "https", isAllowedUri: url => !!safeBlogLink(url), HTMLAttributes: { target: null, rel: "noopener noreferrer" } } }), TextAlign.configure({ types: ["heading", "paragraph"] }), TableKit.configure({ table: { resizable: false, renderWrapper: true } }), BlogImage.configure({ allowBase64: false }), BlogAttachment],
    immediatelyRender: false,
    content: readBlogDocument(value, "tiptap"),
    editable: !disabled && !uploading,
    editorProps: { handlePaste: (_view, event) => {
      const files = Array.from(event.clipboardData?.files || []);
      if (!files.length) return false;
      void uploadAssets(files);
      return true;
    }, handleDrop: (_view, event) => {
      const files = Array.from(event.dataTransfer?.files || []);
      if (!files.length) return false;
      void uploadAssets(files);
      return true;
    }, attributes: { role: "textbox", "aria-label": "Article content", "aria-multiline": "true", "aria-describedby": "blog-content-help", spellcheck: "true", class: `${blogTypography} min-h-72 max-h-[65svh] overflow-y-auto px-3 py-2 outline-none sm:min-h-80` } },
    onUpdate: ({ editor }) => onChange(JSON.stringify(editor.getJSON())),
  });
  const state = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor?.isActive("bold"), italic: editor?.isActive("italic"), underline: editor?.isActive("underline"), strike: editor?.isActive("strike"), bullet: editor?.isActive("bulletList"), ordered: editor?.isActive("orderedList"), quote: editor?.isActive("blockquote"), code: editor?.isActive("codeBlock"), link: editor?.isActive("link"),
    align: editor?.getAttributes("paragraph").textAlign || editor?.getAttributes("heading").textAlign || "left",
    style: editor?.isActive("heading", { level: 2 }) ? "h2" : editor?.isActive("heading", { level: 3 }) ? "h3" : "p",
    table: editor?.isActive("table"), image: editor?.isActive("image"), attachment: editor?.isActive("attachment"), alt: editor?.getAttributes("image").alt || "",
    undo: editor?.can().undo(), redo: editor?.can().redo(), text: editor?.getText() || "",
  }) });
  useEffect(() => { if (editor && JSON.stringify(editor.getJSON()) !== value) editor.commands.setContent(readBlogDocument(value, "tiptap"), { emitUpdate: false }); }, [editor, value]);
  useEffect(() => { editor?.setEditable(!disabled && !uploading, false); }, [editor, disabled, uploading]);
  useEffect(() => { if (uploadError) uploadAlert.current?.scrollIntoView({ block: "center", behavior: "instant" }); }, [uploadError]);
  function applyLink() {
    const href = safeBlogLink(link.trim());
    if (!href) { setLinkError("Enter an https:// address, an email link, or a path starting with /."); return; }
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setLinkOpen(false); setLinkError("");
  }
  async function uploadAssets(files, requestedKind = null) {
    if (disabled || !editor || uploadGuard.current) return;
    if (files.length > 10) { setUploadError("Choose up to 10 attachments at a time."); return; }
    uploadGuard.current = true; setUploading(true); onUploadChange?.(true); setUploadError(""); setUploadNotice("");
    let completed = 0;
    const errors = [];
    try {
      for (const file of files) {
        const kind = requestedKind || (/^image\/(png|jpeg|webp|gif)$/.test(file.type) ? "image" : "file");
        const limit = kind === "image" ? 10 : 25;
        if (kind === "image" && !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { errors.push(`${file.name}: choose a PNG, JPEG, WebP, or GIF image.`); continue; }
        if (!file.size || file.size > limit * 1024 * 1024) { errors.push(`${file.name}: use a non-empty file up to ${limit} MiB.`); continue; }
        setUploadNotice(`Uploading ${completed + 1} of ${files.length}: ${file.name}`);
        try {
          const body = new FormData(); body.append("kind", kind); body.append("file", file);
          const position = editor.state.selection.to;
          const { data } = await api("admin/blog/assets", { method: "POST", body });
          const node = kind === "image" ? { type: "image", attrs: { src: blogAssetURL(data.id, true), assetId: data.id, alt: data.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "), name: data.name, size: data.size, width: data.width, height: data.height } } : { type: "attachment", attrs: { assetId: data.id, name: data.name, size: data.size } };
          if (!editor.chain().focus().insertContentAt(position, node, { updateSelection: true }).run()) throw new Error("The attachment could not be inserted. Select a paragraph and try again.");
          completed++;
        } catch (failure) { errors.push(Object.values(failure.data?.errors || {}).flat().join(" ") || failure.message); }
      }
      setUploadNotice(completed ? `${completed} ${completed === 1 ? "attachment uploaded" : "attachments uploaded"}. Save the article to keep your changes.` : "");
      setUploadError(errors.join(" "));
    } finally { uploadGuard.current = false; setUploading(false); onUploadChange?.(false); }
  }
  function selectAssets(event, kind) { const files = Array.from(event.currentTarget.files || []); event.currentTarget.value = ""; void uploadAssets(files, kind); }
  function tableAction(event) {
    const command = event.target.value;
    const chain = editor?.chain().focus();
    if (command && chain && typeof chain[command] === "function") chain[command]().run();
    event.target.value = "";
  }
  function insertTable() {
    const chain = editor.chain().focus();
    if (editor.state.selection.node?.isAtom) chain.command(({ tr }) => {
      const cursor = Selection.findFrom(tr.doc.resolve(tr.selection.to), 1, true) || Selection.findFrom(tr.doc.resolve(tr.selection.from), -1, true);
      if (cursor) tr.setSelection(cursor);
      return true;
    });
    chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  }
  const inactive = disabled || uploading || !editor;
  const run = command => editor && command(editor.chain().focus()).run();
  const group = "flex flex-wrap items-center gap-0.5 border-r border-slate-200 pr-1 dark:border-slate-700";
  return <div className="overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/20 dark:border-slate-700 dark:bg-slate-950">
    <div role="toolbar" aria-label="Article formatting" className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 p-1.5 dark:border-slate-700 dark:bg-slate-900">
      <label className="sr-only" htmlFor="article-text-style">Text style</label><select id="article-text-style" value={state?.style || "p"} disabled={inactive} onChange={event => run(chain => event.target.value === "p" ? chain.setParagraph() : chain.setHeading({ level: event.target.value === "h2" ? 2 : 3 }))} className="min-h-9 max-w-32 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium focus:outline-violet-500 dark:border-slate-700 dark:bg-slate-950"><option value="p">Paragraph</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option></select>
      <div className={group}><Tool icon={Bold} label="Bold" active={state?.bold} disabled={inactive} onClick={() => run(chain => chain.toggleBold())} /><Tool icon={Italic} label="Italic" active={state?.italic} disabled={inactive} onClick={() => run(chain => chain.toggleItalic())} /><Tool icon={Underline} label="Underline" active={state?.underline} disabled={inactive} onClick={() => run(chain => chain.toggleUnderline())} /><Tool icon={Strikethrough} label="Strikethrough" active={state?.strike} disabled={inactive} onClick={() => run(chain => chain.toggleStrike())} /></div>
      <div className={group}><Tool icon={List} label="Bullet list" active={state?.bullet} disabled={inactive} onClick={() => run(chain => chain.toggleBulletList())} /><Tool icon={ListOrdered} label="Numbered list" active={state?.ordered} disabled={inactive} onClick={() => run(chain => chain.toggleOrderedList())} /><Tool icon={Quote} label="Block quote" active={state?.quote} disabled={inactive} onClick={() => run(chain => chain.toggleBlockquote())} /><Tool icon={Code2} label="Code block" active={state?.code} disabled={inactive} onClick={() => run(chain => chain.toggleCodeBlock())} /><Tool icon={Minus} label="Horizontal rule" disabled={inactive} onClick={() => run(chain => chain.setHorizontalRule())} /></div>
      <div className={group}><Tool icon={Link2} label="Insert or edit link" active={state?.link} disabled={inactive} onClick={() => { setLink(editor.getAttributes("link").href || "https://"); setLinkOpen(value => !value); setLinkError(""); }} /><Tool icon={Unlink} label="Remove link" disabled={inactive || !state?.link} onClick={() => run(chain => chain.extendMarkRange("link").unsetLink())} /></div>
      <div className={group}>{[[AlignLeft, "left"], [AlignCenter, "center"], [AlignRight, "right"]].map(([Icon, alignment]) => <Tool key={alignment} icon={Icon} label={`Align ${alignment}`} active={state?.align === alignment} disabled={inactive} onClick={() => run(chain => chain.setTextAlign(alignment))} />)}</div>
      <div className={group}><Tool icon={Table2} label="Insert table" disabled={inactive || state?.table} onClick={insertTable} /><Tool icon={ImagePlus} label="Upload image" disabled={inactive} onClick={() => imageInput.current?.click()} /><Tool icon={Paperclip} label="Attach file" disabled={inactive} onClick={() => fileInput.current?.click()} /></div>
      <Tool icon={Undo2} label="Undo" disabled={inactive || !state?.undo} onClick={() => run(chain => chain.undo())} /><Tool icon={Redo2} label="Redo" disabled={inactive || !state?.redo} onClick={() => run(chain => chain.redo())} />
    </div>
    <input ref={imageInput} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Choose blog images" disabled={inactive} className="hidden" onChange={event => selectAssets(event, "image")} />
    <input ref={fileInput} type="file" multiple aria-label="Choose blog attachments" disabled={inactive} className="hidden" onChange={event => selectAssets(event, "file")} />
    {state?.table && <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-violet-50/50 p-2 dark:border-slate-700 dark:bg-violet-950/20"><Table2 size={16} aria-hidden="true" className="text-violet-600" /><select aria-label="Table action" defaultValue="" disabled={inactive} onChange={tableAction} className="min-h-9 max-w-full rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"><option value="" disabled>Table actions</option><option value="addRowBefore">Add row above</option><option value="addRowAfter">Add row below</option><option value="deleteRow">Delete row</option><option value="addColumnBefore">Add column before</option><option value="addColumnAfter">Add column after</option><option value="deleteColumn">Delete column</option><option value="toggleHeaderRow">Toggle header row</option><option value="mergeCells">Merge selected cells</option><option value="splitCell">Split cell</option></select><Tool icon={Trash2} label="Delete table" disabled={inactive} onClick={() => run(chain => chain.deleteTable())} /><span className="text-xs text-slate-500">Up to 20 columns and 50 rows.</span></div>}
    {state?.image && <div className="flex items-end gap-2 border-b border-slate-200 p-2 dark:border-slate-700"><label className="min-w-0 flex-1 text-xs font-medium">Image description (alt text)<input type="text" value={state.alt} maxLength={500} disabled={inactive} onChange={event => editor.commands.updateAttributes("image", { alt: event.target.value })} className="mt-1 min-h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-base dark:border-slate-600 dark:bg-slate-950 sm:text-sm" /></label><Tool icon={Trash2} label="Remove image" disabled={inactive} onClick={() => run(chain => chain.deleteSelection())} /></div>}
    {state?.attachment && <div className="border-b border-slate-200 px-2 py-1 dark:border-slate-700"><Tool icon={Trash2} label="Remove attached file" disabled={inactive} onClick={() => run(chain => chain.deleteSelection())} /></div>}
    {uploadNotice && <p role="status" className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 text-xs text-violet-700 dark:border-slate-700 dark:text-violet-300">{uploading && <LoaderCircle size={15} aria-hidden="true" className="shrink-0 motion-safe:animate-spin" />}{uploadNotice}</p>}
    {uploadError && <p ref={uploadAlert} role="alert" className="bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{uploadError}</p>}
    {linkOpen && <div role="group" aria-label="Link settings" className="border-b border-slate-200 bg-violet-50/60 p-2 dark:border-slate-700 dark:bg-violet-950/20"><label className="block text-xs font-medium">Link address<input autoFocus type="text" value={link} onChange={event => setLink(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); applyLink(); } if (event.key === "Escape") { event.preventDefault(); setLinkOpen(false); } }} className="mt-1 min-h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-base focus:outline-violet-500 dark:border-slate-600 dark:bg-slate-950 sm:text-sm" /></label><div className="mt-1 flex gap-1"><Tool icon={Check} label="Apply link" disabled={inactive} onClick={applyLink} /><Tool icon={X} label="Cancel link" onClick={() => setLinkOpen(false)} /></div>{linkError && <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">{linkError}</p>}</div>}
    {!editor && <p role="status" className="px-3 py-4 text-sm text-slate-500">Loading article editor...</p>}
    <EditorContent editor={editor} />
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400"><span>Images: 10 MiB. Files: 25 MiB. Uploads stay private until published.</span><span aria-live="off">{state?.text.trim() ? state.text.trim().split(/\s+/).length : 0} words &middot; {Array.from(state?.text || "").length} characters</span></div>
  </div>;
}
