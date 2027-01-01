import { KeyValueRows } from "@/components/KeyValueRows";
import { MonacoEditor } from "@/components/Monaco/Editor";
import { Empty } from "@/components/Pane";
import {
  ActionIcon,
  Button,
  FileButton,
  Group,
  NativeSelect,
  Text,
  TextInput,
} from "@mantine/core";
import { useState } from "react";
import { BsTrash } from "react-icons/bs";
import classes from "../rest.module.css";
import { BodyMode, FormFile, HttpMethod, RequestBody } from "../types/rest";

const MODES: { value: BodyMode; label: string }[] = [
  { value: "none", label: "No body" },
  { value: "json", label: "JSON" },
  { value: "form", label: "Form" },
  { value: "multipart", label: "Form with files" },
  { value: "xml", label: "XML" },
  { value: "text", label: "Plain text" },
];

type Props = { method: HttpMethod; body: RequestBody; onChange: (body: RequestBody) => void };

export default function BodyEditor({ method, body, onChange }: Props) {
  const [invalid, setInvalid] = useState(false);
  const { mode, files } = body;
  const set = (patch: Partial<RequestBody>) => {
    setInvalid(false);
    onChange({ ...body, ...patch });
  };
  const setFile = (id: string, patch: Partial<FormFile>) =>
    set({ files: files.map(f => (f.id === id ? { ...f, ...patch } : f)) });
  const addFile = (file: File | null) =>
    file && set({ files: [...files, { id: crypto.randomUUID(), field: "file", file }] });

  const format = () => {
    try {
      set({ text: JSON.stringify(JSON.parse(body.text), null, 2) });
    } catch {
      setInvalid(true);
    }
  };
  const ignored = mode !== "none" && (method === "GET" || method === "HEAD");

  return (
    <div className={classes.body}>
      <Group gap={10} p="10px 16px">
        <NativeSelect
          size="xs"
          aria-label="Body type"
          w={150}
          data={MODES}
          value={mode}
          onChange={e => set({ mode: e.currentTarget.value as BodyMode })}
        />
        {mode === "json" && (
          <Button size="xs" variant="subtle" onClick={format} disabled={!body.text.trim()}>
            Format JSON
          </Button>
        )}
        {(invalid || ignored) && (
          <Text size="sm" c={invalid ? "red.3" : "dimmed"} role="status">
            {invalid ? "This isn't valid JSON." : `${method} requests go out without a body.`}
          </Text>
        )}
      </Group>
      <div>
        {mode === "none" && <Empty>This request sends no body.</Empty>}
        {(mode === "json" || mode === "xml" || mode === "text") && (
          <MonacoEditor
            language={mode === "text" ? "plaintext" : mode}
            value={body.text}
            setValue={text => set({ text: text ?? "" })}
          />
        )}
        {(mode === "form" || mode === "multipart") && (
          <div className={classes.padded}>
            <KeyValueRows grow rows={body.fields} onChange={fields => set({ fields })} />
            {mode === "multipart" && (
              <div className={classes.files}>
                {files.map(f => (
                  <Group key={f.id} gap={8} wrap="nowrap">
                    <TextInput
                      size="xs"
                      aria-label="Field name"
                      w={120}
                      value={f.field}
                      onChange={e => setFile(f.id, { field: e.currentTarget.value })}
                    />
                    <span>{f.file?.name}</span>
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      aria-label={`Remove ${f.file?.name}`}
                      onClick={() => set({ files: files.filter(x => x.id !== f.id) })}
                    >
                      <BsTrash size={14} />
                    </ActionIcon>
                  </Group>
                ))}
                <FileButton onChange={addFile}>
                  {props => (
                    <Button size="xs" variant="light" {...props}>
                      Add a file
                    </Button>
                  )}
                </FileButton>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
