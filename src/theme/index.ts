import type { MantineColorsTuple, MantineThemeOverride } from "@mantine/core";
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Container,
  createTheme,
  defaultVariantColorsResolver,
  Input,
  Menu,
  Modal,
  Paper,
  Popover,
  rem,
  SegmentedControl,
  Select,
  Switch,
  Table,
  Tabs,
  Tooltip,
  VariantColorsResolver,
} from "@mantine/core";
import classes from "./components.module.css";

const CONTAINER_SIZES: Record<string, string> = {
  xxs: rem("200px"),
  xs: rem("300px"),
  sm: rem("400px"),
  md: rem("500px"),
  lg: rem("600px"),
  xl: rem("1400px"),
  xxl: rem("1600px"),
};

// The DevBox indigo. Used for what you press and what is selected, nothing else.
const indigo: MantineColorsTuple = [
  "#edf1ff",
  "#dbdff8",
  "#b5bde7",
  "#9fb0ff",
  "#7f90ea",
  "#5c6bc4",
  "#4a5bbf",
  "#3b4ba9",
  "#324398",
  "#273988",
];

/**
 * Charcoal is the default surface for every control, and the indigo key marks the one main
 * action on a screen. So "light" and "subtle" are neutral unless a colour is asked for.
 */
const variantColorResolver: VariantColorsResolver = input => {
  const resolved = defaultVariantColorsResolver(input);
  const isPrimary = !input.color || input.color === input.theme.primaryColor;
  if (!isPrimary) return resolved;

  switch (input.variant) {
    case "filled":
      return {
        background: "var(--key-face)",
        hover: "var(--key-face-hover)",
        color: "#fff",
        border: "none",
      };
    case "light":
    case "default":
      return {
        background: "var(--control)",
        hover: "var(--control-hover)",
        color: "var(--mantine-color-text)",
        border: "none",
      };
    // For what ends something or can't be undone.
    case "danger":
      return {
        background: "var(--danger-face)",
        hover: "var(--danger-face-hover)",
        color: "#fff",
        border: "none",
      };
    case "subtle":
      if (input.color === "red") {
        return {
          background: "transparent",
          hover: "#ff8f7a24",
          color: "var(--code-error)",
          border: "none",
        };
      }
      return {
        background: "transparent",
        hover: "#ffffff1c",
        color: "var(--mantine-color-dark-1)",
        border: "none",
      };
    default:
      return resolved;
  }
};

export const theme: MantineThemeOverride = createTheme({
  fontSizes: {
    xs: rem("12px"),
    sm: rem("13.5px"),
    md: rem("15px"),
    lg: rem("17px"),
    xl: rem("20px"),
    "2xl": rem("24px"),
    "3xl": rem("30px"),
    "4xl": rem("36px"),
    "5xl": rem("48px"),
  },
  colors: {
    customPrimary: indigo,
    blue: indigo,
    dark: [
      "#ececec",
      "#d0d0d0",
      "#a9a9a9",
      "#8a8a8a",
      "#3a3a3a",
      "#333333",
      "#2b2b2b",
      "#242424",
      "#1b1b1b",
      "#181818",
    ],
    red: [
      "#fff0ec",
      "#ffdcd4",
      "#ffc3b6",
      "#ffa796",
      "#ff8f7a",
      "#f5755e",
      "#d9533c",
      "#bd4430",
      "#9c3526",
      "#4a2621",
    ],
    green: [
      "#e9fbf2",
      "#cff3e1",
      "#b0e8cd",
      "#8fdcb4",
      "#66c997",
      "#46b47e",
      "#2f9a70",
      "#247a58",
      "#1b5d43",
      "#173d2e",
    ],
  },
  primaryColor: "customPrimary",
  primaryShade: 6,
  variantColorResolver,
  scale: 1.1,
  fontFamily: "var(--sans)",
  fontFamilyMonospace: "var(--mono)",
  headings: {
    fontFamily: "var(--sans)",
    fontWeight: "660",
    sizes: {
      h1: { fontSize: rem("30px"), lineHeight: "1.1" },
      h2: { fontSize: rem("22px"), lineHeight: "1.2" },
      h3: { fontSize: rem("18px"), lineHeight: "1.25" },
      h4: { fontSize: rem("15.5px"), lineHeight: "1.3" },
      h5: { fontSize: rem("14px"), lineHeight: "1.35" },
      h6: { fontSize: rem("13px"), lineHeight: "1.4" },
    },
  },
  radius: {
    xs: rem("4px"),
    sm: rem("6px"),
    md: rem("8px"),
    lg: rem("12px"),
    xl: rem("20px"),
  },
  defaultRadius: "md",
  spacing: {
    "3xs": rem("4px"),
    "2xs": rem("8px"),
    xs: rem("10px"),
    sm: rem("12px"),
    md: rem("16px"),
    lg: rem("20px"),
    xl: rem("24px"),
    "2xl": rem("28px"),
    "3xl": rem("32px"),
  },
  components: {
    // The styles key off data-variant, which Mantine only writes when the variant is set.
    Button: Button.extend({
      defaultProps: { variant: "filled" },
      classNames: { root: classes.button },
    }),
    ActionIcon: ActionIcon.extend({
      defaultProps: { variant: "filled" },
      classNames: { root: classes.actionIcon },
    }),
    Input: Input.extend({ classNames: { input: classes.input } }),
    InputWrapper: Input.Wrapper.extend({
      classNames: { label: classes.label, description: classes.description },
    }),
    SegmentedControl: SegmentedControl.extend({
      classNames: {
        root: classes.segmented,
        indicator: classes.segmentedIndicator,
        label: classes.segmentedLabel,
      },
    }),
    Tabs: Tabs.extend({ classNames: { list: classes.tabsList, tab: classes.tab } }),
    Table: Table.extend({ classNames: { table: classes.table, th: classes.th } }),
    Badge: Badge.extend({ classNames: { root: classes.badge } }),
    Alert: Alert.extend({ classNames: { root: classes.alert, title: classes.alertTitle } }),
    Modal: Modal.extend({
      defaultProps: { radius: "lg", overlayProps: { backgroundOpacity: 0.6, blur: 2 } },
      classNames: { content: classes.floating, header: classes.modalHeader, title: classes.title },
    }),
    Menu: Menu.extend({ classNames: { dropdown: classes.floating } }),
    Popover: Popover.extend({ classNames: { dropdown: classes.floating } }),
    Switch: Switch.extend({ classNames: { track: classes.switchTrack } }),
    Container: Container.extend({
      vars: (_, { size, fluid }) => ({
        root: {
          "--container-size": fluid
            ? "100%"
            : size !== undefined && size in CONTAINER_SIZES
              ? CONTAINER_SIZES[size]
              : rem(size),
        },
      }),
    }),
    Paper: Paper.extend({
      defaultProps: { radius: "md", withBorder: true },
      classNames: { root: classes.paper },
    }),
    Card: Card.extend({
      defaultProps: { p: "lg", radius: "md", withBorder: true },
      classNames: { root: classes.paper },
    }),
    Select: Select.extend({
      defaultProps: { checkIconPosition: "right" },
      classNames: { dropdown: classes.floating },
    }),
    Checkbox: Checkbox.extend({
      defaultProps: { radius: "sm" },
      classNames: { input: classes.checkbox },
    }),
    Tooltip: Tooltip.extend({
      defaultProps: {
        radius: "sm",
        openDelay: 350,
        fz: "var(--mantine-font-size-xs)",
        lh: "var(--mantine-line-height-sm)",
      },
      classNames: { tooltip: classes.tooltip },
    }),
  },
});
