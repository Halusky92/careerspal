import assert from "node:assert/strict";
import test from "node:test";
import { MAX_ACCOUNT_FILE_URL_CHARS, RESUME_MAX_BYTES, prepareAccountFileUrl, resumeMimeFromName, resumePayloadBytes } from "./accountFile";

const PDF = "data:application/pdf;base64,JVBERi0x";
const DOC = "data:application/msword;base64,0M8R4KGxAA";
const DOCX =
  "data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,UEsDBAA";

test("accepts PDF, DOC, and DOCX data URLs with matching content", () => {
  assert.deepEqual(prepareAccountFileUrl(PDF, "application/pdf"), { url: PDF });
  assert.deepEqual(prepareAccountFileUrl(DOC, "application/msword"), { url: DOC });
  assert.deepEqual(
    prepareAccountFileUrl(DOCX, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    { url: DOCX },
  );
});

test("accepts a PDF data URL when the browser leaves the file type empty", () => {
  const url = "data:;base64,JVBERi0x";
  assert.deepEqual(prepareAccountFileUrl(url, "application/pdf"), { url });
});

test("rejects a MIME type that does not match the file content", () => {
  const result = prepareAccountFileUrl("data:application/pdf;base64,UEsDBAA", "application/pdf");
  assert.equal("error" in result, true);
});

test("rejects remote, script, and HTML file URLs", () => {
  assert.equal("error" in prepareAccountFileUrl("javascript:alert(1)", "text/html"), true);
  assert.equal("error" in prepareAccountFileUrl("https://example.com/cv.pdf", "application/pdf"), true);
  assert.equal("error" in prepareAccountFileUrl("data:text/html;base64,PGh0bWw+", "text/html"), true);
  assert.equal("error" in prepareAccountFileUrl("data:image/svg+xml;base64,PHN2Zy8+", "image/svg+xml"), true);
  assert.equal("error" in prepareAccountFileUrl("data:text/html;base64,PGh0bWw+", "application/pdf"), true);
});

test("a résumé is PDF or Word, and .docx is not read as .doc", () => {
  assert.equal(resumeMimeFromName("cv.PDF", ""), "application/pdf");
  assert.equal(resumeMimeFromName("cv.docx", "application/msword"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  assert.equal(resumeMimeFromName("cv.doc", ""), "application/msword");
  assert.equal(resumeMimeFromName("cv.txt", "text/plain"), null);
  assert.equal(RESUME_MAX_BYTES, 5 * 1024 * 1024);
  assert.equal(resumePayloadBytes("data:application/pdf;base64,JVBERi0x"), 6);
});

test("rejects a data URL above 12MB", () => {
  const header = "data:application/pdf;base64,";
  const payload = "JVBERi0" + "A".repeat(MAX_ACCOUNT_FILE_URL_CHARS - header.length - 7);
  const accepted = prepareAccountFileUrl(header + payload, "application/pdf");
  assert.equal("url" in accepted && accepted.url.length, MAX_ACCOUNT_FILE_URL_CHARS);
  const rejected = prepareAccountFileUrl(header + payload + "A", "application/pdf");
  assert.equal("error" in rejected && rejected.error, "File is too large.");
});
