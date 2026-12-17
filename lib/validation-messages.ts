import { z } from "zod";

// Zod's built-in wording ("Too small: expected string to have >=8 characters")
// is shown to people by routeError. A message set on a schema still wins.
z.config({ customError: issue => {
  if (issue.code === "too_small" && issue.origin === "string") return `Enter at least ${issue.minimum} character${Number(issue.minimum) === 1 ? "" : "s"}.`;
  if (issue.code === "too_big" && issue.origin === "string") return `Use no more than ${issue.maximum} characters.`;
  if (issue.code === "too_small" && issue.origin === "array") return `Add at least ${issue.minimum}.`;
  if (issue.code === "too_big" && issue.origin === "array") return `Use no more than ${issue.maximum}.`;
  if (issue.code === "too_small") return `Enter ${issue.minimum} or more.`;
  if (issue.code === "too_big") return `Enter ${issue.maximum} or less.`;
  if (issue.code === "invalid_type" && issue.input === undefined) return "This is required.";
  return undefined;
} });
