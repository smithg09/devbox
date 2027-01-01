import {
  Empty,
  Pane,
  PaneText,
  SETTINGS_COLUMNS,
  Split,
  textFacts,
  Workspace,
} from "@/components/Pane";
import { CopyButton } from "@/components/CopyButton";
import { SegmentedControl, Button } from "@mantine/core";
import { saveDataToFile } from "@/utils/functions";
import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { BsDownload, BsFiletypeDoc } from "react-icons/bs";

interface PageMeta {
  url: string;
  title: string;
  description: string;
  content: string;
}

function buildLlmsTxt(pages: PageMeta[]): string {
  const lines: string[] = [];
  if (pages.length > 0) {
    const first = pages[0];
    lines.push(`# ${first.title || new URL(first.url).hostname}`);
    if (first.description) lines.push(`\n> ${first.description}`);
    lines.push("");
  }
  lines.push("## Pages");
  lines.push("");
  for (const p of pages) {
    lines.push(`- [${p.title || p.url}](${p.url})${p.description ? `: ${p.description}` : ""}`);
  }
  return lines.join("\n");
}

function buildLlmsFullTxt(pages: PageMeta[]): string {
  const lines: string[] = [];
  for (const p of pages) {
    lines.push(`# ${p.title || p.url}`);
    lines.push(`URL: ${p.url}`);
    if (p.description) lines.push(`Description: ${p.description}`);
    lines.push("");
    lines.push(p.content || "(no content extracted)");
    lines.push("\n---\n");
  }
  return lines.join("\n");
}

function buildFromContent(raw: string): { llms: string; full: string } {
  const sections = raw
    .split(/\n#{1,3} /)
    .map(s => s.trim())
    .filter(Boolean);
  const llmsLines = ["# Document", "", "## Sections", ""];
  for (const s of sections) {
    const firstLine = s.split("\n")[0].trim();
    llmsLines.push(`- ${firstLine}`);
  }
  const fullLines = ["# Full Document", "", raw];
  return { llms: llmsLines.join("\n"), full: fullLines.join("\n") };
}

async function fetchPageMeta(url: string): Promise<PageMeta> {
  try {
    const html = await invoke<string>("fetch_url", { url });
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const title = doc.querySelector("title")?.textContent?.trim() ?? url;
    const description =
      doc.querySelector('meta[name="description"]')?.getAttribute("content")?.trim() ??
      doc.querySelector('meta[property="og:description"]')?.getAttribute("content")?.trim() ??
      "";
    const content = doc.body?.innerText?.slice(0, 4000) ?? "";
    return { url, title, description, content };
  } catch {
    return { url, title: url, description: "(fetch failed)", content: "" };
  }
}

export default function LlmsTxt() {
  const [inputTab, setInputTab] = useState<string>("urls");
  const [urlsText, setUrlsText] = useState(
    "https://example.com\nhttps://example.com/docs\nhttps://example.com/api"
  );
  const [rawContent, setRawContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [llmsTxt, setLlmsTxt] = useState("");
  const [llmsFullTxt, setLlmsFullTxt] = useState("");
  const [outputTab, setOutputTab] = useState("llms");

  const generate = async () => {
    setLoading(true);
    try {
      if (inputTab === "urls") {
        const urls = urlsText
          .split("\n")
          .map(u => u.trim())
          .filter(u => u.startsWith("http"));
        const pages = await Promise.all(urls.map(fetchPageMeta));
        setLlmsTxt(buildLlmsTxt(pages));
        setLlmsFullTxt(buildLlmsFullTxt(pages));
      } else {
        const { llms, full } = buildFromContent(rawContent);
        setLlmsTxt(llms);
        setLlmsFullTxt(full);
      }
    } finally {
      setLoading(false);
    }
  };

  const download = async (content: string, filename: string) => {
    const ext = filename.split(".").pop() || "txt";
    await saveDataToFile(content, `Save ${filename}`, [{ name: "Text File", extensions: [ext] }]);
  };

  const activeOutput = outputTab === "llms" ? llmsTxt : llmsFullTxt;
  const activeFilename = outputTab === "llms" ? "llms.txt" : "llms-full.txt";

  return (
    <Workspace>
      <Split columns={SETTINGS_COLUMNS}>
        <Pane
          label={
            <SegmentedControl
              size="xs"
              value={inputTab}
              onChange={setInputTab}
              data={[
                { label: "From URLs", value: "urls" },
                { label: "From text", value: "content" },
              ]}
            />
          }
          action={
            <Button size="xs" loading={loading} onClick={generate}>
              Generate files
            </Button>
          }
          footer={
            inputTab === "urls"
              ? "One URL per line. For a large site, paste its text instead."
              : textFacts(rawContent)
          }
        >
          {inputTab === "urls" ? (
            <PaneText
              aria-label="Page URLs"
              value={urlsText}
              onChange={e => setUrlsText(e.currentTarget.value)}
              placeholder={"https://example.com\nhttps://example.com/docs"}
            />
          ) : (
            <PaneText
              aria-label="Site text"
              value={rawContent}
              onChange={e => setRawContent(e.currentTarget.value)}
              placeholder="Paste documentation, a README or page text"
            />
          )}
        </Pane>
        <Pane
          label={
            <SegmentedControl
              size="xs"
              value={outputTab}
              onChange={setOutputTab}
              data={[
                { label: "llms.txt", value: "llms" },
                { label: "llms-full.txt", value: "full" },
              ]}
            />
          }
          action={
            activeOutput ? (
              <>
                <CopyButton
                  value={activeOutput}
                  variant="subtle"
                  fullWidth={false}
                  label="Copy file"
                />
                <Button
                  size="xs"
                  variant="light"
                  leftSection={<BsDownload size={13} />}
                  onClick={() => download(activeOutput, activeFilename)}
                >
                  Download file
                </Button>
              </>
            ) : undefined
          }
          footer={activeOutput ? textFacts(activeOutput) : undefined}
        >
          {activeOutput ? (
            <PaneText aria-label={activeFilename} readOnly value={activeOutput} />
          ) : (
            <Empty icon={<BsFiletypeDoc />}>
              llms.txt tells AI tools what is on a site. Add URLs or text, then generate both files.
            </Empty>
          )}
        </Pane>
      </Split>
    </Workspace>
  );
}
