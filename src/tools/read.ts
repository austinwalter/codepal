/**
 * Read tool - reads file contents with line numbers, supports images and PDFs.
 */

import { Tool, type ToolResult, type JSONSchema, type ImageContent, type DocumentContent, type TextContent } from "./base.ts";
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, extname } from "node:path";
import sharp from "sharp";
import { PDFParse } from "pdf-parse";

/** Supported image extensions and their MIME types */
const IMAGE_EXTENSIONS: Record<string, ImageContent["source"]["media_type"]> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

/** Maximum dimension for images (Anthropic recommendation) */
const MAX_IMAGE_DIMENSION = 1568;

export class ReadTool extends Tool {
  readonly name = "Read";

  readonly description = `Read file contents from the filesystem. Returns content with line numbers.
- Reads up to 2000 lines by default
- Lines are numbered starting at 1
- Long lines (>2000 chars) are truncated
- Use offset and limit for large files
- Supports images: PNG, JPG, GIF, WebP (auto-resized if too large)
- Supports PDFs: returns both native document and extracted text`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      file_path: {
        type: "string",
        description: "The absolute path to the file to read",
      },
      offset: {
        type: "integer",
        description: "Line number to start reading from (1-indexed, default: 1)",
      },
      limit: {
        type: "integer",
        description: "Maximum number of lines to read (default: 2000)",
      },
    },
    required: ["file_path"],
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const filePath = input.file_path as string;
    const offset = (input.offset as number) ?? 1;
    const limit = (input.limit as number) ?? 2000;

    // Check if file exists
    if (!existsSync(filePath)) {
      return this.error(`File not found: ${filePath}`);
    }

    try {
      // Check if it's a directory
      const stats = statSync(filePath);
      if (stats.isDirectory()) {
        return this.error(`Not a file: ${filePath}`);
      }

      // Check file type by extension
      const ext = extname(filePath).toLowerCase();

      // Check if it's a PDF
      if (ext === ".pdf") {
        return this.readPdf(filePath);
      }

      // Check if it's an image
      const mediaType = IMAGE_EXTENSIONS[ext];
      if (mediaType) {
        return this.readImage(filePath, mediaType);
      }

      // Read as text
      const content = readFileSync(filePath, "utf-8");
      const lines = content.split("\n");

      // Apply offset and limit (offset is 1-indexed)
      const startIdx = Math.max(0, offset - 1);
      const endIdx = startIdx + limit;
      const selectedLines = lines.slice(startIdx, endIdx);

      if (selectedLines.length === 0) {
        return this.success("(empty file)");
      }

      // Format with line numbers, truncate long lines
      const maxLineLength = 2000;
      const formatted = selectedLines.map((line, idx) => {
        const lineNum = startIdx + idx + 1;
        let lineContent = line;
        if (lineContent.length > maxLineLength) {
          lineContent = lineContent.slice(0, maxLineLength) + "...";
        }
        // Right-align line number in 6-char field, then tab
        return `${lineNum}\t${lineContent}`;
      });

      return this.success(formatted.join("\n"));
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.includes("EACCES") || err.message.includes("Permission denied")) {
          return this.error(`Permission denied: ${filePath}`);
        }
        if (err.message.includes("EISDIR") || err.message.includes("Is a directory")) {
          return this.error(`Not a file: ${filePath}`);
        }
      }
      return this.error(`Reading file: ${err}`);
    }
  }

  /**
   * Read and process an image file.
   */
  private async readImage(
    filePath: string,
    mediaType: ImageContent["source"]["media_type"]
  ): Promise<ToolResult> {
    try {
      const buffer = readFileSync(filePath);
      const image = sharp(buffer);
      const metadata = await image.metadata();

      let outputBuffer: Buffer;
      let outputMediaType = mediaType;

      // Resize if needed
      const width = metadata.width ?? 0;
      const height = metadata.height ?? 0;

      if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
        // Resize maintaining aspect ratio, convert to JPEG for smaller size
        outputBuffer = await image
          .resize(MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION, {
            fit: "inside",
            withoutEnlargement: true,
          })
          .jpeg({ quality: 85 })
          .toBuffer();
        outputMediaType = "image/jpeg";
      } else {
        // Keep original format
        outputBuffer = buffer;
      }

      const base64 = outputBuffer.toString("base64");

      const imageContent: ImageContent = {
        type: "image",
        source: {
          type: "base64",
          media_type: outputMediaType,
          data: base64,
        },
      };

      return this.success([imageContent], {
        originalWidth: width,
        originalHeight: height,
        resized: width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION,
      });
    } catch (err) {
      return this.error(`Reading image: ${err}`);
    }
  }

  /**
   * Read and process a PDF file.
   * Returns both native document content and extracted text.
   */
  private async readPdf(filePath: string): Promise<ToolResult> {
    try {
      const buffer = readFileSync(filePath);
      const filename = basename(filePath);

      // Extract text for fallback/preview using pdf-parse v2 API
      const parser = new PDFParse({ data: buffer });
      const textResult = await parser.getText();
      const extractedText = textResult.text.trim();
      const numPages = textResult.total;
      await parser.destroy();

      // Create native document content
      const documentContent: DocumentContent = {
        type: "document",
        source: {
          type: "base64",
          media_type: "application/pdf",
          data: buffer.toString("base64"),
        },
        title: filename,
      };

      // Create text content with extracted text
      const textContent: TextContent = {
        type: "text",
        text: `Extracted text from ${filename}:\n\n${extractedText}`,
      };

      return this.success([documentContent, textContent], {
        pages: numPages,
        title: filename,
      });
    } catch (err) {
      return this.error(`Reading PDF: ${err}`);
    }
  }
}
