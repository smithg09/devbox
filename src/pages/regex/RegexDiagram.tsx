import classes from "./RegexAdvanced.module.css";

interface RegexDiagramProps {
  pattern: string;
}

export const RegexDiagram = ({ pattern }: RegexDiagramProps) => {
  const analyzePattern = (pattern: string) => {
    const components = [];
    let currentIndex = 0;

    while (currentIndex < pattern.length) {
      const char = pattern[currentIndex];

      if (char === "\\") {
        // Escape sequence
        const nextChar = pattern[currentIndex + 1];
        components.push({
          type: "escape",
          value: `\\${nextChar}`,
          description: getEscapeDescription(nextChar),
        });
        currentIndex += 2;
      } else if (char === "[") {
        // Character class
        const endIndex = pattern.indexOf("]", currentIndex);
        if (endIndex !== -1) {
          const charClass = pattern.slice(currentIndex, endIndex + 1);
          components.push({
            type: "charclass",
            value: charClass,
            description: charClass.startsWith("[^")
              ? "One character not in this set"
              : "One character from this set",
          });
          currentIndex = endIndex + 1;
        } else {
          components.push({
            type: "literal",
            value: char,
            description: "This exact character",
          });
          currentIndex++;
        }
      } else if (char === "(") {
        // Group
        let groupEnd = currentIndex;
        let depth = 1;
        for (let i = currentIndex + 1; i < pattern.length; i++) {
          if (pattern[i] === "(") depth++;
          if (pattern[i] === ")") depth--;
          if (depth === 0) {
            groupEnd = i;
            break;
          }
        }
        const group = pattern.slice(currentIndex, groupEnd + 1);
        components.push({
          type: "group",
          value: group,
          description: group.startsWith("(?:")
            ? "Group, not captured"
            : /^\(\?<?[=!]/.test(group)
              ? "Look around, not part of the match"
              : "Captured group",
        });
        currentIndex = groupEnd + 1;
      } else if (["+", "*", "?", "{"].includes(char)) {
        // Quantifier
        let quantifier = char;
        if (char === "{") {
          const endIndex = pattern.indexOf("}", currentIndex);
          if (endIndex !== -1) {
            quantifier = pattern.slice(currentIndex, endIndex + 1);
            currentIndex = endIndex + 1;
          } else {
            currentIndex++;
          }
        } else {
          currentIndex++;
        }
        components.push({
          type: "quantifier",
          value: quantifier,
          description: getQuantifierDescription(quantifier),
        });
      } else if (["^", "$"].includes(char)) {
        // Anchor
        components.push({
          type: "anchor",
          value: char,
          description: getAnchorDescription(char),
        });
        currentIndex++;
      } else {
        // Literal character
        components.push({
          type: "literal",
          value: char,
          description: "This exact character",
        });
        currentIndex++;
      }
    }

    return components;
  };

  const getEscapeDescription = (char: string) => {
    const escapes: { [key: string]: string } = {
      d: "Any digit",
      w: "Any word character",
      s: "Any whitespace",
      n: "Newline",
      t: "Tab",
      r: "Carriage return",
      b: "Word boundary",
      B: "Non-word boundary",
    };
    return escapes[char] || `Escaped ${char}`;
  };

  const getQuantifierDescription = (quantifier: string) => {
    const quantifiers: { [key: string]: string } = {
      "+": "One or more",
      "*": "Zero or more",
      "?": "Zero or one",
    };

    if (quantifier.startsWith("{")) {
      return `Repeats ${quantifier
        .slice(1, -1)
        .replace(/^(\d+),$/, "$1 or more")
        .replace(/^(\d+),(\d+)$/, "$1 to $2")} times`;
    }

    return quantifiers[quantifier] || quantifier;
  };

  const getAnchorDescription = (anchor: string) => {
    const anchors: { [key: string]: string } = {
      "^": "Start of string",
      $: "End of string",
    };
    return anchors[anchor] || anchor;
  };

  return (
    <ol className={classes.parts}>
      {analyzePattern(pattern).map((part, i) => (
        <li key={i} data-type={part.type}>
          <code>{part.value}</code>
          <span>{part.description}</span>
        </li>
      ))}
    </ol>
  );
};
