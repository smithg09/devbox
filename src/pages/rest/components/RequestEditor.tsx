import { KeyValueRows } from "@/components/KeyValueRows";
import { Pane } from "@/components/Pane";
import {
  NativeSelect,
  PasswordInput,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useState } from "react";
import classes from "../rest.module.css";
import { Auth, RequestTab } from "../types/rest";
import { active, urlWith } from "../utils/request";
import BodyEditor from "./BodyEditor";

type Props = { tab: RequestTab; set: (patch: Partial<RequestTab>) => void };
type Section = "params" | "headers" | "auth" | "body";

const named = (label: string, count: number) => (count ? `${label} ${count}` : label);

export default function RequestEditor({ tab, set }: Props) {
  const [section, setSection] = useState<Section>(tab.body.mode === "none" ? "params" : "body");

  return (
    <Pane
      label={
        <SegmentedControl
          size="xs"
          value={section}
          onChange={v => setSection(v as Section)}
          data={[
            { value: "params", label: named("Params", active(tab.params).length) },
            { value: "headers", label: named("Headers", active(tab.headers).length) },
            { value: "auth", label: "Auth" },
            { value: "body", label: "Body" },
          ]}
        />
      }
    >
      {section === "body" && (
        <BodyEditor method={tab.method} body={tab.body} onChange={body => set({ body })} />
      )}
      {section === "params" && (
        <div className={classes.padded}>
          <KeyValueRows
            grow
            rows={tab.params}
            onChange={params => set({ params, url: urlWith(tab.url, params) })}
          />
        </div>
      )}
      {section === "headers" && (
        <div className={classes.padded}>
          <KeyValueRows grow rows={tab.headers} onChange={headers => set({ headers })} />
        </div>
      )}
      {section === "auth" && <AuthEditor auth={tab.auth} onChange={auth => set({ auth })} />}
    </Pane>
  );
}

function AuthEditor({ auth, onChange }: { auth: Auth; onChange: (auth: Auth) => void }) {
  const set = (patch: Partial<Auth>) => onChange({ ...auth, ...patch });
  return (
    <Stack className={classes.padded} gap={14}>
      <NativeSelect
        label="Type"
        value={auth.mode}
        onChange={e => set({ mode: e.currentTarget.value as Auth["mode"] })}
        data={[
          { value: "none", label: "None" },
          { value: "bearer", label: "Bearer token" },
          { value: "basic", label: "Username and password" },
          { value: "key", label: "API key" },
        ]}
      />
      {auth.mode === "bearer" && (
        <PasswordInput
          label="Token"
          autoComplete="off"
          value={auth.token}
          onChange={e => set({ token: e.currentTarget.value })}
        />
      )}
      {auth.mode === "basic" && (
        <>
          <TextInput
            label="Username"
            autoComplete="off"
            value={auth.username}
            onChange={e => set({ username: e.currentTarget.value })}
          />
          <PasswordInput
            label="Password"
            autoComplete="off"
            value={auth.password}
            onChange={e => set({ password: e.currentTarget.value })}
          />
        </>
      )}
      {auth.mode === "key" && (
        <>
          <NativeSelect
            label="Send it in"
            value={auth.keyIn}
            onChange={e => set({ keyIn: e.currentTarget.value as Auth["keyIn"] })}
            data={[
              { value: "header", label: "A header" },
              { value: "query", label: "The query" },
            ]}
          />
          <TextInput
            label="Name"
            value={auth.keyName}
            onChange={e => set({ keyName: e.currentTarget.value })}
          />
          <PasswordInput
            label="Key"
            autoComplete="off"
            value={auth.keyValue}
            onChange={e => set({ keyValue: e.currentTarget.value })}
          />
        </>
      )}
      {auth.mode !== "none" && (
        <Text size="sm" c="dimmed">
          DevBox forgets this when you close it. Copying the request as curl includes it.
        </Text>
      )}
    </Stack>
  );
}
