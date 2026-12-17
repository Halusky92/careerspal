import assert from "node:assert/strict";
import test from "node:test";
import { detectEmploymentType } from "./employmentType";

test("a deal-desk sentence about contracting is not a contract job", () => {
  assert.equal(
    detectEmploymentType({
      title: "Senior Manager, Global Deal Desk",
      description: "True-up provisions are documented in the quoting and contracting process. This is a full-time role.",
    }).type,
    "Full-time",
  );
});

test("an explicit contract role stays Contract", () => {
  assert.equal(detectEmploymentType({ title: "Contract Operations Manager" }).type, "Contract");
  assert.equal(
    detectEmploymentType({ description: "This is a 6-month contract." }).type,
    "Contract",
  );
});

test("an independent contractor and a contract position are Contract", () => {
  assert.equal(detectEmploymentType({ description: "You will work as an independent contractor." }).type, "Contract");
  assert.equal(detectEmploymentType({ title: "Operations Manager", headerText: "Contract" }).type, "Contract");
});

test("contract negotiations do not make a full-time role a contract", () => {
  assert.equal(
    detectEmploymentType({
      title: "Revenue Operations Partner",
      headerText: "Full-time",
      description: "Own contract negotiations with vendors. Employment type is full-time.",
    }).type,
    "Full-time",
  );
});

test("a contractor privacy-policy URL does not turn a full-time role into a contract", () => {
  assert.equal(
    detectEmploymentType({
      title: "Product Operations Manager",
      headerText: "Full-time",
      description:
        "Read the Global Applicant Privacy Policy https://cdn.openai.com/policies/global-employee-and-contractor-privacy-policy.pdf before applying.",
    }).type,
    "Full-time",
  );
});

test("accepted internship experience does not make the role an internship", () => {
  assert.equal(
    detectEmploymentType({
      title: "Product Operations Analyst",
      description: "Could include projects or internship experience. Strong organizational skills.",
    }).type,
    null,
  );
  assert.equal(detectEmploymentType({ title: "Operations Intern" }).type, "Internship");
  assert.equal(
    detectEmploymentType({ description: "This is an internship. You will support the operations team." }).type,
    "Internship",
  );
});

test("accepted freelance experience does not make the role freelance", () => {
  assert.equal(
    detectEmploymentType({
      title: "Marketing Automation Specialist",
      headerText: "Full-time",
      description: "Freelance, agency, in-house, and self-directed work all count equally.",
    }).type,
    "Full-time",
  );
});

test("customer contracts, contract negotiation, and contract management stay full-time", () => {
  assert.equal(
    detectEmploymentType({
      title: "Deal Desk Manager",
      headerText: "Full-time",
      description:
        "Coach the team on customer contracts, contract negotiation, and contract management. The role is full-time.",
    }).type,
    "Full-time",
  );
});

test("a titled fixed-term engagement stays temporary", () => {
  assert.equal(
    detectEmploymentType({
      title: "Deal Desk Manager (Fixed-Term)",
      description: "This is a fixed-term opportunity for 3 months. Coach the team on contract objection-handling.",
    }).type,
    "Temporary",
  );
});

test("a bare contract word in the body does not beat full-time", () => {
  assert.equal(
    detectEmploymentType({
      title: "Payment Operations Analyst",
      description: "You will review the vendor contract. The role is full-time.",
    }).type,
    "Full-time",
  );
});
