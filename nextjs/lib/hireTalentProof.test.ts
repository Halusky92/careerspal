import assert from "node:assert/strict";
import test from "node:test";
import { hireTalentLogos, isRealCompanyLogo } from "./hireTalentProof";

test("hire talent shows only stored company logos", () => {
  assert.equal(isRealCompanyLogo("https://cdn.example.com/acme.png"), true);
  assert.equal(isRealCompanyLogo("/logos/abnormal.png"), true);
  assert.equal(isRealCompanyLogo("https://www.google.com/s2/favicons?domain=acme.com&sz=128"), false);
  assert.equal(isRealCompanyLogo("https://www.commvault.com/wp-content/uploads/2025/05/favicon.png"), false);
  assert.equal(isRealCompanyLogo(""), false);
  assert.deepEqual(
    hireTalentLogos([
      { company: "Acme", logo: "https://cdn.example.com/acme.png" },
      { company: "Acme", logo: "https://cdn.example.com/acme.png" },
      { company: "No Mark", logo: "https://www.google.com/s2/favicons?domain=nomark.com&sz=128" },
      { company: "Beta", logo: "/logos/beta.png" },
    ]),
    [
      { name: "Acme", logo: "https://cdn.example.com/acme.png" },
      { name: "Beta", logo: "/logos/beta.png" },
    ],
  );
});
