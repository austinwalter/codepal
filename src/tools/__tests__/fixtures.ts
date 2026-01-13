/**
 * Test fixtures for Codepal tool tests.
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Create a temporary directory for tests.
 * Returns cleanup function to remove the directory.
 */
export async function createTempDir(): Promise<{
  path: string;
  cleanup: () => Promise<void>;
}> {
  const path = await mkdtemp(join(tmpdir(), "codepal-test-"));
  return {
    path,
    cleanup: async () => {
      await rm(path, { recursive: true, force: true });
    },
  };
}

/**
 * Create a sample Python file for testing.
 */
export async function createSampleFile(dir: string): Promise<string> {
  const filePath = join(dir, "sample.py");
  const content = `def hello():
    print("Hello, World!")

def goodbye():
    print("Goodbye!")
`;
  await writeFile(filePath, content);
  return filePath;
}

/**
 * Sample file content for reference.
 */
export const SAMPLE_FILE_CONTENT = `def hello():
    print("Hello, World!")

def goodbye():
    print("Goodbye!")
`;
