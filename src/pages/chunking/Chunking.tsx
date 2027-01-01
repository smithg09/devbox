import {
  Empty,
  Pane,
  PaneText,
  PickList,
  PickRow,
  Split,
  textFacts,
  Workspace,
} from "@/components/Pane";
import { Button, Group, NumberInput, SegmentedControl, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { TbScissors } from "react-icons/tb";
import {
  Chunk,
  ChunkStrategy,
  chunkFixed,
  chunkRecursive,
  chunkSemantic,
  chunkSentence,
} from "./utils/chunker";

const DEMO_TEXT = `# Introduction to Retrieval-Augmented Generation

Retrieval-Augmented Generation (RAG) is a technique that combines information retrieval with text generation. Instead of relying solely on the knowledge encoded in model parameters, RAG systems retrieve relevant documents from an external knowledge base.

## How RAG Works

At its core, a RAG pipeline consists of three main components: a retriever, a knowledge base, and a generator. When a query arrives, the retriever searches the knowledge base for relevant passages. These passages are then provided as context to the language model.

### The Retrieval Step

The retrieval step typically uses dense embeddings or sparse BM25 indexing. Dense retrieval encodes both the query and documents as vectors in a high-dimensional space. Documents with vectors close to the query vector are considered relevant.

## Chunking Strategy

One of the most critical decisions in building a RAG pipeline is how to chunk the source documents. If chunks are too large, the context window fills up quickly. If chunks are too small, you lose important context that spans multiple sentences.

### Common Strategies

Fixed-size chunking splits text every N tokens regardless of semantic boundaries. Sentence-based chunking groups complete sentences until a size threshold is reached. Recursive chunking tries to split on natural boundaries like paragraphs or sections first.`;

const DEFAULT_SEPARATORS = ["\\n\\n", "\\n", ". ", " "];

export default function Chunking() {
  const [text, setText] = useState(DEMO_TEXT);
  const [strategy, setStrategy] = useState<ChunkStrategy>("recursive");
  const [chunkSize, setChunkSize] = useState(150);
  const [overlap, setOverlap] = useState(20);
  const [separatorsStr, setSeparatorsStr] = useState(DEFAULT_SEPARATORS.join(", "));
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const run = () => {
    const seps = separatorsStr
      .split(",")
      .map(s => s.trim().replace(/\\n/g, "\n").replace(/\\t/g, "\t"));

    let result: Chunk[];
    switch (strategy) {
      case "fixed":
        result = chunkFixed(text, chunkSize, overlap);
        break;
      case "sentence":
        result = chunkSentence(text, chunkSize, overlap);
        break;
      case "recursive":
        result = chunkRecursive(text, chunkSize, overlap, seps);
        break;
      case "semantic":
        result = chunkSemantic(text, chunkSize, overlap);
        break;
    }
    setChunks(result);
    setSelectedIdx(null);
  };

  const totalTokens = chunks.reduce((s, c) => s + c.tokenCount, 0);
  const avgTokens = chunks.length > 0 ? Math.round(totalTokens / chunks.length) : 0;
  const minTokens = chunks.length > 0 ? Math.min(...chunks.map(c => c.tokenCount)) : 0;
  const maxTokens = chunks.length > 0 ? Math.max(...chunks.map(c => c.tokenCount)) : 0;

  return (
    <Workspace>
      <Group gap={12} align="flex-end">
        <SegmentedControl
          size="xs"
          aria-label="Strategy"
          value={strategy}
          onChange={v => setStrategy(v as ChunkStrategy)}
          data={[
            { label: "Fixed", value: "fixed" },
            { label: "Sentence", value: "sentence" },
            { label: "Recursive", value: "recursive" },
            { label: "Semantic", value: "semantic" },
          ]}
        />
        <NumberInput
          label="Chunk tokens"
          value={chunkSize}
          onChange={v => setChunkSize(Number(v))}
          min={10}
          max={4096}
          size="xs"
          w={104}
        />
        <NumberInput
          label="Overlap tokens"
          value={overlap}
          onChange={v => setOverlap(Number(v))}
          min={0}
          max={512}
          size="xs"
          w={104}
        />
        {strategy === "recursive" && (
          <TextInput
            label="Split at, in order"
            value={separatorsStr}
            onChange={e => setSeparatorsStr(e.currentTarget.value)}
            size="xs"
            style={{ flex: 1, minWidth: 120 }}
            styles={{ input: { fontFamily: "var(--mono)" } }}
          />
        )}
      </Group>
      <Split>
        <Pane
          label="Document"
          action={
            <Button size="xs" onClick={run}>
              Split document
            </Button>
          }
          footer={textFacts(text)}
        >
          <PaneText
            aria-label="Document"
            value={text}
            onChange={e => setText(e.currentTarget.value)}
          />
        </Pane>
        <Pane
          label="Chunks"
          footer={
            chunks.length > 0
              ? `${chunks.length} chunks, ${minTokens} to ${maxTokens} tokens each, ${avgTokens} on average`
              : undefined
          }
        >
          {chunks.length === 0 ? (
            <Empty icon={<TbScissors />}>
              Split the document to see each chunk with its token count.
            </Empty>
          ) : (
            <PickList>
              {chunks.map(chunk => (
                <PickRow
                  key={chunk.index}
                  selected={selectedIdx === chunk.index}
                  onClick={() => setSelectedIdx(selectedIdx === chunk.index ? null : chunk.index)}
                >
                  <Text size="xs" c="dimmed" mb={4}>
                    <Text span inherit fw={620} c="white">
                      {chunk.index + 1}
                    </Text>
                    {"  "}
                    {chunk.tokenCount} tokens, {chunk.charCount} characters
                  </Text>
                  <Text
                    fz={12.5}
                    lh={1.6}
                    ff="var(--mono)"
                    style={{ whiteSpace: "pre-wrap" }}
                    lineClamp={selectedIdx === chunk.index ? undefined : 3}
                  >
                    {chunk.text}
                  </Text>
                </PickRow>
              ))}
            </PickList>
          )}
        </Pane>
      </Split>
    </Workspace>
  );
}
