import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const execute = promisify(execFile);

for (const multipart of [false, true]) {
  test(`downloadable Node example completes a ${multipart ? "multipart" : "single"} upload without forwarding its key to storage`, async () => {
    const content = Buffer.from("hello world!");
    const directory = await mkdtemp(join(tmpdir(), "mafolder-example-"));
    const file = join(directory, "hello.txt");
    await writeFile(file, content);
    const parts = new Map();
    let failure;
    let finalized = false;
    let origin;
    const secret = "test-only-secret";
    const server = createServer(async (request, response) => {
      try {
        const body = [];
        for await (const chunk of request) body.push(chunk);
        const bytes = Buffer.concat(body);
        response.setHeader("Content-Type", "application/json");
        if (request.url.startsWith("/upload/")) {
          assert.equal(request.headers.authorization, undefined);
          parts.set(Number(request.url.split("/").at(-1)), bytes);
          response.end("{}"); return;
        }
        assert.equal(request.headers.authorization, `Bearer ${secret}`);
        const path = request.url.replace("/api/developer/v1/", "");
        let result = {};
        if (path === "capabilities") result = { max_file_bytes: 100, max_bytes: 100, multipart_threshold: multipart ? 5 : 100, chunk_bytes: 3 };
        else if (path === "transfers") {
          assert.ok(request.headers["idempotency-key"]);
          assert.equal(JSON.parse(bytes).files[0].size, content.length);
          result = { data: { id: "transfer", share_url: `${origin}/t/public`, files: [{ id: "file" }] } };
        } else if (path.endsWith("/init")) result = multipart ? { uploadId: "upload", key: "file" } : { url: `${origin}/upload/1`, headers: {} };
        else if (path.endsWith("/sign")) result = { url: `${origin}/upload/${JSON.parse(bytes).partNumber}`, headers: {} };
        else if (path.endsWith("/complete")) assert.deepEqual(Buffer.concat([...parts].sort(([a], [b]) => a - b).map(([, bytes]) => bytes)), content);
        else if (path.endsWith("/finalize")) finalized = true;
        else if (path === "transfers/transfer") { assert.equal(finalized, true); result = { data: { state: "ready" } }; }
        else assert.fail(`Unexpected path ${path}`);
        response.end(JSON.stringify(result));
      } catch (error) { failure = error; response.statusCode = 500; response.end(JSON.stringify({ message: error.message })); }
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
    try {
      const { stdout } = await execute(process.execPath, [new URL("../public/examples/upload.mjs", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"), file], { env: { ...process.env, MAFOLDER_API_KEY: secret, MAFOLDER_API_BASE: `${origin}/api/developer/v1` } });
      if (failure) throw failure;
      assert.match(stdout, /Transfer state: ready/);
      assert.ok(stdout.includes(`${origin}/t/public`));
    } finally {
      await new Promise(resolve => server.close(resolve));
      await unlink(file); await rmdir(directory);
    }
  });
}
