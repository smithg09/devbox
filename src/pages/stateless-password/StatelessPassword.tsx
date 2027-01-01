import {
  Empty,
  Pane,
  PickList,
  PickRow,
  SETTINGS_COLUMNS,
  Split,
  Workspace,
} from "@/components/Pane";
import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  Input,
  NumberInput,
  PasswordInput,
  Text,
  TextInput,
} from "@mantine/core";
import { BsShieldLock, BsTrash } from "react-icons/bs";
import { CopyButton } from "@/components/CopyButton";
import { settingsStore } from "@/utils/store";
import { useDebouncedValue } from "@mantine/hooks";
import { generatePassword } from "lesspass";
import { useCallback, useEffect, useState } from "react";

export type StatelessPassEntries = {
  site: string;
  login: string;
  version: number;
  length: number;
  options: {
    upper: boolean;
    lower: boolean;
    digits: boolean;
    symbols: boolean;
  };
}[];

export default function StatelessPassword() {
  const [master, setMaster] = useState("");
  const [site, setSite] = useState("");
  const [login, setLogin] = useState("");
  const [version, setVersion] = useState(1);
  const [length, setLength] = useState(16);
  // Options
  const [options, setOptions] = useState({
    upper: true,
    lower: true,
    digits: true,
    symbols: false,
  });

  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<StatelessPassEntries>([]);

  const [debouncedMaster] = useDebouncedValue(master, 300);
  const [debouncedSite] = useDebouncedValue(site, 300);
  const [debouncedLogin] = useDebouncedValue(login, 300);
  const [debouncedLength] = useDebouncedValue(length, 300);

  useEffect(() => {
    (async () => {
      const entries = (await settingsStore.get("statelessPasswords")) as StatelessPassEntries;
      if (entries) {
        setEntries(entries ?? []);
      }
    })();
  }, []);

  const saveEntry = useCallback(() => {
    if (!site || !login) return;
    setEntries(prev => {
      const filtered = prev.filter(e => !(e.site === site && e.login === login));
      const update = [
        {
          site: site,
          login: login,
          version,
          length: debouncedLength,
          options: options,
        },
        ...filtered,
      ].slice(0, 50);

      settingsStore.update("statelessPasswords", update);
      return update;
    });
  }, [site, login, version]);

  const deleteEntry = useCallback((entry: { site: string; login: string; version: number }) => {
    setEntries(prev => {
      const filtered = prev.filter(
        e => !(e.site === entry.site && e.login === entry.login && e.version === entry.version)
      );

      settingsStore.update("statelessPasswords", filtered);
      return filtered;
    });
  }, []);

  const generateStatelessPass = useCallback(async () => {
    setError(null);
    if (!debouncedMaster || !debouncedSite || !debouncedLogin) {
      setGeneratedPassword(null);
      return;
    }
    if (!(options.upper || options.lower || options.digits || options.symbols)) {
      setError("Select at least one character class");
      return;
    }
    try {
      const opts: any = {
        length: debouncedLength,
        counter: version,
        lowercase: options.lower,
        uppercase: options.upper,
        digits: options.digits,
        symbols: options.symbols,
      };

      const password: string = await generatePassword(
        {
          site: debouncedSite,
          login: debouncedLogin,
          ...opts,
        },
        debouncedMaster
      );
      setGeneratedPassword(password);
    } catch (e: any) {
      setError(e?.message || "Failed to generate password");
    }
  }, [
    debouncedMaster,
    debouncedSite,
    debouncedLogin,
    version,
    debouncedLength,
    options,
    length,
    saveEntry,
  ]);

  useEffect(() => {
    generateStatelessPass();
  }, [generateStatelessPass]);

  return (
    <Workspace>
      <Split columns={SETTINGS_COLUMNS}>
        <Pane label="Your details" padded>
          <TextInput
            label="Site"
            value={site}
            onChange={e => setSite(e.currentTarget.value)}
            placeholder="example.com"
          />
          <TextInput
            label="Login"
            value={login}
            onChange={e => setLogin(e.currentTarget.value)}
            placeholder="user@example.com"
          />
          <PasswordInput
            label="Main password"
            value={master}
            onChange={e => setMaster(e.currentTarget.value)}
            autoComplete="off"
            description="Never stored. You need it every time."
            inputWrapperOrder={["label", "input", "description"]}
          />
          <Group grow>
            <NumberInput
              label="Length"
              value={length}
              min={6}
              max={64}
              onChange={val => setLength(Number(val) || 16)}
            />
            <NumberInput
              label="Version"
              value={version}
              min={1}
              max={99}
              onChange={val => setVersion(Number(val) || 1)}
            />
          </Group>
          <Input.Wrapper label="Characters" error={error}>
            <Group gap="md" mt={4}>
              {(
                [
                  ["upper", "A-Z"],
                  ["lower", "a-z"],
                  ["digits", "0-9"],
                  ["symbols", "Symbols"],
                ] as const
              ).map(([key, label]) => (
                <Checkbox
                  key={key}
                  size="xs"
                  label={label}
                  checked={options[key]}
                  onChange={e => setOptions({ ...options, [key]: e.currentTarget.checked })}
                />
              ))}
            </Group>
          </Input.Wrapper>
        </Pane>
        <Split rows="auto minmax(0, 1fr)">
          <Pane
            label="Site password"
            padded
            action={
              generatedPassword ? (
                <>
                  <Button size="xs" variant="light" onClick={saveEntry}>
                    Save settings
                  </Button>
                  <CopyButton fullWidth={false} value={generatedPassword} label="Copy password" />
                </>
              ) : undefined
            }
          >
            {generatedPassword ? (
              <>
                <Text
                  ff="var(--mono)"
                  fz={24}
                  fw={600}
                  lh={1.35}
                  style={{ overflowWrap: "anywhere" }}
                >
                  {generatedPassword}
                </Text>
                <Text size="sm" c="dimmed" maw="60ch">
                  The same details always give this password. Raise the version to get a new one.
                </Text>
              </>
            ) : (
              <Empty icon={<BsShieldLock />}>
                Fill in the site, login and main password. DevBox works out the same site password
                every time, so there is nothing to sync.
              </Empty>
            )}
          </Pane>
          <Pane label="Saved settings" footer="Passwords are not saved, only what makes them.">
            {entries.length === 0 ? (
              <Empty>Save a site&apos;s settings to fill them in next time.</Empty>
            ) : (
              <PickList>
                {entries.map((entry, idx) => (
                  <PickRow
                    key={entry.site + entry.login + entry.version + idx}
                    selected={
                      entry.site === site && entry.login === login && entry.version === version
                    }
                    onClick={() => {
                      setSite(entry.site);
                      setLogin(entry.login);
                      setVersion(entry.version);
                      setLength(entry.length);
                      setOptions(entry.options);
                    }}
                    action={
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Remove ${entry.site}`}
                        onClick={() => deleteEntry(entry)}
                      >
                        <BsTrash size={14} />
                      </ActionIcon>
                    }
                  >
                    <Text size="sm" fw={560}>
                      {entry.site}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {entry.login}, {entry.length} characters, version {entry.version}
                    </Text>
                  </PickRow>
                ))}
              </PickList>
            )}
          </Pane>
        </Split>
      </Split>
    </Workspace>
  );
}
