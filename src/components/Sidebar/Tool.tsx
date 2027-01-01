import cx from "clsx";
import { useLocation } from "react-router-dom";

import classes from "./styles.module.css";
import { SidebarTool } from "./types";

type ToolProps = {
  tool: Pick<SidebarTool, "id" | "to" | "icon" | "text" | "description">;
  handleNavigation?: (to: string) => void;
  /** Leaves DevBox. A real link, because browsers can block windows opened by a script. */
  external?: boolean;
  showDescription?: boolean;
  collapsed?: boolean;
};

const Tool = ({ tool, showDescription, handleNavigation, collapsed, external }: ToolProps) => {
  const location = useLocation();
  const active = location.pathname === tool.to;

  const shared = {
    className: cx(classes.item, { [classes.collapsedItem]: collapsed }),
    title: collapsed ? undefined : tool.description,
    "aria-label": collapsed ? tool.text : undefined,
  };
  const content = (
    <>
      <span className={classes.tile} aria-hidden>
        {tool.icon}
      </span>
      {!collapsed && (
        <span className={classes.itemText}>
          <span className={classes.itemName}>{tool.text}</span>
          {showDescription && tool.description && (
            <span className={classes.itemDescription}>{tool.description}</span>
          )}
        </span>
      )}
    </>
  );

  if (external) {
    return (
      <a {...shared} href={tool.to} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    );
  }
  return (
    <button
      type="button"
      {...shared}
      onClick={() => handleNavigation?.(tool.to)}
      aria-current={active ? "page" : undefined}
    >
      {content}
    </button>
  );
};

export default Tool;
