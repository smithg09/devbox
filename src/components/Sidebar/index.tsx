import { Accordion, Select, Tooltip } from "@mantine/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import cx from "clsx";
import { useLocation, useNavigate } from "react-router-dom";
import classes from "./styles.module.css";

import { APP_CONFIG } from "@/constants/app";
import { moduleRegistry } from "@/constants/tools";
import { useSidebarShortcuts } from "@/hooks/useSidebarShortcuts";
import { useSidebarState } from "@/hooks/useSidebarState";
import { isTauri } from "@/utils/isTauri";
import { formatShortcutDisplay } from "@/utils/keyboard";
import { DragDropContext, Draggable, Droppable, OnDragEndResponder } from "@hello-pangea/dnd";
import { useLocalStorage } from "@mantine/hooks";
import { BsChevronRight, BsDownload, BsGear, BsHouse, BsSearch } from "react-icons/bs";
import { Logo } from "../Logo";
import { DEFAULT_SIDEBAR_CONFIG, SidebarConfig } from "../Settings";
import Tool from "./Tool";
import { Props } from "./types";

const DASHBOARD = { id: "dashboard", to: "/dashboard", icon: <BsHouse />, text: "Dashboard" };
const SETTINGS = { id: "settings", to: "/settings", icon: <BsGear />, text: "Settings" };
const DOWNLOAD = {
  id: "download",
  to: `${APP_CONFIG.RELEASES_URL}/latest`,
  icon: <BsDownload />,
  text: "Download the app",
};

export const Sidebar = ({ collapsed, setCollapsed }: Props) => {
  const location = useLocation();
  const nav = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);

  const { sidebarTools, updateSidebarOrder } = useSidebarState();
  const { searchInputRef } = useSidebarShortcuts({ collapsed, setCollapsed });
  const [sidebarConfig] = useLocalStorage<SidebarConfig>({
    key: "sidebarConfig",
    defaultValue: DEFAULT_SIDEBAR_CONFIG,
  });

  const { showDescription, hiddenTools, showModules } = sidebarConfig;
  const [openedModule, setOpenedModule] = useState<string | null>(null);

  const visibleTools = useMemo(
    () => sidebarTools.filter(tool => !hiddenTools.includes(tool.id)),
    [sidebarTools, hiddenTools]
  );

  useEffect(() => {
    const activeTool = sidebarTools.find(tool => tool.to === location.pathname);
    setOpenedModule(activeTool?.module ?? null);
  }, [location.pathname, sidebarTools]);

  // Bring the current tool into view, after its module has finished opening.
  useEffect(() => {
    const t = setTimeout(() => {
      scrollRef.current
        ?.querySelector('[aria-current="page"]')
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 240);
    return () => clearTimeout(t);
  }, [location.pathname, sidebarTools, collapsed, showModules]);

  const searchOptions = useMemo(
    () => sidebarTools.map(tool => ({ label: tool.text, value: tool.to })),
    [sidebarTools]
  );

  const onDragEnd: OnDragEndResponder = useCallback(
    result => {
      if (!result.destination || result.destination.index === result.source.index) {
        return;
      }

      // Indexes count visible rows only, so find the same places in the full list.
      const moved = visibleTools[result.source.index];
      const target = visibleTools[result.destination.index];
      const items = [...sidebarTools];
      const to = items.indexOf(target);
      items.splice(items.indexOf(moved), 1);
      items.splice(to, 0, moved);

      updateSidebarOrder(items);
    },
    [sidebarTools, visibleTools, updateSidebarOrder]
  );

  const handleNavigation = useCallback((path: string) => nav(path), [nav]);

  const row = (tool: React.ComponentProps<typeof Tool>["tool"], external = false) =>
    collapsed ? (
      <Tooltip label={tool.text} key={tool.id} position="right" openDelay={0}>
        <div>
          <Tool tool={tool} handleNavigation={handleNavigation} external={external} collapsed />
        </div>
      </Tooltip>
    ) : (
      <Tool
        key={tool.id}
        tool={tool}
        showDescription={showDescription}
        handleNavigation={handleNavigation}
        external={external}
      />
    );

  const renderTools = () => {
    if (collapsed) return visibleTools.map(tool => row(tool));

    if (showModules) {
      return (
        <Accordion
          value={openedModule}
          onChange={setOpenedModule}
          chevronPosition="left"
          chevron={<BsChevronRight size={14} />}
          classNames={{
            item: classes.module,
            control: classes.moduleControl,
            label: classes.moduleLabel,
            chevron: classes.moduleChevron,
            content: classes.moduleContent,
          }}
        >
          {Object.values(moduleRegistry)
            .filter(module => visibleTools.some(tool => tool.module === module.id))
            .map(module => (
              <Accordion.Item key={module.id} value={module.id}>
                <Accordion.Control title={module.description}>
                  {module.name}
                  <span className={classes.moduleCount} aria-hidden>
                    {visibleTools.filter(t => t.module === module.id).length}
                  </span>
                </Accordion.Control>
                <Accordion.Panel>
                  {visibleTools.filter(t => t.module === module.id).map(tool => row(tool))}
                </Accordion.Panel>
              </Accordion.Item>
            ))}
        </Accordion>
      );
    }

    return (
      <DragDropContext onDragEnd={onDragEnd}>
        <Droppable droppableId="droppable">
          {provided => (
            <div {...provided.droppableProps} ref={provided.innerRef}>
              {visibleTools.map((tool, index) => (
                <Draggable
                  key={tool.id}
                  draggableId={tool.id.toString()}
                  index={index}
                  disableInteractiveElementBlocking
                >
                  {provided => (
                    <div
                      ref={provided.innerRef}
                      {...provided.draggableProps}
                      {...provided.dragHandleProps}
                      style={provided.draggableProps.style as React.CSSProperties}
                    >
                      {row(tool)}
                    </div>
                  )}
                </Draggable>
              ))}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
    );
  };

  return (
    <nav
      className={classes.sidebarContainer}
      style={{ display: "flex", flexDirection: "column" }}
      aria-label="Tools"
    >
      <div
        className={cx(classes.header, {
          [classes.collapsedHeader]: collapsed,
          [classes.tauriHeader]: isTauri(),
        })}
      >
        <div className={classes.brand}>
          <Logo />
          {!collapsed && "DevBox"}
        </div>
        {!collapsed && (
          <Select
            ref={searchInputRef}
            data={searchOptions}
            leftSectionPointerEvents="none"
            leftSection={<BsSearch size={13} />}
            rightSection={<span />}
            value={null}
            onChange={value => {
              if (value) {
                handleNavigation(value);
                searchInputRef.current?.blur();
              }
            }}
            size="xs"
            placeholder={`Search tools (${formatShortcutDisplay("K")})`}
            aria-label="Search tools"
            nothingFoundMessage="No tool matches that"
            searchable
          />
        )}
      </div>

      <div className={classes.scroll} ref={scrollRef}>
        {row(DASHBOARD)}
        {renderTools()}
      </div>

      <div className={classes.footer}>
        {!isTauri() && row(DOWNLOAD, true)}
        {row(SETTINGS)}
      </div>
    </nav>
  );
};
