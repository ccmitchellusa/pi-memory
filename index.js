// SPDX-License-Identifier: MIT
// pi-memory: persistent memory for Pi in Claude Code's MEMORY.md format. Local files only, no network.
// Enable: pi -e /path/to/pi-memory (or pi install this package)
// Optional read-only view of Claude's memory: --memory-read-claude or PI_MEMORY_READ_CLAUDE=1.
import { piMemoryDir, claudeMemoryDir, saveMemory, readMemory, buildInjection, TYPES } from "./lib.js";

export default function (pi) {
  pi.registerFlag("memory-read-claude", {
    description: "Also show Claude Code's memory index and let memory_read open its files (read-only)",
    type: "boolean",
    default: false,
  });
  const base = process.env.PI_MEMORY_HOME || undefined;
  const claudeOn = () => pi.getFlag("memory-read-claude") === true || process.env.PI_MEMORY_READ_CLAUDE === "1";
  const cap = Number(process.env.PI_MEMORY_INDEX_CAP) || undefined;
  const dirs = (cwd) => ({ piDir: piMemoryDir(cwd, undefined, base), claudeDir: claudeOn() ? claudeMemoryDir(cwd) : undefined });

  pi.on("before_agent_start", async (event, ctx) => {
    try {
      return { systemPrompt: event.systemPrompt + buildInjection({ ...dirs(ctx.cwd), cap }) };
    } catch { return undefined; }
  });

  const text = (t, details) => ({ content: [{ type: "text", text: t }], details });

  pi.registerTool({
    name: "memory_save",
    label: "Save memory",
    description:
      "Save or update a persistent memory for this project. The same title updates the existing memory. Use for durable facts: user preferences, feedback, project decisions, references. Never store secrets.",
    promptSnippet: "memory_save / memory_read: persistent notes that survive across sessions",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short title; it becomes the file name" },
        description: { type: "string", description: "One-line description" },
        type: { type: "string", enum: TYPES },
        body: { type: "string", description: "Memory content in Markdown; link others with [[slug]]" },
        hook: { type: "string", description: "Optional one-line hook for the index" },
      },
      required: ["title", "description", "type", "body"],
    },
    async execute(_id, params, _signal, _onUpdate, ctx) {
      const r = saveMemory(dirs(ctx.cwd).piDir, params);
      return text(`${r.created ? "Saved" : "Updated"} memory ${r.file}`, r);
    },
  });

  pi.registerTool({
    name: "memory_read",
    label: "Read memory",
    description: "Read a memory file by name (e.g. 'my-note' or 'my-note.md') from the index.",
    parameters: {
      type: "object",
      properties: { file: { type: "string", description: "Memory file name from the index" } },
      required: ["file"],
    },
    async execute(_id, params, _signal, _onUpdate, ctx) {
      const d = dirs(ctx.cwd);
      return text(readMemory(params.file, [d.piDir, d.claudeDir]), { file: params.file });
    },
  });
}
