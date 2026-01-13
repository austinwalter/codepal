# Terminal UI

Building interactive terminal interfaces with React and Ink.

## Technology Stack

| Component | Purpose |
|-----------|---------|
| React 19 | Component framework |
| Ink | React renderer for terminals |
| Yoga | Flexbox layout engine |
| chalk | ANSI color styling |
| cli-cursor | Cursor visibility control |
| ansi-escapes | Terminal escape sequences |

## Architecture

### Component Hierarchy

```
<App>
├── <Header>
│   └── Model info, session status
├── <MessageList>
│   ├── <UserMessage>
│   ├── <AssistantMessage>
│   │   ├── <StreamingText>
│   │   └── <ThinkingBlock>
│   ├── <ToolUse>
│   │   ├── <ToolHeader>
│   │   ├── <ToolInput>
│   │   └── <ToolProgress>
│   └── <ToolResult>
│       └── <ResultContent>
├── <StatusBar>
│   ├── <TokenCounter>
│   ├── <CostDisplay>
│   └── <Spinner>
└── <UserInput>
    └── <TextInput>
```

### Streaming Text Component

```tsx
function StreamingText({ content, isComplete }: Props) {
  const [displayed, setDisplayed] = useState('');

  useEffect(() => {
    // Content streams in, update display
    setDisplayed(content);
  }, [content]);

  return (
    <Box flexDirection="column">
      <Text>{displayed}</Text>
      {!isComplete && <Cursor />}
    </Box>
  );
}
```

### Tool Use Display

```tsx
function ToolUse({ tool, input, status }: Props) {
  return (
    <Box flexDirection="column" borderStyle="round" borderColor="blue">
      <Box>
        <Text bold color="blue">{tool.userFacingName(input)}</Text>
        <Text dimColor> - {tool.getToolUseSummary(input)}</Text>
      </Box>

      {status === 'executing' && (
        <Box>
          <Spinner type="dots" />
          <Text> Executing...</Text>
        </Box>
      )}

      {status === 'waiting' && (
        <PermissionPrompt tool={tool} input={input} />
      )}
    </Box>
  );
}
```

## Visual Elements

### Loading Indicators

#### Spinner Animation

```typescript
const SPINNER_FRAMES = ['·', '✢', '✳', '∗', '✻', '✽'];

function Spinner() {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setFrame(f => (f + 1) % SPINNER_FRAMES.length);
    }, 100);
    return () => clearInterval(interval);
  }, []);

  return <Text>{SPINNER_FRAMES[frame]}</Text>;
}
```

#### Loading Messages

```typescript
const LOADING_MESSAGES = [
  'Thinking...',
  'Clauding...',
  'Analyzing...',
  'Processing...',
  'Noodling...',
  'Vibing...',
];

function LoadingMessage() {
  const message = useMemo(
    () => LOADING_MESSAGES[Math.floor(Math.random() * LOADING_MESSAGES.length)],
    []
  );
  return <Text dimColor>{message}</Text>;
}
```

### Progress Indicators

#### Token Counter

```tsx
function TokenCounter({ input, output, thinking }: Props) {
  return (
    <Box gap={2}>
      <Text dimColor>In: {input.toLocaleString()}</Text>
      <Text dimColor>Out: {output.toLocaleString()}</Text>
      {thinking > 0 && (
        <Text dimColor>Think: {thinking.toLocaleString()}</Text>
      )}
    </Box>
  );
}
```

#### Cost Display

```tsx
function CostDisplay({ cost, limit }: Props) {
  const color = limit && cost > limit * 0.8 ? 'yellow' : 'dim';

  return (
    <Text color={color}>
      ${cost.toFixed(4)}
      {limit && ` / $${limit.toFixed(2)}`}
    </Text>
  );
}
```

#### Elapsed Time

```tsx
function ElapsedTime({ startTime }: Props) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setElapsed(Date.now() - startTime);
    }, 100);
    return () => clearInterval(interval);
  }, [startTime]);

  const seconds = (elapsed / 1000).toFixed(1);
  return <Text dimColor>{seconds}s</Text>;
}
```

### File Diff Display

```tsx
function FileDiff({ oldContent, newContent, filePath }: Props) {
  const diff = useMemo(
    () => createPatch(filePath, oldContent, newContent),
    [oldContent, newContent, filePath]
  );

  return (
    <Box flexDirection="column">
      <Text bold>{filePath}</Text>
      {diff.hunks.map((hunk, i) => (
        <Box key={i} flexDirection="column">
          <Text dimColor>@@ -{hunk.oldStart},{hunk.oldLines} +{hunk.newStart},{hunk.newLines} @@</Text>
          {hunk.lines.map((line, j) => (
            <DiffLine key={j} line={line} />
          ))}
        </Box>
      ))}
    </Box>
  );
}

function DiffLine({ line }: { line: string }) {
  if (line.startsWith('+')) {
    return <Text color="green">{line}</Text>;
  }
  if (line.startsWith('-')) {
    return <Text color="red">{line}</Text>;
  }
  return <Text>{line}</Text>;
}
```

### Tree View

```tsx
function TreeView({ files }: { files: string[] }) {
  const tree = useMemo(() => buildTree(files), [files]);

  return (
    <Box flexDirection="column">
      {renderTree(tree, 0)}
    </Box>
  );
}

function renderTree(node: TreeNode, depth: number): JSX.Element[] {
  const indent = '  '.repeat(depth);
  const prefix = node.isLast ? '└── ' : '├── ';

  return [
    <Text key={node.path}>
      {indent}{prefix}{node.name}
    </Text>,
    ...node.children.flatMap(child => renderTree(child, depth + 1)),
  ];
}
```

## Input Handling

### Text Input with History

```tsx
function UserInput({ onSubmit, history }: Props) {
  const [value, setValue] = useState('');
  const [historyIndex, setHistoryIndex] = useState(-1);

  useInput((input, key) => {
    if (key.return) {
      onSubmit(value);
      setValue('');
      setHistoryIndex(-1);
    }

    if (key.upArrow && history.length > 0) {
      const newIndex = Math.min(historyIndex + 1, history.length - 1);
      setHistoryIndex(newIndex);
      setValue(history[history.length - 1 - newIndex]);
    }

    if (key.downArrow && historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setValue(history[history.length - 1 - newIndex]);
    }
  });

  return (
    <Box>
      <Text color="green">&gt; </Text>
      <TextInput value={value} onChange={setValue} />
    </Box>
  );
}
```

### Permission Prompt

```tsx
function PermissionPrompt({ tool, input, onDecision }: Props) {
  const [selected, setSelected] = useState(0);
  const options = [
    { label: 'Allow once', value: 'once' },
    { label: 'Allow for session', value: 'session' },
    { label: 'Always allow', value: 'always' },
    { label: 'Deny', value: 'deny' },
  ];

  useInput((_, key) => {
    if (key.upArrow) setSelected(s => Math.max(0, s - 1));
    if (key.downArrow) setSelected(s => Math.min(options.length - 1, s + 1));
    if (key.return) onDecision(options[selected].value);
  });

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="yellow">
      <Text bold>Permission Required</Text>
      <Text>{tool.description(input)}</Text>
      <Box flexDirection="column" marginTop={1}>
        {options.map((opt, i) => (
          <Text key={opt.value}>
            {i === selected ? '> ' : '  '}
            {opt.label}
          </Text>
        ))}
      </Box>
    </Box>
  );
}
```

## Layout with Yoga

### Flexbox Terminal Layout

```tsx
function App() {
  return (
    <Box flexDirection="column" height="100%">
      {/* Header - fixed height */}
      <Box height={1}>
        <Header />
      </Box>

      {/* Messages - flex grow */}
      <Box flexGrow={1} flexDirection="column" overflow="hidden">
        <MessageList />
      </Box>

      {/* Status bar - fixed height */}
      <Box height={1}>
        <StatusBar />
      </Box>

      {/* Input - fixed height */}
      <Box height={1}>
        <UserInput />
      </Box>
    </Box>
  );
}
```

### Responsive Columns

```tsx
function ToolResult({ result }: Props) {
  const { columns } = useStdout();
  const isWide = columns > 100;

  return (
    <Box flexDirection={isWide ? 'row' : 'column'}>
      <Box width={isWide ? '30%' : '100%'}>
        <ToolInfo />
      </Box>
      <Box width={isWide ? '70%' : '100%'}>
        <ResultContent result={result} />
      </Box>
    </Box>
  );
}
```

## Theming

### Theme Configuration

```typescript
interface Theme {
  colors: {
    primary: string;
    secondary: string;
    success: string;
    error: string;
    warning: string;
    info: string;
    muted: string;
  };
  borders: {
    style: 'single' | 'double' | 'round' | 'bold';
  };
}

const themes: Record<string, Theme> = {
  default: {
    colors: {
      primary: 'blue',
      secondary: 'cyan',
      success: 'green',
      error: 'red',
      warning: 'yellow',
      info: 'white',
      muted: 'gray',
    },
    borders: { style: 'round' },
  },
  dark: { /* ... */ },
  light: { /* ... */ },
  minimal: { /* ... */ },
};
```

### Theme Context

```tsx
const ThemeContext = createContext<Theme>(themes.default);

function ThemeProvider({ theme, children }: Props) {
  return (
    <ThemeContext.Provider value={themes[theme] ?? themes.default}>
      {children}
    </ThemeContext.Provider>
  );
}

function useTheme() {
  return useContext(ThemeContext);
}
```

## Syntax Highlighting

### Code Block Component

```tsx
import hljs from 'highlight.js';

function CodeBlock({ code, language }: Props) {
  const highlighted = useMemo(() => {
    if (language) {
      return hljs.highlight(code, { language });
    }
    return hljs.highlightAuto(code);
  }, [code, language]);

  return (
    <Box flexDirection="column" borderStyle="single">
      <Text dimColor>{highlighted.language}</Text>
      <HighlightedText tokens={highlighted.value} />
    </Box>
  );
}
```

### Token to ANSI Color Mapping

```typescript
const TOKEN_COLORS: Record<string, string> = {
  keyword: 'magenta',
  string: 'green',
  number: 'cyan',
  comment: 'gray',
  function: 'yellow',
  class: 'blue',
  variable: 'white',
};
```

## Performance Optimization

### Virtualized List

For long message lists:

```tsx
function VirtualizedMessageList({ messages }: Props) {
  const { rows } = useStdout();
  const [scrollOffset, setScrollOffset] = useState(0);

  const visibleMessages = useMemo(() => {
    // Only render messages that fit in viewport
    return messages.slice(scrollOffset, scrollOffset + rows - 2);
  }, [messages, scrollOffset, rows]);

  return (
    <Box flexDirection="column">
      {visibleMessages.map(msg => (
        <Message key={msg.id} message={msg} />
      ))}
    </Box>
  );
}
```

### Memoization

```tsx
const MemoizedToolResult = React.memo(ToolResult, (prev, next) => {
  return prev.result.id === next.result.id;
});
```

### Debounced Updates

```tsx
function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

// Usage: Don't re-render on every character
const debouncedContent = useDebounced(streamingContent, 50);
```
