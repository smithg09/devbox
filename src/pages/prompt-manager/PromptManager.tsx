import {
  Empty,
  LIST_COLUMNS,
  Pane,
  PaneText,
  PickList,
  PickRow,
  Split,
  textFacts,
  Workspace,
} from "@/components/Pane";
import { saveDataToFile } from "@/utils/functions";
import { MonacoEditor } from "@/components/Monaco/Editor";
import { settingsStore } from "@/utils/store";
import {
  ActionIcon,
  Button,
  Group,
  Modal,
  PasswordInput,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useEffect, useState } from "react";
import { BsDownload, BsKey, BsPlus, BsTrash } from "react-icons/bs";
import { TbVersions } from "react-icons/tb";

interface PromptVersion {
  id: string;
  name: string;
  tags: string;
  system: string;
  prompt: string;
  model: string;
  createdAt: number;
  lastRun?: number;
  lastOutput?: string;
}

const MODELS = [
  { label: "claude-sonnet-4-6", value: "claude-sonnet-4-6" },
  { label: "claude-opus-4-8", value: "claude-opus-4-8" },
  { label: "claude-haiku-4-5-20251001", value: "claude-haiku-4-5-20251001" },
  { label: "gpt-4o", value: "gpt-4o" },
  { label: "gpt-4o-mini", value: "gpt-4o-mini" },
];

const STORE_KEY = "promptVersions";

async function loadVersions(): Promise<PromptVersion[]> {
  const data = await settingsStore.get<PromptVersion[]>(STORE_KEY);
  return data ?? [];
}

async function saveVersions(versions: PromptVersion[]): Promise<void> {
  await settingsStore.update(STORE_KEY, versions);
}

function newVersion(): PromptVersion {
  return {
    id: Math.random().toString(36).slice(2),
    name: "Untitled prompt",
    tags: "",
    system: "You are a helpful assistant.",
    prompt: "Hello! Tell me something interesting.",
    model: "claude-sonnet-4-6",
    createdAt: Date.now(),
  };
}

export default function PromptManager() {
  const [versions, setVersions] = useState<PromptVersion[]>([]);
  const [selected, setSelected] = useState<PromptVersion | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [running, setRunning] = useState(false);
  const [showApiModal, setShowApiModal] = useState(false);

  useEffect(() => {
    loadVersions().then(v => {
      setVersions(v);
      if (v.length > 0) setSelected(v[0]);
    });
    settingsStore.get<string>("promptApiKey").then(k => setHasStoredKey(!!k));
  }, []);

  const persist = async (updated: PromptVersion[]) => {
    setVersions(updated);
    await saveVersions(updated);
  };

  const addVersion = async () => {
    const v = newVersion();
    const updated = [v, ...versions];
    await persist(updated);
    setSelected(v);
  };

  const updateSelected = async (patch: Partial<PromptVersion>) => {
    if (!selected) return;
    const updated = versions.map(v => (v.id === selected.id ? { ...v, ...patch } : v));
    const patched = { ...selected, ...patch };
    setSelected(patched);
    await persist(updated);
  };

  const deleteVersion = async (id: string) => {
    const updated = versions.filter(v => v.id !== id);
    await persist(updated);
    setSelected(updated[0] ?? null);
  };

  const run = async () => {
    if (!selected) return;
    const key = apiKey || (await settingsStore.get<string>("promptApiKey")) || "";
    if (!key) {
      setApiKey("");
      setShowApiModal(true);
      return;
    }
    setRunning(true);
    try {
      const isAnthropic = selected.model.startsWith("claude");
      let output = "";
      if (isAnthropic) {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            model: selected.model,
            max_tokens: 1024,
            system: selected.system,
            messages: [{ role: "user", content: selected.prompt }],
          }),
        });
        const json = await res.json();
        output = json?.content?.[0]?.text ?? JSON.stringify(json, null, 2);
      } else {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
          body: JSON.stringify({
            model: selected.model,
            messages: [
              { role: "system", content: selected.system },
              { role: "user", content: selected.prompt },
            ],
          }),
        });
        const json = await res.json();
        output = json?.choices?.[0]?.message?.content ?? JSON.stringify(json, null, 2);
      }
      await updateSelected({ lastRun: Date.now(), lastOutput: output });
    } catch (e: any) {
      await updateSelected({ lastOutput: `Error: ${e?.message}` });
    } finally {
      setRunning(false);
    }
  };

  const exportAll = async () => {
    await saveDataToFile(JSON.stringify(versions, null, 2), "Export Prompts", [
      { name: "JSON File", extensions: ["json"] },
    ]);
  };

  const openApiModal = async () => {
    const stored = await settingsStore.get<string>("promptApiKey");
    setApiKey(stored ?? "");
    setShowApiModal(true);
  };

  const saveApiKey = async () => {
    await settingsStore.update("promptApiKey", apiKey);
    setHasStoredKey(!!apiKey);
    setShowApiModal(false);
    run();
  };

  return (
    <>
      <Workspace>
        <Split columns={LIST_COLUMNS}>
          <Pane
            label="Versions"
            action={
              <Button
                size="xs"
                variant={selected ? "light" : "filled"}
                leftSection={<BsPlus size={16} />}
                onClick={addVersion}
              >
                New version
              </Button>
            }
            footer={`${versions.length} saved on this device`}
          >
            {versions.length === 0 ? (
              <Empty icon={<TbVersions />}>
                Save each rewrite of a prompt as a version, then run them to compare.
              </Empty>
            ) : (
              <PickList>
                {versions.map(v => (
                  <PickRow
                    key={v.id}
                    selected={selected?.id === v.id}
                    onClick={() => setSelected(v)}
                    action={
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="red"
                        aria-label={`Delete ${v.name}`}
                        onClick={() => deleteVersion(v.id)}
                      >
                        <BsTrash size={13} />
                      </ActionIcon>
                    }
                  >
                    <Text size="sm" fw={560} truncate>
                      {v.name}
                    </Text>
                    <Text size="xs" c="dimmed" truncate>
                      {v.model}
                      {v.lastRun && `, ran ${new Date(v.lastRun).toLocaleDateString()}`}
                    </Text>
                  </PickRow>
                ))}
              </PickList>
            )}
          </Pane>

          {selected ? (
            <Split
              rows={
                selected.lastOutput
                  ? "auto minmax(0, 1fr) minmax(0, 2fr) minmax(0, 2fr)"
                  : "auto minmax(0, 1fr) minmax(0, 2fr)"
              }
            >
              <Group gap={8} p="10px 12px">
                <TextInput
                  aria-label="Version name"
                  value={selected.name}
                  onChange={e => updateSelected({ name: e.currentTarget.value })}
                  size="xs"
                  style={{ flex: 2, minWidth: 120 }}
                  placeholder="Version name"
                />
                <TextInput
                  aria-label="Tags"
                  value={selected.tags}
                  onChange={e => updateSelected({ tags: e.currentTarget.value })}
                  size="xs"
                  style={{ flex: 1, minWidth: 90 }}
                  placeholder="Tags"
                />
                <Select
                  aria-label="Model"
                  data={MODELS}
                  value={selected.model}
                  onChange={v => updateSelected({ model: v ?? selected.model })}
                  size="xs"
                  w={190}
                />
                <Button size="xs" loading={running} onClick={run}>
                  Run prompt
                </Button>
              </Group>
              <Pane label="System prompt">
                <MonacoEditor
                  language="markdown"
                  value={selected.system}
                  setValue={v => updateSelected({ system: v || "" })}
                />
              </Pane>
              <Pane label="User prompt" footer={textFacts(selected.prompt)}>
                <MonacoEditor
                  language="markdown"
                  value={selected.prompt}
                  setValue={v => updateSelected({ prompt: v || "" })}
                />
              </Pane>
              {selected.lastOutput && (
                <Pane
                  label="Last output"
                  footer={selected.lastRun && new Date(selected.lastRun).toLocaleString()}
                >
                  <PaneText aria-label="Last output" readOnly value={selected.lastOutput} />
                </Pane>
              )}
            </Split>
          ) : (
            <Empty>Create a version or choose one from the list.</Empty>
          )}
        </Split>
        <Group justify="flex-end" gap={4}>
          <Button
            size="xs"
            variant="subtle"
            leftSection={<BsKey size={14} />}
            onClick={openApiModal}
          >
            {hasStoredKey ? "Change API key" : "Add API key"}
          </Button>
          <Button
            size="xs"
            variant="subtle"
            leftSection={<BsDownload size={13} />}
            disabled={!versions.length}
            onClick={exportAll}
          >
            Export versions
          </Button>
        </Group>
      </Workspace>

      <Modal
        opened={showApiModal}
        onClose={() => setShowApiModal(false)}
        title={hasStoredKey ? "Change API key" : "Add an API key"}
        size="sm"
      >
        <Stack gap="md">
          <PasswordInput
            label="Anthropic or OpenAI key"
            description="Kept on this device. Sent only to the provider when you run a prompt."
            value={apiKey}
            onChange={e => setApiKey(e.currentTarget.value)}
            placeholder="sk-ant-… or sk-…"
            data-autofocus
          />
          <Group justify="flex-end" gap={8}>
            <Button variant="subtle" onClick={() => setShowApiModal(false)}>
              Cancel
            </Button>
            <Button onClick={saveApiKey}>Save and run</Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
