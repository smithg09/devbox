import { Split, Workspace } from "@/components/Pane";
import { useEffect, useRef, useState } from "react";
import AddressBar from "./components/AddressBar";
import RequestEditor from "./components/RequestEditor";
import ResponseViewer from "./components/ResponseViewer";
import TabStrip from "./components/TabStrip";
import { RequestTab } from "./types/rest";
import { newTab, sendRequest } from "./utils/request";

// Kept in memory, so another tool can be opened in between. Requests hold tokens, so none are saved.
const first = newTab({ url: "https://jsonplaceholder.typicode.com/posts/1" });
const kept = { tabs: [first], activeId: first.id, recent: [] as RequestTab[], stacked: false };

export default function Rest() {
  const [tabs, setTabs] = useState(kept.tabs);
  const [activeId, setActiveId] = useState(kept.activeId);
  const [recent, setRecent] = useState(kept.recent);
  const [stacked, setStacked] = useState(kept.stacked);
  const running = useRef(new Map<string, AbortController>());

  useEffect(() => {
    const idle = tabs.map(t => ({ ...t, sending: false }));
    Object.assign(kept, { tabs: idle, activeId, recent, stacked });
  }, [tabs, activeId, recent, stacked]);
  useEffect(() => () => running.current.forEach(c => c.abort()), []);

  const tab = tabs.find(t => t.id === activeId) ?? tabs[0];
  const update = (id: string, patch: Partial<RequestTab>) =>
    setTabs(prev => prev.map(t => (t.id === id ? { ...t, ...patch } : t)));
  const set = (patch: Partial<RequestTab>) => update(tab.id, patch);

  const open = (next: RequestTab) => {
    setTabs(prev => [...prev, next]);
    setActiveId(next.id);
  };
  const close = (id: string) => {
    running.current.get(id)?.abort();
    const at = tabs.findIndex(t => t.id === id);
    const left = tabs.filter(t => t.id !== id);
    const next = left.length ? left : [newTab()];
    setTabs(next);
    if (id === activeId || !left.length) setActiveId(next[Math.max(0, at - 1)].id);
  };

  const send = async () => {
    if (!tab.url.trim()) return;
    const { id } = tab;
    running.current.get(id)?.abort();
    const control = new AbortController();
    running.current.set(id, control);
    update(id, { sending: true });
    const same = (t: RequestTab) => t.method === tab.method && t.url === tab.url;
    setRecent(prev => [tab, ...prev.filter(t => !same(t))].slice(0, 20));
    let patch: Partial<RequestTab>;
    try {
      patch = { response: await sendRequest(tab, control.signal), error: undefined };
    } catch (e) {
      patch = { error: e instanceof Error ? e.message : String(e), response: undefined };
    }
    // A cancelled request leaves the last reply where it was.
    if (running.current.get(id) !== control) return;
    running.current.delete(id);
    update(id, control.signal.aborted ? { sending: false } : { ...patch, sending: false });
  };

  return (
    <Workspace>
      <TabStrip
        tabs={tabs}
        activeId={tab.id}
        recent={recent}
        stacked={stacked}
        onChange={setActiveId}
        onAdd={() => open(newTab())}
        onClose={close}
        onReopen={old =>
          open({ ...old, id: crypto.randomUUID(), response: undefined, error: undefined })
        }
        onToggleLayout={() => setStacked(v => !v)}
      />
      <AddressBar
        tab={tab}
        set={set}
        onSend={send}
        onCancel={() => running.current.get(tab.id)?.abort()}
      />
      <Split
        {...(stacked
          ? { rows: "minmax(0, 2fr) minmax(0, 3fr)" }
          : { columns: "minmax(0, 1fr) minmax(0, 1fr)" })}
      >
        <RequestEditor key={tab.id} tab={tab} set={set} />
        <ResponseViewer response={tab.response} error={tab.error} sending={tab.sending} />
      </Split>
    </Workspace>
  );
}
