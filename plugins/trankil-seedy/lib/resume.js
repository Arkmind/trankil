import { getResume } from "./jellyfin.js";
import { seedyContinue } from "./seedy-api.js";
import { orPlain } from "./seedy.js";

export const resumeItems = (ctx, seedy, limit) =>
  seedy?.session ? orPlain("continue watching", () => seedyContinue(ctx, limit), () => getResume(ctx, limit)) : getResume(ctx, limit);
