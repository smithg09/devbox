import { ActionIcon, Menu, Tooltip } from "@mantine/core";
import { BsPlus, BsX } from "react-icons/bs";
import { TbHistory, TbLayoutColumns, TbLayoutRows } from "react-icons/tb";
import classes from "../rest.module.css";
import { RequestTab } from "../types/rest";

type Props = {
  tabs: RequestTab[];
  activeId: string;
  onChange: (id: string) => void;
  onAdd: () => void;
  onClose: (id: string) => void;
  recent: RequestTab[];
  stacked: boolean;
  onReopen: (tab: RequestTab) => void;
  onToggleLayout: () => void;
};

/** A request is easiest to recognise by where it goes. */
function tabName(tab: RequestTab): string {
  try {
    const { host, pathname } = new URL(tab.url);
    return pathname === "/" ? host : pathname;
  } catch {
    return tab.url || "New request";
  }
}

export default function TabStrip({
  tabs,
  activeId,
  onChange,
  onAdd,
  onClose,
  recent,
  stacked,
  onReopen,
  onToggleLayout,
}: Props) {
  const layoutLabel = stacked ? "Put panes side by side" : "Stack the panes";
  return (
    <div className={classes.strip}>
      <div className={classes.tabs} role="group" aria-label="Open requests">
        {tabs.map(tab => (
          <div key={tab.id} className={classes.tab} data-active={tab.id === activeId || undefined}>
            <button
              type="button"
              aria-pressed={tab.id === activeId}
              title={tab.url}
              onClick={() => onChange(tab.id)}
            >
              <b data-method={tab.method}>{tab.method}</b>
              <span>{tabName(tab)}</span>
            </button>
            <ActionIcon
              size={20}
              variant="subtle"
              aria-label={`Close ${tabName(tab)}`}
              onClick={() => onClose(tab.id)}
            >
              <BsX size={16} />
            </ActionIcon>
          </div>
        ))}
        <Tooltip label="New request">
          <ActionIcon size={28} variant="subtle" aria-label="New request" onClick={onAdd}>
            <BsPlus size={20} />
          </ActionIcon>
        </Tooltip>
      </div>
      {recent.length > 0 && (
        <Menu position="bottom-end" width={380}>
          <Menu.Target>
            <ActionIcon variant="subtle" aria-label="Recent requests">
              <TbHistory size={18} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown className={classes.recent}>
            {recent.map(old => (
              <Menu.Item key={`${old.method} ${old.url}`} onClick={() => onReopen(old)}>
                <b data-method={old.method}>{old.method}</b>
                <span>{old.url}</span>
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      )}
      <Tooltip label={layoutLabel}>
        <ActionIcon variant="subtle" aria-label={layoutLabel} onClick={onToggleLayout}>
          {!stacked ? <TbLayoutRows size={18} /> : <TbLayoutColumns size={18} />}
        </ActionIcon>
      </Tooltip>
    </div>
  );
}
