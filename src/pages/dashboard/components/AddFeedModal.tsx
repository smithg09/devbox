import { Button, Group, Modal, Stack, TextInput } from "@mantine/core";
import { useState } from "react";

type AddFeedModalProps = {
  opened: boolean;
  onClose: () => void;
  onAdd: (url: string, label?: string) => void;
};

export default function AddFeedModal({ opened, onClose, onAdd }: AddFeedModalProps) {
  const [feedUrl, setFeedUrl] = useState("");
  const [feedLabel, setFeedLabel] = useState("");
  const [feedUrlError, setFeedUrlError] = useState<string | null>(null);

  function extractLabel(url: string): string | undefined {
    try {
      const u = new URL(url);
      const path = u.pathname.split("/").filter(Boolean);
      const last = path[path.length - 1] || u.hostname;
      return last.replace(/\.(rss|xml|atom)$/i, "");
    } catch (_) {
      return undefined;
    }
  }

  function validateFeedUrl(value: string): string | null {
    const trimmed = value.trim();
    if (!trimmed) return "Enter the feed address.";
    try {
      const u = new URL(trimmed);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return "The address must start with http or https.";
      }
      const pathPlusQuery = `${u.pathname}${u.search}`.toLowerCase();
      const looksLikeFeed =
        /\.(xml|rss|atom)(?:$|[?#])/i.test(pathPlusQuery) || /(feed|rss|atom)/i.test(pathPlusQuery);
      if (!looksLikeFeed) {
        return "That doesn't look like a feed. It usually ends in feed, rss or xml.";
      }
      return null;
    } catch (_err) {
      return "Enter a full address, such as https://example.com/feed.xml.";
    }
  }

  function handleAdd() {
    const url = feedUrl.trim();
    const validationError = validateFeedUrl(url);
    setFeedUrlError(validationError);
    if (validationError) return;
    let label = feedLabel.trim();
    if (!label) label = extractLabel(url) || "";
    onAdd(url, label || undefined);
    setFeedUrl("");
    setFeedLabel("");
    setFeedUrlError(null);
    onClose();
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Add a feed" centered>
      <Stack>
        <TextInput
          label="Feed address"
          placeholder="https://example.com/feed.xml"
          value={feedUrl}
          onChange={e => {
            const v = e.currentTarget.value;
            setFeedUrl(v);
            setFeedUrlError(v ? validateFeedUrl(v) : "Enter the feed address.");
          }}
          error={feedUrlError || undefined}
        />
        <TextInput
          label="Name (optional)"
          placeholder="Example blog"
          value={feedLabel}
          onChange={e => setFeedLabel(e.currentTarget.value)}
        />
        <Group justify="flex-end">
          <Button onClick={handleAdd} disabled={!!feedUrlError || !feedUrl.trim()}>
            Add feed
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
