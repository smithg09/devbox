// @ts-nocheck
import "./markdown.css";

import { MonacoEditor } from "@/components/Monaco/Editor";
import { Split } from "@/components/Pane";
import { useEffect, useRef } from "react";

import "katex/dist/katex.min.css";
import MdPreview from "./MarkdownPreview";

const MarkdownEditor = ({
  file,
  previewFile,
  setFile,
  showPreview = true,
  showEditor = true,
}: {
  file: string;
  previewFile?: string;
  setFile: (file: string) => void;
  showPreview?: boolean;
  showEditor?: boolean;
}) => {
  const previewRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<any>(null);
  // The pane being scrolled leads, and the other one follows. It is a ref because the
  // listeners are attached once and would only ever see the first value of a state.
  const leader = useRef<"editor" | "preview" | null>(null);
  const release = useRef<number>();

  const lead = (pane: "editor" | "preview") => {
    if (leader.current && leader.current !== pane) return false;
    leader.current = pane;
    clearTimeout(release.current);
    release.current = window.setTimeout(() => (leader.current = null), 120);
    return true;
  };

  const handleEditorScroll = () => {
    const editor = editorRef.current;
    const preview = previewRef.current;
    if (!editor || !preview || !lead("editor")) return;
    const range = editor.getScrollHeight() - editor.getLayoutInfo().height;
    if (range <= 0) return;
    preview.scrollTop =
      (editor.getScrollTop() / range) * (preview.scrollHeight - preview.clientHeight);
  };

  const handlePreviewScroll = () => {
    const editor = editorRef.current;
    const preview = previewRef.current;
    if (!editor || !preview || !lead("preview")) return;
    const range = preview.scrollHeight - preview.clientHeight;
    if (range <= 0) return;
    editor.setScrollTop(
      (preview.scrollTop / range) * (editor.getScrollHeight() - editor.getLayoutInfo().height)
    );
  };

  useEffect(() => {
    const preview = previewRef.current;
    if (preview) {
      preview.addEventListener("scroll", handlePreviewScroll, { passive: true });
      return () => preview.removeEventListener("scroll", handlePreviewScroll);
    }
  }, [showPreview]);

  return (
    <Split columns={showEditor && showPreview ? undefined : "minmax(0, 1fr)"}>
      {showEditor ? (
        <div style={{ minHeight: 0, background: "var(--app-field)" }}>
          <MonacoEditor
            setValue={e => setFile(e || "")}
            value={file}
            language="markdown"
            onEditorMounted={editor => {
              editorRef.current = editor;
              editor.onDidDispose(() => {
                if (editorRef.current === editor) editorRef.current = null;
              });

              // Disable link opening
              editor.getContribution(
                "editor.linkDetector"
              ).openerService._defaultExternalOpener.openExternal = () => {};

              // Add scroll listener
              editor.onDidScrollChange(handleEditorScroll);

              // Enable word wrap by default
              editor.updateOptions({
                wordWrap: "on",
                lineNumbers: "on",
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
              });
            }}
          />
        </div>
      ) : null}
      {showPreview ? (
        // Focusable so the arrow keys can scroll it.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        <div ref={previewRef} tabIndex={0} style={{ minHeight: 0, overflow: "auto" }}>
          <MdPreview
            source={previewFile ?? file}
            style={{ padding: "28px 32px", lineHeight: "1.6" }}
          />
        </div>
      ) : null}
    </Split>
  );
};

export default MarkdownEditor;
