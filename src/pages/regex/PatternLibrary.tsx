import { PickRow } from "@/components/Pane";
import { Stack, Text } from "@mantine/core";
import { patternLibrary } from "./constants";
import classes from "./RegexAdvanced.module.css";
import { RegexFlags } from "./types";

interface PatternLibraryProps {
  onPatternSelect: (pattern: string, flags: Partial<RegexFlags>) => void;
}

const SECTIONS = [
  { category: "url", title: "Web addresses" },
  { category: "date", title: "Dates" },
];

export const PatternLibrary = ({ onPatternSelect }: PatternLibraryProps) => (
  <Stack gap="lg">
    {SECTIONS.map(({ category, title }) => (
      <section key={category}>
        <Text size="sm" fw={620} mb={6}>
          {title}
        </Text>
        {patternLibrary
          .filter(p => p.category === category)
          .map(p => (
            <PickRow
              key={p.id}
              selected={false}
              onClick={() => onPatternSelect(p.pattern, p.flags)}
            >
              <span className={classes.pattern}>
                <strong>{p.name}</strong>
                <span>{p.description}</span>
                <code>{p.pattern}</code>
              </span>
            </PickRow>
          ))}
      </section>
    ))}
  </Stack>
);
