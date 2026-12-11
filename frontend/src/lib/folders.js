export function relativePath(file) {
  return file.webkitRelativePath || file.relativePath || "";
}

// Directory readers return batches; keep reading until an empty batch arrives.
export async function droppedFolderFiles(dataTransfer, maxFiles) {
  const entries = Array.from(dataTransfer.items || [], item => item.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return Array.from(dataTransfer.files);
  const files = [];
  async function visit(entry, parent = "") {
    const path = `${parent}${entry.name}`;
    if (entry.isFile) {
      if (files.length >= maxFiles) throw new Error(`Choose at most ${maxFiles} files per transfer. For larger folders, upload a ZIP instead.`);
      const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
      Object.defineProperty(file, "relativePath", { value: path });
      files.push(file);
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      while (true) {
        const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
        if (!batch.length) break;
        for (const child of batch) await visit(child, `${path}/`);
      }
    }
  }
  for (const entry of entries) await visit(entry);
  return files;
}

// Read-only handles come from a user-initiated folder picker.
export async function folderHandleFiles(handle, maxFiles) {
  const files = [];
  async function visit(current, parent = "") {
    const path = `${parent}${current.name}`;
    if (current.kind === "file") {
      if (files.length >= maxFiles) throw new Error(`Choose at most ${maxFiles} files per transfer. For larger folders, upload a ZIP instead.`);
      const file = await current.getFile();
      Object.defineProperty(file, "relativePath", { value: path });
      files.push(file);
    } else if (current.kind === "directory") {
      for await (const child of current.values()) await visit(child, `${path}/`);
    }
  }
  await visit(handle);
  return files;
}
