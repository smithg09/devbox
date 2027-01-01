import { Button, Stack, Text } from "@mantine/core";
import { openExternal } from "@/utils/openExternal";
import { regexCheatSheet } from "./constants";
import classes from "./RegexAdvanced.module.css";

export const CheatSheet = () => (
  <Stack gap="lg">
    {regexCheatSheet.sections.map(section => (
      <section key={section.title}>
        <Text size="sm" fw={620} mb={6}>
          {section.title}
        </Text>
        <dl className={classes.cheats}>
          {section.items.map(item => (
            <div key={item.pattern}>
              <dt>{item.pattern}</dt>
              <dd>{item.description}</dd>
            </div>
          ))}
        </dl>
      </section>
    ))}
    <Button variant="light" onClick={() => openExternal(regexCheatSheet.githubLink)}>
      Open full reference
    </Button>
  </Stack>
);
