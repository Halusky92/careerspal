import assert from "node:assert/strict";
import test from "node:test";
import { accountFileUrlRejection } from "./accountFile";

test("accepts the data URL the account CV upload creates", () => {
  assert.equal(
    accountFileUrlRejection("data:application/pdf;base64,JVBERi0x", "application/pdf"),
    null,
  );
});

test("accepts a data URL when the browser leaves the file type empty", () => {
  assert.equal(accountFileUrlRejection("data:;base64,JVBERi0x", "application/pdf"), null);
});

test("rejects remote, script, and HTML file URLs", () => {
  assert.ok(accountFileUrlRejection("javascript:alert(1)", "text/html"));
  assert.ok(accountFileUrlRejection("https://example.com/cv.pdf", "application/pdf"));
  assert.ok(accountFileUrlRejection("data:text/html;base64,PGh0bWw+", "text/html"));
  assert.ok(accountFileUrlRejection("data:image/svg+xml;base64,PHN2Zy8+", "image/svg+xml"));
  assert.ok(accountFileUrlRejection("data:text/html;base64,PGh0bWw+", "application/pdf"));
});
