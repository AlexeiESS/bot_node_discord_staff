import { test } from "node:test";
import assert from "node:assert/strict";
import { hasModeratorRole } from "../src/access.js";

test("checks Discord role cache and raw interaction roles", async () => {
  const guild = { members: { fetch: async () => { throw new Error("unexpected fetch"); } } };
  const common = { inGuild: () => true, user: { id: "user" }, guild };
  assert.equal(await hasModeratorRole({ ...common, member: { roles: { cache: new Map([["role", true]]) } } }, "role"), true);
  assert.equal(await hasModeratorRole({ ...common, member: { roles: ["role"] } }, "role"), true);
});

test("fetches fresh membership and denies missing roles", async () => {
  const interaction = { inGuild: () => true, user: { id: "user" }, member: { roles: { cache: new Map() } }, guild: { members: { fetch: async () => ({roles:{cache:new Map([["role",true]])}}) } } };
  assert.equal(await hasModeratorRole(interaction,"role"), true);
  assert.equal(await hasModeratorRole(interaction,"other"), false);
  assert.equal(await hasModeratorRole(interaction,null), false);
});
