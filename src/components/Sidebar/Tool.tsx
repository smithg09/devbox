import cx from "clsx";
import { useLocation } from "react-router-dom";

import classes from "./styles.module.css";
import { SidebarTool } from "./types";

type ToolProps = {
  tool: Pick<SidebarTool, "id" | "to" | "icon" | "text" | "description">;
  handleNavigation: (to: string) => void;
  showDescription?: boolean;
  collapsed?: boolean;
};

const Tool = ({ tool, showDescription, handleNavigation, collapsed }: ToolProps) => {
  const location = useLocation();
  const active = location.pathname === tool.to;

  return (
    <button
      type="button"
      className={cx(classes.item, { [classes.collapsedItem]: collapsed })}
      onClick={() => handleNavigation(tool.to)}
      title={collapsed ? undefined : tool.description}
      aria-label={collapsed ? tool.text : undefined}
      aria-current={active ? "page" : undefined}
    >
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
    </button>
  );
};

export default Tool;
