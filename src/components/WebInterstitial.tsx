import { APP_CONFIG } from "@/constants/app";
import { isTauri } from "@/utils/isTauri";
import { Button, Checkbox, Group, Modal, Stack, Text } from "@mantine/core";
import { useEffect, useState } from "react";

const STORAGE_KEY = "devbox_web_warning_dismissed";
const STORAGE_KEY_DONT_SHOW = STORAGE_KEY + "_dont_show";
const QUIET_FOR = 15 * 24 * 60 * 60 * 1000;

/** On the web, points to the desktop app once, then stays quiet for 15 days. */
export const WebInterstitial = () => {
  const [opened, setOpened] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const smallScreen = window.innerWidth <= 720;

  useEffect(() => {
    if (isTauri()) return;
    try {
      if (localStorage.getItem(STORAGE_KEY_DONT_SHOW)) return;
      const dismissed = localStorage.getItem(STORAGE_KEY);
      if (dismissed && Date.now() - new Date(dismissed).getTime() < QUIET_FOR) return;
    } catch {
      // Storage is blocked, so show it.
    }
    const timer = setTimeout(() => setOpened(true), 300);
    return () => clearTimeout(timer);
  }, []);

  const close = () => {
    try {
      localStorage.setItem(STORAGE_KEY, new Date().toISOString());
      if (dontShowAgain) localStorage.setItem(STORAGE_KEY_DONT_SHOW, "1");
    } catch {
      // Storage is blocked. It will show again next time.
    }
    setOpened(false);
  };

  if (isTauri()) return null;

  return (
    <Modal
      opened={opened}
      onClose={close}
      title={smallScreen ? "DevBox needs a wider screen" : "DevBox also runs on your desktop"}
      centered
      size={560}
    >
      <Stack gap="lg">
        <Text size="sm" lh={1.6}>
          {smallScreen
            ? "The tools are laid out for a computer. You can carry on here, but some of them will be cramped."
            : "The desktop app works offline, opens and saves your files directly, and includes the tools a browser can't run, such as Webhook Inspector."}
        </Text>
        <Group justify="space-between">
          <Checkbox
            size="xs"
            checked={dontShowAgain}
            onChange={e => setDontShowAgain(e.currentTarget.checked)}
            label="Don't show this again"
          />
          <Group gap={8}>
            <Button variant="subtle" onClick={close}>
              Stay on the web
            </Button>
            <Button
              component="a"
              href={`${APP_CONFIG.RELEASES_URL}/latest`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={close}
            >
              Download app
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
};
