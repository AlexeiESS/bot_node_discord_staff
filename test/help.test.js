import { test } from "node:test";
import assert from "node:assert/strict";
import { helpEmbeds } from "../src/help.js";

test("help shows only the relevant staff sections", () => {
  const moderator = helpEmbeds();
  const staff = helpEmbeds({ staff: true });
  const owner = helpEmbeds({ staff: true, owner: true });
  assert.equal(moderator.length, 1);
  assert.equal(staff.length, 2);
  assert.equal(owner.length, 3);
  assert.match(moderator[0].fields[1].value, /\/close_ticket/);
  assert.match(staff[1].fields[1].value, /\/manage/);
  for (const embed of owner) {
    assert.ok(embed.title.length <= 256);
    assert.ok(embed.description.length <= 4096);
    assert.ok(embed.fields.every(field => field.name.length <= 256 && field.value.length <= 1024));
  }
});
