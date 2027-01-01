import { Checkbox, NativeSelect, Stack, Textarea, TextInput } from "@mantine/core";
import { useState } from "react";
import { JsonSchema } from "../types";

type Args = Record<string, unknown>;

const typeOf = (schema: JsonSchema) =>
  Array.isArray(schema.type) ? schema.type.find(t => t !== "null") : schema.type;

/** Starts with what the server suggests. Optional fields without a suggestion stay out. */
export function startingArgs(schema?: JsonSchema): Args {
  const args: Args = {};
  for (const [name, field] of Object.entries(schema?.properties ?? {})) {
    const suggested = field.default ?? field.examples?.[0];
    if (suggested !== undefined) args[name] = suggested;
    else if (schema?.required?.includes(name)) {
      const type = typeOf(field);
      args[name] =
        field.enum?.[0] ??
        (type === "number" || type === "integer"
          ? 0
          : type === "boolean"
            ? false
            : type === "array"
              ? []
              : type === "object"
                ? startingArgs(field)
                : "");
    }
  }
  return args;
}

export function ArgumentsForm({
  schema,
  args,
  onChange,
}: {
  schema: JsonSchema;
  args: Args;
  onChange: (args: Args) => void;
}) {
  const set = (name: string, value: unknown) => {
    const next = { ...args };
    if (value === undefined) delete next[name];
    else next[name] = value;
    onChange(next);
  };
  return (
    <Stack gap={14}>
      {Object.entries(schema.properties ?? {}).map(([name, field]) => {
        const required = schema.required?.includes(name) ?? false;
        const type = typeOf(field);
        const value = args[name];
        const common = {
          label: field.title ?? name,
          description: field.description,
          withAsterisk: required,
        };
        if (field.enum) {
          const options = field.enum.map(String);
          return (
            <NativeSelect
              key={name}
              {...common}
              data={required ? options : [{ label: "Not set", value: "" }, ...options]}
              value={value === undefined ? "" : String(value)}
              onChange={e => {
                const picked = e.currentTarget.value;
                set(name, picked ? field.enum!.find(o => String(o) === picked) : undefined);
              }}
            />
          );
        }
        if (type === "boolean") {
          return (
            <Checkbox
              key={name}
              label={common.label}
              description={field.description}
              checked={Boolean(value)}
              onChange={e => set(name, e.currentTarget.checked)}
            />
          );
        }
        if (type === "number" || type === "integer") {
          return (
            <TextInput
              key={name}
              {...common}
              type="number"
              step={type === "integer" ? 1 : "any"}
              value={value === undefined ? "" : String(value)}
              onChange={e => {
                const typed = e.currentTarget.value;
                set(name, typed === "" ? undefined : Number(typed));
              }}
            />
          );
        }
        if (type === "string") {
          const text = value === undefined ? "" : String(value);
          return (
            <Textarea
              key={name}
              {...common}
              autosize
              minRows={1}
              maxRows={6}
              value={text}
              onChange={e => {
                const typed = e.currentTarget.value;
                set(name, typed === "" && !required ? undefined : typed);
              }}
            />
          );
        }
        return (
          <JsonField key={name} {...common} value={value} onChange={next => set(name, next)} />
        );
      })}
    </Stack>
  );
}

/** For lists and objects, which are quicker to write as JSON than to click together. */
function JsonField({
  value,
  onChange,
  ...common
}: {
  label: string;
  description?: string;
  withAsterisk: boolean;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const [draft, setDraft] = useState(() =>
    value === undefined ? "" : JSON.stringify(value, null, 2)
  );
  const [error, setError] = useState<string>();
  return (
    <Textarea
      {...common}
      autosize
      minRows={2}
      maxRows={10}
      placeholder="JSON"
      styles={{ input: { fontFamily: "var(--mono)" } }}
      value={draft}
      error={error}
      onChange={e => {
        const text = e.currentTarget.value;
        setDraft(text);
        try {
          onChange(text.trim() ? JSON.parse(text) : undefined);
          setError(undefined);
        } catch {
          setError("This isn't valid JSON yet, so the last valid value is used.");
        }
      }}
    />
  );
}
