export type ReadableSourceType = "docx" | "image" | "text";

export const MAX_ADMIN_RAG_FILE_BYTES = 15 * 1024 * 1024;

const IMAGE_MIME_PREFIX = "image/";
const PDF_MIME = "application/pdf";
const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "bmp",
  "tif",
  "tiff",
]);

const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "xml",
  "html",
  "htm",
  "yaml",
  "yml",
  "tex",
  "log",
  "js",
  "ts",
  "tsx",
  "jsx",
  "py",
  "java",
  "c",
  "cpp",
  "cs",
  "go",
  "rs",
  "sql",
]);

export function getFileExtension(fileName: string) {
  const parts = fileName.split(".");
  if (parts.length < 2) {
    return fileName.toLowerCase();
  }

  const extension = parts.pop();
  return extension ? extension.toLowerCase() : "";
}

/**
 * Identifies PDF uploads explicitly so Admin RAG can reject them with a clear
 * contract message instead of a generic unsupported-file failure.
 */
export function isPdfSourceFile(file: { name: string; type: string }) {
  const hasDot = file.name.includes(".");
  const extension = hasDot ? getFileExtension(file.name) : "";
  return file.type === PDF_MIME || extension === "pdf";
}

/**
 * Classifies readable Admin RAG uploads by MIME type first and extension second
 * so browser-blank `File.type` values still route supported source formats.
 */
export function detectReadableSourceType(file: {
  name: string;
  type: string;
}): ReadableSourceType | null {
  if (isPdfSourceFile(file)) {
    return null;
  }

  const hasDot = file.name.includes(".");
  const extension = hasDot ? getFileExtension(file.name) : "";

  if (
    file.type.startsWith(IMAGE_MIME_PREFIX) ||
    IMAGE_EXTENSIONS.has(extension)
  ) {
    return "image";
  }

  if (file.type === DOCX_MIME || extension === "docx") {
    return "docx";
  }

  if (TEXT_EXTENSIONS.has(extension) || file.type.startsWith("text/")) {
    return "text";
  }

  return null;
}
