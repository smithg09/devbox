import { sidebarTools } from "@/constants/sidebar";
import { moduleRegistry } from "@/constants/tools";
import { confirmDialog } from "@/utils/confirm";
import { openExternal } from "@/utils/openExternal";
import { settingsStore } from "@/utils/store";
import { Button, Switch, Text, TextInput } from "@mantine/core";
import { useLocalStorage } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { useState } from "react";
import { BsEye, BsEyeSlash, BsSearch } from "react-icons/bs";
import { useNavigate } from "react-router-dom";
import { APP_CONFIG } from "@/constants/app";
import classes from "./Settings.module.css";

export interface SidebarConfig {
  showDescription: boolean;
  showModules: boolean;
  hiddenTools: string[];
}

export const DEFAULT_SIDEBAR_CONFIG: SidebarConfig = {
  showDescription: false,
  showModules: true,
  hiddenTools: [],
};

export default function Settings() {
  const navigate = useNavigate();

  const [sidebarConfig, setSidebarConfig] = useLocalStorage<SidebarConfig>({
    key: "sidebarConfig",
    defaultValue: DEFAULT_SIDEBAR_CONFIG,
  });
  const [search, setSearch] = useState("");
  const { hiddenTools } = sidebarConfig;

  const toggleTool = (toolId: string) => {
    setSidebarConfig({
      ...sidebarConfig,
      hiddenTools: hiddenTools.includes(toolId)
        ? hiddenTools.filter(id => id !== toolId)
        : [...hiddenTools, toolId],
    });
  };

  const q = search.trim().toLowerCase();
  const filteredTools = sidebarTools.filter(
    tool => tool.text.toLowerCase().includes(q) || tool.description?.toLowerCase().includes(q)
  );
  const hiddenCount = sidebarTools.filter(tool => hiddenTools.includes(tool.id)).length;

  const resetEverything = async () => {
    const proceed = await confirmDialog(
      "This will reset any stored data and app settings. Continue?",
      {
        title: "Reset Devbox",
        kind: "warning",
        okLabel: "Reset",
        cancelLabel: "Cancel",
      }
    );
    if (!proceed) return;
    try {
      // Clear browser storage
      try {
        window.localStorage.clear();
      } catch (_e) {
        // ignore
      }
      try {
        window.sessionStorage.clear();
      } catch (_e) {
        // ignore
      }
      // Clear app settings store
      await settingsStore.resetToDefaults();
      notifications.show({ color: "green", message: "All settings have been reset." });
      // Reload so every screen starts from the fresh state
      setTimeout(() => {
        navigate("/");
        window.location.reload();
      }, 400);
    } catch (e) {
      console.error(e);
      notifications.show({ color: "red", message: "Failed to reset settings." });
    }
  };

  return (
    <div className={classes.page}>
      <h1 className={classes.title}>Settings</h1>

      <section className={classes.section}>
        <h2>Sidebar</h2>
        <div className={classes.rows}>
          <label className={classes.row} htmlFor="group-tools">
            <span>
              Group tools by type
              <small>Turn this off for one list you can drag into your own order.</small>
            </span>
            <Switch
              id="group-tools"
              checked={!!sidebarConfig.showModules}
              onChange={e =>
                setSidebarConfig({ ...sidebarConfig, showModules: e.currentTarget.checked })
              }
            />
          </label>
          <label className={classes.row} htmlFor="show-descriptions">
            <span>
              Show descriptions
              <small>Adds a line under each tool saying what it does.</small>
            </span>
            <Switch
              id="show-descriptions"
              checked={!!sidebarConfig.showDescription}
              onChange={e =>
                setSidebarConfig({ ...sidebarConfig, showDescription: e.currentTarget.checked })
              }
            />
          </label>
        </div>
      </section>

      <section className={classes.section}>
        <div className={classes.sectionHead}>
          <div>
            <h2>Tools</h2>
            <Text size="sm" c="dimmed">
              {hiddenCount === 0
                ? "Hide the ones you never open."
                : `${hiddenCount} hidden. Search still finds them.`}
            </Text>
          </div>
          <TextInput
            placeholder="Filter tools"
            aria-label="Filter tools"
            leftSection={<BsSearch size={13} />}
            value={search}
            onChange={e => setSearch(e.currentTarget.value)}
            size="xs"
            w={200}
          />
        </div>
        {filteredTools.length === 0 && (
          <Text size="sm" c="dimmed">
            No tool matches “{search}”.
          </Text>
        )}
        {Object.values(moduleRegistry).map(module => {
          const inModule = filteredTools.filter(tool => tool.module === module.id);
          if (inModule.length === 0) return null;
          return (
            <div key={module.id} className={classes.group}>
              <h3>{module.name}</h3>
              <div className={classes.tools}>
                {inModule.map(tool => {
                  const visible = !hiddenTools.includes(tool.id);
                  return (
                    <button
                      type="button"
                      key={tool.id}
                      className={classes.tool}
                      aria-pressed={visible}
                      aria-label={`Show ${tool.text} in the sidebar`}
                      title={tool.description}
                      onClick={() => toggleTool(tool.id)}
                    >
                      <span className={classes.toolIcon}>{tool.icon}</span>
                      <span className={classes.toolName}>{tool.text}</span>
                      {visible ? <BsEye /> : <BsEyeSlash />}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      <section className={classes.section}>
        <h2>Reset</h2>
        <div className={classes.rows}>
          <div className={classes.row}>
            <span>
              Start over
              <small>Clears saved data, feeds, history and every setting on this page.</small>
            </span>
            <Button variant="danger" size="xs" onClick={resetEverything}>
              Reset DevBox
            </Button>
          </div>
        </div>
      </section>

      <footer className={classes.footer}>
        <button type="button" onClick={() => openExternal(APP_CONFIG.PROJECT_URL)}>
          Source code
        </button>
        <button type="button" onClick={() => openExternal(`${APP_CONFIG.PROJECT_URL}/issues`)}>
          Report a problem
        </button>
      </footer>
    </div>
  );
}
