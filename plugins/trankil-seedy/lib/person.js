import { CARD_FIELDS, getItems } from "./jellyfin.js";
import { resumeItems } from "./resume.js";
import { seedyInfo } from "./seedy.js";

const MAX_ITEMS = 30;
const RESUME_SCAN = 30;

export const personPanel = async (ctx, person) => {
  const seedy = await seedyInfo(ctx).catch(() => null);
  const [credited, resume] = await Promise.all([
    getItems(ctx, {
      personIds: person.id,
      recursive: true,
      includeItemTypes: ["Movie", "Series"],
      fields: CARD_FIELDS,
      enableUserData: true,
      sortBy: "DatePlayed,ProductionYear",
      sortOrder: "Descending",
      limit: MAX_ITEMS,
    }),
    resumeItems(ctx, seedy, RESUME_SCAN).catch(() => null),
  ]);
  const items = (credited?.Items || []).filter((i) => i?.Id);
  if (!items.length) return null;
  const ids = new Set(items.map((i) => i.Id));
  const resumed = (resume?.Items || []).find((r) => ids.has(r?.Id) || ids.has(r?.SeriesId)) || null;
  const owner = resumed ? items.find((i) => i.Id === resumed.Id || i.Id === resumed.SeriesId) : items[0];
  const featured = resumed || owner;
  const others = items.filter((i) => i.Id !== owner.Id);
  return { person, featured, owner, others };
};
