import { tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { adminKey, hasSeerr } from "../lib/config.js";
import { getPublicInfo, getSessions, getStorage, getSystemInfo, getTasks } from "../lib/jellyfin.js";
import { seerrCount } from "../lib/seerr.js";
import { seedyMediaSummary, seedyRequestSummary, seedyStatus } from "../lib/seedy-api.js";
import { bytes, dayLabel, plural, timeLabel } from "../lib/format.js";
import { bar, footer, tag } from "../lib/ui.js";

const AUTH_ERROR = /HTTP 40[13]\b/;

const _value = (result) => (result?.status === "fulfilled" ? result.value : null);

const _streams = (tr, sessions, locale) => {
  const playing = (sessions || []).filter((s) => s?.NowPlayingItem);
  if (!playing.length) return { value: tKey(NS, "status.idle"), note: tKey(NS, "status.nobody"), good: false };
  const transcoding = playing.filter((s) => s?.PlayState?.PlayMethod === "Transcode").length;
  const note = transcoding
    ? plural(tr, "status.transcoding", transcoding, {}, locale)
    : playing.length === 1
      ? tKey(NS, "status.directOne")
      : playing.length === 2
        ? tKey(NS, "status.directBoth")
        : tKey(NS, "status.directAll");
  return { value: plural(tr, "status.streams", playing.length, {}, locale), note, good: !transcoding };
};

const _requests = (tr, count, locale) => {
  if (!count) return null;
  const pending = Number(count.pending) || 0;
  const open = pending + (Number(count.processing) || 0);
  return {
    value: plural(tr, "status.open", open, {}, locale),
    note: pending ? plural(tr, "status.needsOk", pending, {}, locale) : tKey(NS, "status.nothingWaiting"),
  };
};

const _seedyCount = async (ctx, session) => {
  const [titles, media] = await Promise.all([
    session.requests ? seedyRequestSummary(ctx).catch(() => null) : null,
    session.music || session.books ? seedyMediaSummary(ctx).catch(() => null) : null,
  ]);
  if (!titles && !media) return null;
  const manage = media?.canManage === true;
  const kinds = [media?.music, media?.books].filter(Boolean);
  const pending = (Number(titles?.pending) || 0) + (manage ? kinds.reduce((n, k) => n + (Number(k.pending) || 0), 0) : 0);
  const open = (Number(titles?.open) || 0) + kinds.reduce((n, k) => n + (Number(k.open) || 0), 0);
  return { pending, processing: Math.max(0, open - pending) };
};

const _count = (ctx, seedy) => {
  const session = seedy?.session;
  if (session && (session.requests || session.music || session.books)) {
    return _seedyCount(ctx, session).then((n) => n || (hasSeerr() ? seerrCount(ctx) : null));
  }
  return hasSeerr() ? seerrCount(ctx) : Promise.resolve(null);
};

const _storage = (storage) => {
  const seen = new Map();
  for (const library of storage?.Libraries || []) {
    for (const folder of library?.Folders || []) {
      const used = Number(folder?.UsedSpace);
      const free = Number(folder?.FreeSpace);
      if (!Number.isFinite(used) || !Number.isFinite(free) || used + free <= 0) continue;
      const key = folder.DeviceId || `${used}:${free}`;
      if (!seen.has(key)) seen.set(key, { used, total: used + free });
    }
  }
  const all = [...seen.values()];
  if (!all.length) return null;
  const used = all.reduce((n, d) => n + d.used, 0);
  const total = all.reduce((n, d) => n + d.total, 0);
  return { used, total, fraction: used / total };
};

const _scan = (tr, tasks, info, seedy, locale) => {
  const task = (tasks || []).find((t) => t?.Key === "RefreshLibrary");
  const result = task?.LastExecutionResult;
  const parts = [];
  if (result?.EndTimeUtc) {
    parts.push(tr("status.lastScan", { day: dayLabel(tr, result.EndTimeUtc, locale), time: timeLabel(result.EndTimeUtc, locale) }, locale));
  }
  const failed = result && result.Status && result.Status !== "Completed";
  if (failed) parts.push(tKey(NS, "status.scanFailed"));
  if (info?.HasPendingRestart) parts.push(tKey(NS, "status.restart"));
  if (info?.HasUpdateAvailable) parts.push(tKey(NS, "status.update"));
  if (seedy?.upToDate === false) parts.push(tKey(NS, "status.seedyUpdate"));
  if (seedy?.seerr?.state === "error") parts.push(tKey(NS, "status.seerrDown"));
  if (!failed && !info?.HasPendingRestart && seedy?.seerr?.state !== "error") parts.push(tKey(NS, "status.allGood"));
  return parts.join(" ");
};

const _tile = (label, value, note, accent = false) =>
  `<div class="tk-sd-stat"><div class="tk-m">${label}</div><div class="tk-sd-stat-v">${value}</div><div class="tk-m${accent ? " tk-sd-acc" : ""}">${note}</div></div>`;

export const renderStatus = async ({ ctx, tr, locale, auth, seedy = async () => null }) => {
  if (!auth) return "";
  const found = await seedy();
  const admin = Boolean(adminKey());
  const skip = Promise.resolve(null);
  const [info, sessions, storage, tasks, count, plugin] = await Promise.allSettled([
    admin ? getSystemInfo(ctx) : getPublicInfo(ctx),
    admin ? getSessions(ctx) : skip,
    admin ? getStorage(ctx) : skip,
    admin ? getTasks(ctx) : skip,
    _count(ctx, found),
    found?.present && admin ? seedyStatus(ctx) : skip,
  ]);
  const system = _value(info);
  const head = (online) =>
    `<div class="tk-row tk-sd-split"><h2 class="tk-h">${tKey(NS, "status.title")}</h2>${online ? tag(tKey(NS, "status.online")) : tag(tKey(NS, "status.offline"), "warm")}</div>`;
  const pluginInfo = _value(plugin);
  const version = String(pluginInfo?.pluginVersion || found?.version || "").slice(0, 20);
  const brand = version ? tr("status.version", { version }, locale) : tKey(NS, "brand");
  const src = admin ? footer([brand, tKey(NS, "status.admins")], tKey(NS, "status.dashboard"), "/admin/server") : footer([brand]);
  if (!system) {
    const refused = info.status === "rejected" && AUTH_ERROR.test(String(info.reason?.message || ""));
    const up = refused && admin ? await getPublicInfo(ctx).then(() => true, () => false) : false;
    return widget({ kind: "seedy-status", label: tKey(NS, "status.title"), body: `${head(up)}<p class="tk-m">${up ? tKey(NS, "status.keyRefused") : tKey(NS, "status.unreachable")}</p>`, src });
  }
  const streams = admin ? _streams(tr, _value(sessions), locale) : null;
  const requests = _requests(tr, _value(count), locale);
  const disk = _storage(_value(storage));
  const tiles = [streams ? _tile(tKey(NS, "status.playing"), streams.value, streams.note, streams.good) : "", requests ? _tile(tKey(NS, "status.requests"), requests.value, requests.note) : ""]
    .filter(Boolean)
    .join("");
  const diskBlock = disk
    ? `<div><div class="tk-row tk-sd-split tk-sd-small"><span>${tKey(NS, "status.storage")}</span><span class="tk-m">${tr("status.disk", { used: bytes(disk.used, locale), total: bytes(disk.total, locale) }, locale)}</span></div>${bar(disk.fraction, "tk-sd-gap")}</div>`
    : "";
  const body = `${head(true)}${tiles ? `<div class="tk-sd-grid tk-sd-grid2">${tiles}</div>` : ""}${diskBlock}${admin ? `<p class="tk-m">${_scan(tr, _value(tasks), system, pluginInfo, locale)}</p>` : ""}`;
  return widget({ kind: "seedy-status", label: tKey(NS, "status.title"), body, src });
};
