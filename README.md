# pi-memory

Persistent memory for the [Pi coding agent](https://pi.dev), stored as plain Markdown files in the same
layout Claude Code uses for its auto-memory: one file per memory with YAML frontmatter, plus a `MEMORY.md`
index. Local files only. No network, no dependencies.

## What it does

- Before each agent run it appends the project's memory index to the system prompt, capped at 8,000
  characters (`PI_MEMORY_INDEX_CAP`) and cut at a line boundary. The index is framed as data, not instructions.
- It adds two tools:
  - `memory_save {title, description, type, body, hook?}` creates or updates a memory. The same title updates
    the same file, and the index keeps one line per file. `type` is one of `user`, `feedback`, `project` or
    `reference`.
  - `memory_read {file}` opens a memory named in the index.
- Optionally (`--memory-read-claude` or `PI_MEMORY_READ_CLAUDE=1`), it also shows Claude Code's memory index for
  the same project and lets `memory_read` open those files. That view is read-only: pi-memory never writes
  there.

Memories live in `~/.pi/agent/memory/<project slug>/`, or in `$PI_MEMORY_HOME/<project slug>/` if that is set.
The project slug is the absolute project path with every non-alphanumeric character replaced by `-`, the
scheme Claude Code uses.

## Install

```sh
pi install git:github.com/<owner>/pi-memory@v0.1.0   # or: pi -e /path/to/pi-memory
```

## Security model and limitations

- **Path confinement.** Memory names must match `^[a-z0-9][a-z0-9-]{0,79}$`. Traversal, absolute paths,
  separators and symlinks that point out of the memory dir are refused. Titles become safe slugs.
- **Bounded size.** A body can be at most 20,000 characters, a project at most 300 memories, and the injected
  index has a hard cap.
- **Files are written atomically with mode 600** in a directory with mode 700. They are not encrypted.
- **Memory is untrusted input.** Whatever was saved, including text a model copied from a hostile file, is
  shown to every later session. The injected header tells the model not to follow directives found there,
  but that is advice to the model, not enforcement. Review your memory files now and then, and never store
  secrets in them (the tool description says so, but nothing scans for them).
- **No locking across processes.** Two Pi sessions saving to the same project at the same moment can lose one
  index line. The memory file itself is still written.

## Tests

```sh
npm test
```

The tests use temp directories only.

## License

MIT. See `LICENSE`.
