import { CopyButton } from "@/components/CopyButton";
import { MonacoEditor } from "@/components/Monaco/Editor";
import { Empty, Pane, Split, Workspace } from "@/components/Pane";
import { Start, StartBox } from "@/components/Start";
import { receive } from "@/utils/handoff";
import { Button, Group, NativeSelect, SegmentedControl, Text, TextInput } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import classes from "./dns.module.css";
import {
  DnsReply,
  group,
  lookUp,
  problem,
  readName,
  Resolver,
  RESOLVERS,
  timeLeft,
  TypeName,
  TYPES,
} from "./lookup";

type Result = { asked: string; resolver: Resolver; replies: { type: TypeName; reply: DnsReply }[] };

export default function DnsLookup() {
  const [domain, setDomain] = useState(() => receive("/dns") ?? "");
  const [resolver, setResolver] = useState<Resolver>("Google");
  const [result, setResult] = useState<Result | null>(null);
  const [only, setOnly] = useState<TypeName | "all">("all");
  const [view, setView] = useState("records");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const query = async (text = domain, from = resolver) => {
    if (!text.trim()) return;
    const turn = ++latest.current;
    setError("");
    let wanted;
    try {
      wanted = readName(text);
    } catch {
      setError("This isn't a domain name. Try something like wikipedia.org.");
      return;
    }
    setLoading(true);
    try {
      const replies = await lookUp(wanted.name, wanted.types, from);
      if (turn !== latest.current) return;
      setResult({ asked: text.trim(), resolver: from, replies });
      setOnly("all");
    } catch (e) {
      if (turn !== latest.current) return;
      const offline = e instanceof TypeError;
      setError(offline ? `DevBox couldn't reach ${from}. Check your connection.` : String(e));
    } finally {
      if (turn === latest.current) setLoading(false);
    }
  };

  // Came from the dashboard with a name already filled in.
  useEffect(() => {
    if (domain) query();
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    query();
  };

  const field = (size: "md" | "sm") => (
    <TextInput
      aria-label="Domain or IP address"
      placeholder="wikipedia.org"
      size={size}
      value={domain}
      spellCheck={false}
      autoCapitalize="off"
      onChange={e => setDomain(e.currentTarget.value)}
      style={{ flex: 1 }}
      styles={{ input: { fontFamily: "var(--mono)" } }}
    />
  );
  const choice = (size: "md" | "sm") => (
    <NativeSelect
      aria-label="Resolver"
      size={size}
      value={resolver}
      onChange={e => {
        const next = e.currentTarget.value as Resolver;
        setResolver(next);
        if (result) query(domain, next);
      }}
      data={Object.keys(RESOLVERS)}
      w={136}
    />
  );
  const failed = error && (
    <Text size="sm" c="red.3" role="alert">
      {error}
    </Text>
  );

  if (!result) {
    return (
      <Workspace>
        <Split columns="minmax(0, 1fr)">
          <Start text="Get its addresses, mail servers, name servers and text records in one go. An IP address gives you its host name.">
            <form onSubmit={submit}>
              <StartBox>
                <Group gap={8} p={12} wrap="nowrap">
                  {field("md")}
                  {choice("md")}
                  <Button size="md" type="submit" loading={loading} disabled={!domain.trim()}>
                    Look up
                  </Button>
                </Group>
              </StartBox>
            </form>
            <Group gap={4} mt={14} mih={30}>
              {failed || (
                <>
                  <Text size="sm" c="dark.0">
                    Try
                  </Text>
                  {["wikipedia.org", "www.github.com", "1.1.1.1"].map(name => (
                    <Button
                      key={name}
                      size="xs"
                      variant="subtle"
                      onClick={() => {
                        setDomain(name);
                        query(name);
                      }}
                    >
                      {name}
                    </Button>
                  ))}
                </>
              )}
            </Group>
          </Start>
        </Split>
      </Workspace>
    );
  }

  const groups = group(result.replies.map(r => r.reply));
  const shown = groups.filter(g => only === "all" || g.type === only);
  const worst = result.replies.find(r => r.reply.Status)?.reply ?? result.replies[0].reply;
  const signed = result.replies.some(r => r.reply.AD);
  const count = groups.reduce((n, g) => n + g.records.length, 0);

  return (
    <Workspace>
      <Group component="form" gap={8} wrap="nowrap" onSubmit={submit}>
        {field("sm")}
        {choice("sm")}
        <Button type="submit" loading={loading}>
          Look up
        </Button>
      </Group>
      {failed}
      <Split columns="minmax(0, 1fr)">
        <Pane
          label={
            <SegmentedControl
              size="xs"
              value={view}
              onChange={setView}
              data={[
                { value: "records", label: "Records" },
                { value: "raw", label: "Raw JSON" },
              ]}
            />
          }
          action={
            view === "records" &&
            groups.length > 1 && (
              <div className={classes.types} role="group" aria-label="Record types">
                {(["all", ...groups.map(g => g.type)] as const).map(type => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={only === type}
                    onClick={() => setOnly(type)}
                  >
                    {type === "all" ? "All" : type}
                  </button>
                ))}
              </div>
            )
          }
          footer={[
            `${count} ${count === 1 ? "record" : "records"} from ${result.resolver}`,
            signed ? "signed with DNSSEC" : "not signed with DNSSEC",
          ].join(", ")}
        >
          {view === "raw" ? (
            <MonacoEditor
              language="json"
              value={JSON.stringify(
                Object.fromEntries(result.replies.map(r => [r.type, r.reply])),
                null,
                2
              )}
              extraOptions={{ readOnly: true }}
            />
          ) : shown.length ? (
            <div className={classes.records}>
              {shown.map(({ type, records }) => (
                <section key={type}>
                  <h2>
                    {type}
                    <span>{TYPES[type].text}</span>
                  </h2>
                  <ul>
                    {records.map(r => (
                      <li key={`${r.name}${r.data}`}>
                        <div>
                          {r.data}
                          {r.name.replace(/\.$/, "") !== result.asked && type !== "PTR" && (
                            <small>{r.name.replace(/\.$/, "")}</small>
                          )}
                        </div>
                        <span title={`Kept for ${r.TTL} seconds`}>{timeLeft(r.TTL)}</span>
                        <CopyButton
                          value={r.data}
                          variant="subtle"
                          fullWidth={false}
                          label="Copy"
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <Empty>{problem(worst, result.asked)}</Empty>
          )}
        </Pane>
      </Split>
    </Workspace>
  );
}
