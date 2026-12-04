import assert from "node:assert/strict";
import { test } from "node:test";
import { zodResolver } from "@hookform/resolvers/zod";
import { registerSchema } from "@nodedr-restaurant/types";

test("signup returns a form error for passwords shorter than eight characters", async () => {
  const result = await zodResolver(registerSchema)(
    {
      restaurantName: "Test Restaurant",
      branchName: "Main Branch",
      ownerName: "Test Owner",
      email: "owner@example.test",
      password: "short",
    },
    undefined,
    {
      criteriaMode: "firstError",
      fields: {},
      names: ["password"],
      shouldUseNativeValidation: false,
    },
  );

  assert.equal(
    result.errors.password?.message,
    "Password must be at least 8 characters",
  );
});
