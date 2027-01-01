import { Group, NativeSelect, PasswordInput, Text, TextInput } from "@mantine/core";
import classes from "../mcp.module.css";

export type AuthMode = "none" | "oauth" | "bearer" | "header";
export type Auth = {
  mode: AuthMode;
  token: string;
  headerName: string;
  headerValue: string;
  clientId: string;
  clientSecret: string;
  scope: string;
};

export const NO_AUTH: Auth = {
  mode: "none",
  token: "",
  headerName: "X-API-Key",
  headerValue: "",
  clientId: "",
  clientSecret: "",
  scope: "",
};

const HELP: Record<AuthMode, string> = {
  none: "For servers anyone can use.",
  oauth: "Opens the server's sign-in page in your browser. Most servers need no client ID.",
  bearer: "Sent as the Authorization header with every request.",
  header: "For servers that take a key in a header of their own.",
};

export function SignInPanel({ auth, onChange }: { auth: Auth; onChange: (auth: Auth) => void }) {
  const set = (patch: Partial<Auth>) => onChange({ ...auth, ...patch });
  return (
    <div className={classes.auth}>
      <Group gap={10} align="flex-end">
        <NativeSelect
          label="Sign-in"
          size="xs"
          w={170}
          value={auth.mode}
          onChange={e => set({ mode: e.currentTarget.value as AuthMode })}
          data={[
            { value: "none", label: "None" },
            { value: "oauth", label: "Browser sign-in" },
            { value: "bearer", label: "Bearer token" },
            { value: "header", label: "Custom header" },
          ]}
        />
        {auth.mode === "bearer" && (
          <PasswordInput
            label="Token"
            size="xs"
            flex={1}
            value={auth.token}
            onChange={e => set({ token: e.currentTarget.value })}
          />
        )}
        {auth.mode === "header" && (
          <>
            <TextInput
              label="Header"
              size="xs"
              w={170}
              value={auth.headerName}
              onChange={e => set({ headerName: e.currentTarget.value })}
            />
            <PasswordInput
              label="Value"
              size="xs"
              flex={1}
              value={auth.headerValue}
              onChange={e => set({ headerValue: e.currentTarget.value })}
            />
          </>
        )}
        {auth.mode === "oauth" && (
          <>
            <TextInput
              label="Client ID (optional)"
              size="xs"
              flex={1}
              miw={130}
              value={auth.clientId}
              onChange={e => set({ clientId: e.currentTarget.value })}
            />
            <PasswordInput
              label="Client secret (optional)"
              size="xs"
              flex={1}
              miw={130}
              value={auth.clientSecret}
              onChange={e => set({ clientSecret: e.currentTarget.value })}
            />
            <TextInput
              label="Scopes (optional)"
              size="xs"
              flex={1}
              miw={130}
              value={auth.scope}
              onChange={e => set({ scope: e.currentTarget.value })}
            />
          </>
        )}
      </Group>
      <Text size="xs" c="dimmed">
        {HELP[auth.mode]} DevBox forgets it when you close the app.
      </Text>
    </div>
  );
}
