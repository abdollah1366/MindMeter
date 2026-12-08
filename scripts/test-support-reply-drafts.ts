import assert from "node:assert/strict";
import { test } from "node:test";
import { ALL_FREQUENT_QUESTIONS } from "../src/data/support-topics";
import { suggestSupportReply } from "../src/lib/support-reply-drafts";

function faq(id: string) {
  const match = ALL_FREQUENT_QUESTIONS.find((item) => item.id === id);
  assert.ok(match);
  return {
    topic: match.topic as string,
    subject: match.question,
    status: "OPEN",
    priority: "NORMAL",
    paymentId: null as string | null,
    messages: [{ body: match.question, isStaff: false }],
  };
}

test("only the six allowed FAQs get a draft and no diagnosis, private data, or placeholders are inserted", () => {
  const allowed = new Set(["c1", "c3", "c7", "a1", "a3", "a5"]);
  const found = ALL_FREQUENT_QUESTIONS.filter(({ id }) => suggestSupportReply(faq(id))).map(({ id }) => id);
  assert.deepEqual(new Set(found), allowed);
  assert.match(suggestSupportReply(faq("c1")) ?? "", /کد تأیید یا رمز عبورتان را در تیکت نفرستید/u);
});

test("minor presentation differences match, not a different topic", () => {
  const input = faq("c3");
  input.subject = input.subject.replace(/ی/g, "ي").replace(/ک/g, "ك").replace("؟", " ?");
  assert.ok(suggestSupportReply(input));
  assert.equal(suggestSupportReply({ ...input, topic: "academy" }), undefined);
});

test("linked payment and explicit high priority always require a person", () => {
  const input = faq("a1");
  assert.equal(suggestSupportReply({ ...input, paymentId: "fake-payment" }), undefined);
  assert.equal(suggestSupportReply({ ...input, priority: "HIGH" }), undefined);
});

test("extra text, new replies or staff-originated messages are never matched", () => {
  const input = faq("c1");
  assert.equal(suggestSupportReply({ ...input, messages: [{ body: input.subject + "\nیک سؤال دیگر هم دارم.", isStaff: false }] }), undefined);
  assert.equal(suggestSupportReply({ ...input, messages: [...input.messages, { body: "پیگیری", isStaff: false }] }), undefined);
  assert.equal(suggestSupportReply({ ...input, messages: [{ body: input.subject, isStaff: true }] }), undefined);
  assert.equal(suggestSupportReply({ ...input, messages: [] }), undefined);
});

test("answered, closed and unknown tickets have no draft", () => {
  const input = faq("a5");
  assert.equal(suggestSupportReply({ ...input, status: "ANSWERED" }), undefined);
  assert.equal(suggestSupportReply({ ...input, status: "CLOSED" }), undefined);
  assert.equal(suggestSupportReply({ ...input, subject: "سؤال جدید", messages: [{ body: "سؤال جدید", isStaff: false }] }), undefined);
});
