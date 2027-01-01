import "@mantine/dropzone/styles.css";
import "@mantine/spotlight/styles.css";
import classes from "./App.module.css";

import { Box, Stack } from "@mantine/core";
import { Spotlight } from "@mantine/spotlight";
import { WebInterstitial } from "./components/WebInterstitial";
import { loader as monacoLoader } from "@monaco-editor/react";
import cx from "clsx";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ImperativePanelHandle,
  Panel,
  PanelGroup,
  PanelResizeHandle,
} from "react-resizable-panels";
import { useLocation, useNavigate } from "react-router-dom";

import { BsSearch } from "react-icons/bs";
import { AppRoutes } from "./components/AppRoutes";
import { Light } from "./components/Light";
import { Sidebar } from "./components/Sidebar";
import { APP_CONFIG } from "./constants/app";
import { sidebarTools } from "./constants/sidebar";
import { tools } from "./constants/tools";
import { useAnalytics } from "./hooks/useAnalytics";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useRouteTransition } from "./hooks/useRouteAnim";
import { insertTauriDragRegion } from "./utils/dragRegion";
import { settingsStore } from "./utils/store";

const PANEL_CONFIG = APP_CONFIG.PANEL;

function App() {
  const location = useLocation();
  const navigate = useNavigate();

  // Analytics Tracker
  useAnalytics();

  // Route transition animation state
  const { animation, routeLocation, setRouteAnimation } = useRouteTransition();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const panelRef = useRef<ImperativePanelHandle>(null);

  useKeyboardShortcuts();

  const handlePanelCollapse = useCallback(() => {
    setSidebarCollapsed(true);
  }, []);

  const handlePanelExpand = useCallback(() => {
    setSidebarCollapsed(false);
  }, []);

  const spotlightActions = useMemo(
    () =>
      sidebarTools.map(tool => ({
        id: tool.to,
        label: tool.text,
        description: tool.description,
        onClick: () => navigate(tool.to),
        leftSection: <span className={classes.spotlightIcon}>{tool.icon}</span>,
      })),
    [navigate]
  );

  useEffect(() => {
    async function init() {
      const update = await check();
      if (update) {
        console.log(`found update ${update.version} from ${update.date} with notes ${update.body}`);
        let downloaded = 0;
        let contentLength = 0;
        await update.downloadAndInstall(event => {
          switch (event.event) {
            case "Started":
              contentLength = event.data.contentLength || 0;
              console.log(`started downloading ${event.data.contentLength} bytes`);
              break;
            case "Progress":
              downloaded += event.data.chunkLength;
              console.log(`downloaded ${downloaded} from ${contentLength}`);
              break;
            case "Finished":
              console.log("download finished");
              break;
          }
        });

        console.log("update installed");
        await relaunch();
      }
    }

    init();
  }, []);
  useEffect(() => {
    // This is necessary for Tauri to allow dragging the window
    insertTauriDragRegion();

    // Monaco loader setup for production builds
    if (process.env.NODE_ENV === "production") {
      // A full address, because the desktop app's workers can't resolve a path on its own.
      monacoLoader.config({ paths: { vs: `${window.location.origin}/vs` } });
    }

    if (panelRef.current) {
      panelRef.current.resize(PANEL_CONFIG.sidebar.maxSize);
    }
  }, []);

  // Track recent tools usage on route change
  useEffect(() => {
    const currentPath = location.pathname;
    if (currentPath === "/settings" || currentPath === "/dashboard") return;
    const tool = tools.find(t => t.path === currentPath);
    if (!tool) return;

    (async () => {
      const existing = (await settingsStore.getTyped("recentTools")) || [];
      const withoutCurrent = existing.filter(item => item.id !== tool.id);
      const updated = [{ id: tool.id, path: tool.path, usedAt: Date.now() }, ...withoutCurrent]
        .sort((a, b) => b.usedAt - a.usedAt)
        .slice(0, 20);
      await settingsStore.updateTyped("recentTools", updated);
    })();
  }, [location.pathname]);

  useEffect(() => {
    if (panelRef.current) {
      if (sidebarCollapsed) {
        panelRef.current.collapse();
      } else {
        panelRef.current.expand();
      }
    }
  }, [sidebarCollapsed]);

  // Animations inside a tool bubble up here too. Only the page's own one ends a route change.
  const handleAnimationEnd = useCallback(
    (e: React.AnimationEvent) => {
      if (e.target !== e.currentTarget) return;
      setRouteAnimation(location);
    },
    [location, setRouteAnimation]
  );

  return (
    <Box className={classes.appWrapper} role="application" aria-label="Devbox Developer Tools">
      <PanelGroup direction="horizontal" autoSaveId="devbox-sidebar">
        <Panel
          id="sidebar"
          collapsible
          className={cx(classes.sidebar, { [classes.sidebarCollapsed]: sidebarCollapsed })}
          ref={panelRef}
          collapsedSize={PANEL_CONFIG.sidebar.collapsedSize}
          defaultSize={PANEL_CONFIG.sidebar.defaultSize}
          maxSize={PANEL_CONFIG.sidebar.maxSize}
          minSize={PANEL_CONFIG.sidebar.minSize}
          onCollapse={handlePanelCollapse}
          onExpand={handlePanelExpand}
        >
          <Sidebar collapsed={sidebarCollapsed} setCollapsed={setSidebarCollapsed} />
        </Panel>
        <PanelResizeHandle className={classes.resizeHandle} aria-label="Resize sidebar" />
        <Panel className={classes.featuresWrapper}>
          {/* The dashboard has the same light, full size. */}
          {location.pathname !== "/dashboard" && (
            <div className={classes.band}>
              <div>
                <Light />
              </div>
            </div>
          )}
          <Stack
            className={`${classes.features} ${animation}`}
            onAnimationEnd={handleAnimationEnd}
            gap={0}
          >
            <div className={classes.page}>
              <AppRoutes location={routeLocation} />
            </div>
          </Stack>
        </Panel>
      </PanelGroup>
      <Spotlight
        shortcut={APP_CONFIG.SPOTLIGHT.SHORTCUTS}
        searchProps={{
          leftSection: <BsSearch />,
          placeholder: APP_CONFIG.SPOTLIGHT.PLACEHOLDER,
          "aria-label": "Search and navigate tools",
        }}
        actions={spotlightActions}
        nothingFound="No tool matches that. Try another word."
        highlightQuery
        scrollable
        maxHeight={440}
        size={600}
        radius="lg"
        classNames={{
          content: classes.spotlight,
          search: classes.spotlightSearch,
          action: classes.spotlightAction,
          actionDescription: classes.spotlightDescription,
        }}
      />
      <WebInterstitial />
    </Box>
  );
}

export default App;
