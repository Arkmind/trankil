import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-seedy");
const { command, routeQuery, refreshLibrary } = mod;
command.t = makeTranslate(bank);
const frBank = await readLocale("trankil-seedy", "fr");

const JF = "http://192.168.1.10:8096";
const SEERR = "http://192.168.1.10:5055";
const KEY = "jf-secret-key";
const SEERR_KEY = "seerr-secret-key";
const TOKEN = "seedy-user-token-0123456789abcdef";
const PERSONAL = "5eed5eed0123456789abcdef5eed5eed";
const ADMIN_ONLY = new Set(["/Users", "/System/Info", "/Sessions", "/System/Info/Storage", "/ScheduledTasks"]);
const MBID = "056e4f3e-d505-4dad-8ec1-d04f521cbb56";
const id = (n) => n.toString(16).padStart(32, "0");
const USER = id(0xabc);
const TAG = "0123456789abcdef0123456789abcdef";

const SETTINGS = {
  serverUrl: JF,
  apiKey: KEY,
  userId: USER,
  publicUrl: "https://seedy.home",
  seerrUrl: SEERR,
  seerrKey: SEERR_KEY,
  showEveryone: "false",
};

const IDS = {
  stardust: id(1),
  daredevil: id(2),
  theory: id(3),
  discovery: id(4),
  hobbit: id(5),
  hobbitAudio: id(6),
  home: id(7),
  kin: id(8),
  s1: id(20),
  e3: id(23),
  e4: id(24),
  e5: id(25),
  e6: id(26),
  daftPunk: id(40),
  charlie: id(50),
  eddie: id(51),
  bride: id(60),
  bigFish: id(61),
};

const ticks = (seconds) => seconds * 1e7;

const ITEMS = {
  [IDS.stardust]: {
    Id: IDS.stardust, Name: "Stardust", Type: "Movie", ProductionYear: 2007, RunTimeTicks: ticks(7620), Genres: ["Fantasy"],
    ImageTags: { Primary: TAG, Thumb: TAG }, BackdropImageTags: [TAG], ProviderIds: { Tmdb: "2270" },
    UserData: { PlaybackPositionTicks: ticks(2832), Played: false, IsFavorite: true },
    MediaSources: [{ MediaStreams: [
      { Type: "Video", Codec: "hevc", Height: 1080, Width: 1920 },
      { Type: "Audio", Language: "fre", Channels: 6, ChannelLayout: "5.1", IsDefault: true },
      { Type: "Subtitle", Language: "eng" },
    ] }],
  },
  [IDS.daredevil]: { Id: IDS.daredevil, Name: "Daredevil", Type: "Series", ProductionYear: 2015, ChildCount: 3, Genres: ["Drama"], ImageTags: { Primary: TAG }, BackdropImageTags: [TAG], UserData: {} },
  [IDS.theory]: { Id: IDS.theory, Name: "The Theory of Everything", Type: "Movie", ProductionYear: 2014, RunTimeTicks: ticks(7380), ImageTags: { Primary: TAG }, UserData: {} },
  [IDS.discovery]: {
    Id: IDS.discovery, Name: "Discovery", Type: "MusicAlbum", AlbumArtist: "Daft Punk", AlbumArtists: [{ Name: "Daft Punk", Id: IDS.daftPunk }],
    ProductionYear: 2001, ChildCount: 14, ImageTags: { Primary: TAG }, ProviderIds: { MusicBrainzAlbumArtist: MBID },
  },
  [IDS.hobbit]: {
    Id: IDS.hobbit, Name: "The Hobbit", Type: "Book", Path: "/books/tolkien/the-hobbit.epub", ImageTags: { Primary: TAG },
    People: [{ Name: "J. R. R. Tolkien", Type: "Author" }], UserData: { Played: false },
  },
  [IDS.hobbitAudio]: {
    Id: IDS.hobbitAudio, Name: "The Hobbit", Type: "AudioBook", RunTimeTicks: ticks(36000), ImageTags: { Primary: TAG },
    Chapters: [0, 3000, 6000, 9000, 12000, 15000, 18000, 21000, 24000].map((s) => ({ StartPositionTicks: ticks(s) })),
    UserData: { PlaybackPositionTicks: ticks(12960) },
  },
};

const INDEX = [
  ...Object.values(ITEMS),
  { Id: IDS.home, Name: "Home", Type: "Movie", ProductionYear: 2009 },
  { Id: IDS.kin, Name: "Kin", Type: "Series", ProductionYear: 2023 },
];

const PEOPLE = [
  { Id: IDS.charlie, Name: "Charlie Cox" },
  { Id: IDS.eddie, Name: "Eddie Redmayne" },
  { Id: id(52), Name: "Zendaya" },
];

const episode = (eid, n, extra = {}) => ({
  Id: eid, Name: `Episode ${n}`, Type: "Episode", SeriesName: "Daredevil", SeriesId: IDS.daredevil, SeasonId: IDS.s1,
  ParentIndexNumber: 1, IndexNumber: n, RunTimeTicks: ticks(3000 + n * 60), ImageTags: { Primary: TAG }, UserData: { Played: n < 4 }, ...extra,
});

const SEASON = [
  episode(id(21), 1), episode(id(22), 2), episode(IDS.e3, 3),
  episode(IDS.e4, 4, { UserData: { Played: false, PlaybackPositionTicks: ticks(1200) } }),
  episode(IDS.e5, 5), episode(IDS.e6, 6),
];

const MOVIE_9876 = {
  id: 9876, title: "Casanova", releaseDate: "2005-12-25", runtime: 112, posterPath: "/casanova.jpg",
  credits: { cast: [{ name: "Heath Ledger" }, { name: "Sienna Miller" }, { name: "Charlie Cox" }], crew: [{ job: "Director", name: "Lasse Hallström" }] },
  mediaInfo: null,
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const _jellyfin = (url, init, opts) => {
  const auth = init?.headers?.Authorization || "";
  if (opts.jellyfinDown) return json({ error: "down" }, 500);
  if (url.pathname === "/Seedy/Client") {
    if (opts.seedyDown) return json({ error: "bad gateway" }, 502);
    return opts.seedy ? { name: "Seedy", accent: "#ff9fff", version: "1.2.0", api: opts.seedyApi ?? 1 } : json({}, 404);
  }
  if (url.pathname === "/System/Info/Public") return { ServerName: "home", Version: "10.11.0", Id: "abc" };
  if (url.pathname.startsWith("/Seedy/") || url.pathname === "/Users/Me") return _seedy(url, init, opts);
  const personal = auth.includes(`Token="${PERSONAL}"`);
  if (!auth.includes(`Token="${KEY}"`) && !personal) return json({}, 401);
  const p = url.pathname;
  const q = url.searchParams;
  if (personal && ADMIN_ONLY.has(p)) {
    opts.forbidden = [...(opts.forbidden || []), p];
    return json({ title: "Forbidden" }, 403);
  }
  if (p === "/Items" && q.get("fields") === "OriginalTitle") return { Items: INDEX };
  if (p === "/Items" && q.get("includeItemTypes") === "Person") {
    opts.personPages = (opts.personPages || 0) + 1;
    if (opts.peopleDown) return json({ error: "slow" }, 500);
    const start = Number(q.get("startIndex")) || 0;
    const people = opts.people || PEOPLE;
    return { Items: people.slice(start, start + Number(q.get("limit"))) };
  }
  if (p === "/Persons" && q.get("searchTerm")) return { Items: q.get("searchTerm") === "charlie cox" ? [{ Id: IDS.charlie, Name: "Charlie Cox" }] : [] };
  if (/^\/Items\/[0-9a-f]{32}\/Images\/(Primary|Backdrop|Thumb)$/.test(p)) {
    return new Response(new Uint8Array([0xff, 0xd8, 0xff]), { status: 200, headers: { "Content-Type": "image/jpeg" } });
  }
  if (/^\/Items\/[0-9a-f]{32}\/Similar$/.test(p)) {
    return { Items: [
      { Id: IDS.bride, Name: "The Princess Bride", Type: "Movie", ProductionYear: 1987, BackdropImageTags: [TAG] },
      { Id: IDS.bigFish, Name: "Big Fish", Type: "Movie", ProductionYear: 2003, BackdropImageTags: [TAG] },
    ] };
  }
  const item = p.match(/^\/Items\/([0-9a-f]{32})$/);
  if (item) return ITEMS[item[1]] ? ITEMS[item[1]] : json({}, 404);
  if (p === "/Shows/NextUp") return { Items: opts.caughtUp ? [] : [SEASON[3]] };
  if (p === `/Shows/${IDS.daredevil}/Episodes`) return { Items: SEASON };
  if (p === "/UserItems/Resume") {
    return { Items: [SEASON[3], { ...ITEMS[IDS.theory], UserData: { PlaybackPositionTicks: ticks(3660) } }, ITEMS[IDS.stardust]] };
  }
  if (p === "/Items/Latest") {
    return [
      { Id: id(70), Name: "Paper Lanterns", Type: "Movie", DateCreated: opts.recent, BackdropImageTags: [TAG] },
      { Id: id(71), Name: "Season 2", Type: "Season", SeriesName: "Kin", IndexNumber: 2, DateCreated: opts.recent, ImageTags: { Primary: TAG } },
      { Id: id(72), Name: "Random Access Memories", Type: "MusicAlbum", DateCreated: opts.recent },
      { Id: id(73), Name: "Old thing", Type: "Movie", DateCreated: "2020-01-01T00:00:00Z" },
    ];
  }
  if (p === "/Items" && q.get("parentId") === IDS.discovery) {
    return { Items: [
      { Name: "One More Time", IndexNumber: 1, RunTimeTicks: ticks(320) },
      { Name: "Aerodynamic", IndexNumber: 2, RunTimeTicks: ticks(207) },
      { Name: "Digital Love", IndexNumber: 3, RunTimeTicks: ticks(298) },
      { Name: "Harder, Better, Faster, Stronger", IndexNumber: 4, RunTimeTicks: ticks(224) },
    ] };
  }
  if (p === "/Items" && q.get("albumArtistIds")) return { Items: [], TotalRecordCount: 3 };
  if (p === "/Items" && q.get("isFavorite") === "true") {
    return { Items: [ITEMS[IDS.stardust], { ...ITEMS[IDS.daredevil], ProviderIds: { Tmdb: "61889" } }] };
  }
  if (p === "/Items" && q.get("isPlayed") === "true") {
    return { Items: [
      ...[1, 2, 3, 4, 5, 6].map(() => ({ Type: "Episode", SeriesName: "Daredevil", RunTimeTicks: ticks(3000), UserData: { LastPlayedDate: "2026-03-14T21:00:00Z" } })),
      { Type: "Episode", SeriesName: "Kin", RunTimeTicks: ticks(3000), UserData: { LastPlayedDate: "2026-05-01T21:00:00Z" } },
      { Type: "Movie", RunTimeTicks: ticks(7200), UserData: { LastPlayedDate: "2026-07-01T21:00:00Z" } },
      { Type: "Movie", RunTimeTicks: ticks(7200), UserData: { LastPlayedDate: "2025-07-01T21:00:00Z" } },
    ] };
  }
  if (p === "/Items" && q.get("ids")) return { Items: q.get("ids").split(",").map((i) => ITEMS[i] || INDEX.find((item) => item.Id === i)).filter(Boolean) };
  if (p === "/Items" && q.get("searchTerm")) return { Items: q.get("searchTerm") === "charlie cox" ? [] : [ITEMS[IDS.stardust]] };
  if (p === "/Items" && q.get("personIds")) return { Items: [ITEMS[IDS.stardust], ITEMS[IDS.theory], ITEMS[IDS.daredevil]] };
  if (p === "/Users") return [{ Id: "00000000-0000-0000-0000-000000000abc", Name: "Sam" }, { Id: id(0xdef), Name: "Guest" }];
  if (p === "/System/Info") return { ServerName: "home", Version: "10.11.0", HasPendingRestart: false, HasUpdateAvailable: false };
  if (p === "/Sessions") {
    return [
      { NowPlayingItem: { Name: "A" }, PlayState: { PlayMethod: "DirectPlay" } },
      { NowPlayingItem: { Name: "B" }, PlayState: { PlayMethod: "DirectPlay" } },
      { PlayState: {} },
    ];
  }
  if (p === "/System/Info/Storage") {
    return { Libraries: [
      { Name: "Movies", Folders: [{ Path: "/m", UsedSpace: 7.2e12, FreeSpace: 4.8e12, DeviceId: "sda" }] },
      { Name: "Shows", Folders: [{ Path: "/s", UsedSpace: 7.2e12, FreeSpace: 4.8e12, DeviceId: "sda" }] },
    ] };
  }
  if (p === "/ScheduledTasks") return [{ Key: "RefreshLibrary", LastExecutionResult: { EndTimeUtc: "2026-12-20T06:00:00Z", Status: "Completed" } }];
  if (/^\/UserFavoriteItems\/[0-9a-f]{32}$/.test(p)) return { IsFavorite: init?.method === "POST" };
  throw new Error(`Unexpected Jellyfin call in test: ${p}?${q}`);
};

const SEEDY_CSV = [
  "started,stopped,profile,kind,title,item,library,device,app,watched_minutes,progress_percent,finished,how,transcode_reasons,bitrate_mbps",
  ...[1, 2, 3, 4, 5].map((n) => `2026-03-14 2${n}:00,2026-03-14 2${n}:50,"Sam",show,"Daredevil","Episode ${n}","Shows","TV","Seedy",50.0,100,yes,direct play,,`),
  '2026-03-15 21:00,2026-03-15 21:50,"Sam",show,"Kin","Pilot","Shows","TV","Seedy",48.0,100,yes,direct play,,',
  '2026-07-01 20:00,2026-07-01 22:00,"Sam",movie,"Stardust","Stardust","Movies","TV","Seedy",130.0,100,yes,direct play,,',
  '2026-07-02 20:00,2026-07-02 21:00,"Sam",music,"Discovery","One More Time","Music","Phone","Seedy",600.0,100,yes,direct play,,',
  '2025-12-30 20:00,2025-12-30 22:00,"Sam",movie,"Big Fish","Big Fish","Movies","TV","Seedy",120.0,100,yes,direct play,,',
].join("\r\n");

const _seedy = (url, init, opts) => {
  const auth = init?.headers?.Authorization || "";
  const p = url.pathname;
  const q = url.searchParams;
  opts.seedyCalls = [...(opts.seedyCalls || []), p];
  const personal = auth.includes(`Token="${PERSONAL}"`);
  if (p === "/Users/Me" && auth.includes(`Token="${KEY}"`)) return json({ title: "Bad Request" }, opts.keyCheckDown ? 503 : 400);
  if (p === "/Users/Me" && personal) {
    if (opts.keyCheckDown) return json({}, 503);
    return opts.keyOwner === "guest" ? { Id: "00000000-0000-0000-0000-000000000def", Name: "Guest" } : { Id: "00000000-0000-0000-0000-000000000abc", Name: "Sam" };
  }
  if (p.startsWith("/Seedy/Admin/")) {
    if (personal) {
      opts.forbidden = [...(opts.forbidden || []), p];
      return json({ title: "Forbidden" }, 403);
    }
    if (!auth.includes(`Token="${KEY}"`)) return json({}, 401);
    if (p === "/Seedy/Admin/Status") return { pluginVersion: "1.2.0", latestVersion: "1.3.0", upToDate: false, seerr: { state: "connected" }, playLog: { enabled: true, plays: 9 } };
    if (p === "/Seedy/Admin/Stats/Export") {
      opts.exportQuery = q.toString();
      return new Response(`\uFEFF${SEEDY_CSV}`, { status: 200, headers: { "Content-Type": "text/csv" } });
    }
    throw new Error(`Unexpected Seedy admin call in test: ${p}?${q}`);
  }
  if (!(auth.includes(`Token="${TOKEN}"`) || personal) || opts.tokenBad) return json({ title: "Unauthorized" }, 401);
  if (p === "/Users/Me") return { Id: opts.otherUser ? "00000000-0000-0000-0000-000000000def" : "00000000-0000-0000-0000-000000000abc", Name: opts.otherUser ? "Guest" : "Sam" };
  if (p === "/Seedy/Me") {
    return {
      isAdmin: true,
      requests: { connected: true, canRequest: true, allow4k: true },
      media: { music: true, books: true, formats: ["ebook", "audiobook"], bookRoutes: { ebook: "readarr", audiobook: "readarr" } },
      historyEnabled: true,
    };
  }
  if (p === "/Seedy/Home/Continue") {
    opts.continueQuery = q.toString();
    return { Items: [
      { Id: id(90), Name: "Pilot", Type: "Episode", SeriesName: "Kin", SeriesId: IDS.kin, ParentIndexNumber: 2, IndexNumber: 1, RunTimeTicks: ticks(3000), ImageTags: { Primary: TAG }, UserData: { PlaybackPositionTicks: ticks(2280) } },
      { ...ITEMS[IDS.theory], UserData: { PlaybackPositionTicks: ticks(3660) } },
    ] };
  }
  if (p === `/Seedy/Reading/${IDS.hobbit}`) {
    return { ItemId: IDS.hobbit, Locator: "epubcfi(/6/14)", Percent: 36.4, Chapter: "Riddles in the Dark", ChapterIndex: 7, ChapterCount: 19, Finished: false, UpdatedAt: new Date(Date.now() - 3600e3).toISOString() };
  }
  if (p === `/Seedy/Audiobooks/${IDS.hobbitAudio}`) {
    return { Item: { ...ITEMS[IDS.hobbitAudio], UserData: { PlaybackPositionTicks: ticks(12960), LastPlayedDate: "2026-01-02T10:00:00Z" } }, Parts: [] };
  }
  if (p === "/Seedy/Requests/Mine") {
    return { open: 2, results: [
      { requestId: 1, tmdbId: 111, mediaType: "movie", title: "Paper Lanterns", posterPath: "/pl.jpg", status: "available", requestStatus: "completed", requestedAt: opts.monday },
      { requestId: 2, tmdbId: 222, mediaType: "tv", title: "Kin", posterPath: "/kin.jpg", status: "processing", requestStatus: "approved", seasons: [3], download: { fraction: 0.62 }, requestedAt: opts.tuesday },
    ] };
  }
  if (p === "/Seedy/MediaRequests") {
    opts.mediaQuery = q.toString();
    return { total: 3, results: [
      { id: "m1", kind: "music", mode: "albums", title: "Homework", subtitle: "Daft Punk", coverUrl: "https://coverartarchive.org/release-group/abc/front-250", status: "downloading", progress: 0.5, requestedAt: opts.recent },
      { id: "b1", kind: "book", mode: "book", title: "The Silmarillion", subtitle: "J. R. R. Tolkien", status: "pending", requestedAt: opts.monday },
      { id: "b2", kind: "book", mode: "book", title: "Gone Book", status: "cancelled", requestedAt: opts.recent },
    ] };
  }
  if (p === "/Seedy/Requests/Search") {
    opts.searchQuery = q.get("query");
    if (q.get("query") === "casanova") {
      return { results: [
        { tmdbId: 5555, mediaType: "movie", title: "Casanova", year: "2015", status: "none", posterPath: "/c2.jpg" },
        { tmdbId: 9876, mediaType: "movie", title: "Casanova", year: "2005", status: "none", posterPath: "/casanova.jpg" },
      ] };
    }
    if (q.get("query") === "charlie cox") return { results: [{ tmdbId: 9877, mediaType: "movie", title: "King of Thieves", status: "none", posterPath: "/kot.jpg" }, { tmdbId: 2270, mediaType: "movie", title: "Stardust", status: "available" }] };
    return { results: [] };
  }
  if (p === "/Seedy/Requests/Media/movie/9876") {
    return {
      tmdbId: 9876, mediaType: "movie", title: "Casanova", releaseDate: "2005-12-25", runtime: 112, posterPath: "/casanova.jpg", status: opts.requested ? "pending" : "none",
      cast: [{ name: "Heath Ledger", character: "Casanova" }, { name: "Sienna Miller" }, { name: "Charlie Cox", character: "Giovanni Bruni" }], crew: [{ job: "Director", name: "Lasse Hallström" }],
    };
  }
  if (p === "/Seedy/Requests/Options/movie") return { can4k: true, autoApprove: false, autoApprove4k: false };
  if (p === "/Seedy/Requests" && init?.method === "POST") {
    opts.seedyPosted = JSON.parse(init.body);
    return { status: "pending" };
  }
  if (p === "/Seedy/Requests/Summary") return { canViewAll: true, canManage: true, open: 2, pending: 1 };
  if (p === "/Seedy/MediaRequests/Summary") return { canManage: true, music: { enabled: true, open: 1, pending: 0 }, books: { enabled: true, open: 1, pending: 1 } };
  if (p === `/Seedy/MediaRequests/Music/Artists/${MBID}`) {
    return { artist: { mbid: MBID, name: "Daft Punk" }, albumsOnServer: 1, watching: false, releases: [
      { mbid: "a1", title: "Discovery", type: "album", status: "server", upcoming: false },
      { mbid: "a2", title: "Homework", type: "album", status: "none", upcoming: false },
      { mbid: "a3", title: "Human After All", type: "album", status: "none", upcoming: false },
      { mbid: "a4", title: "Alive 2007", type: "album", status: "none", upcoming: false, secondary: ["live"] },
      { mbid: "a5", title: "Get Lucky", type: "single", status: "none", upcoming: false },
      { mbid: "a6", title: "Next One", type: "album", status: "none", upcoming: true },
    ] };
  }
  throw new Error(`Unexpected Seedy call in test: ${p}?${q}`);
};

const _seerr = (url, init, opts) => {
  if (init?.headers?.["X-Api-Key"] !== SEERR_KEY) return json({}, 403);
  const p = url.pathname.replace(/^\/api\/v1/, "");
  const q = url.searchParams;
  if (p === "/user") return { results: [{ id: 1, displayName: "Admin" }, { id: 4, displayName: "Sam", jellyfinUserId: USER }] };
  if (p === "/search") {
    const term = q.get("query");
    if (term === "casanova") {
      return { results: [
        { id: 5555, mediaType: "movie", title: "Casanova", releaseDate: "2015-01-01", posterPath: "/c2.jpg" },
        { id: 9876, mediaType: "movie", title: "Casanova", releaseDate: "2005-12-25", posterPath: "/casanova.jpg" },
      ] };
    }
    if (term === "charlie cox") return { results: [{ id: 77, mediaType: "person", name: "Charlie Cox" }] };
    return { results: [] };
  }
  if (p === "/movie/9876") return opts.requested ? { ...MOVIE_9876, mediaInfo: { status: 2 } } : MOVIE_9876;
  if (p === "/movie/111") return { id: 111, title: "Paper Lanterns", posterPath: "/pl.jpg" };
  if (p === "/tv/222") return { id: 222, name: "Kin", posterPath: "/kin.jpg" };
  if (p === "/tv/333") return { id: 333, name: "Boardwalk Empire", posterPath: "/be.jpg" };
  if (p === "/movie/444") return { id: 444, title: "Northbound", releaseDate: "2027-03-12", backdropPath: "/nb.jpg" };
  if (p === "/person/77/combined_credits") {
    return { cast: [
      { id: 2270, mediaType: "movie", title: "Stardust", popularity: 50, mediaInfo: { status: 5 } },
      { id: 9876, mediaType: "movie", title: "Casanova", popularity: 20, posterPath: "/casanova.jpg" },
      { id: 333, mediaType: "tv", name: "Boardwalk Empire", popularity: 30, posterPath: "/be.jpg", mediaInfo: { status: 2 } },
      { id: 9877, mediaType: "movie", title: "King of Thieves", popularity: 10, posterPath: "/kot.jpg" },
    ] };
  }
  if (p === "/request" && init?.method === "POST") {
    opts.posted = { body: JSON.parse(init.body), user: init.headers["X-Api-User"] };
    return { id: 99, status: 1 };
  }
  if (p === "/request") {
    opts.requestQuery = q.toString();
    return { results: [
      { id: 1, type: "movie", status: 2, createdAt: opts.monday, media: { tmdbId: 111, status: 5 } },
      { id: 2, type: "tv", status: 2, createdAt: opts.monday, seasons: [{ seasonNumber: 3 }], media: { tmdbId: 222, status: 3, downloadStatus: [{ size: 100, sizeLeft: 38 }] } },
      { id: 3, type: "tv", status: 1, createdAt: opts.monday, media: { tmdbId: 333, status: 2 } },
    ] };
  }
  if (p === "/request/count") return { pending: 1, processing: 2, approved: 4 };
  if (p === "/settings/radarr") return [{ id: 1, is4k: false }, { id: 2, is4k: true }];
  if (p === "/discover/watchlist") {
    return { results: [
      { tmdbId: 61889, mediaType: "tv", title: "Daredevil" },
      { tmdbId: 9876, mediaType: "movie", title: "Casanova" },
      { tmdbId: 444, mediaType: "movie", title: "Northbound" },
    ] };
  }
  throw new Error(`Unexpected Seerr call in test: ${p}?${q}`);
};

const DAY = 24 * 60 * 60 * 1000;

const server = (extra = {}) => {
  const opts = {
    recent: new Date(Date.now() - DAY).toISOString(),
    monday: new Date(Date.now() - 2 * DAY).toISOString(),
    tuesday: new Date(Date.now() - 1.5 * DAY).toISOString(),
    ...extra,
  };
  const fetch = fakeFetch([
    [/^http:\/\/192\.168\.1\.10:8096\//, (href, init) => _jellyfin(new URL(href), init, opts)],
    [/^http:\/\/192\.168\.1\.10:5055\//, (href, init) => _seerr(new URL(href), init, opts)],
  ]);
  fetch.opts = opts;
  return fetch;
};

const setup = async (settings = {}, fetch = server()) => {
  slot.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
  slot.configure({ ...SETTINGS, ...settings });
  await refreshLibrary({ fetch }, { force: true });
  return fetch;
};

const render = async (query, { authenticated = true, fetch = server(), locale = "en-US", translations = bank } = {}) => {
  const out = await slot.execute(query, fakeContext({ fetch, authenticated, locale }));
  return { html: resolveTemplates(out.html, translations), raw: out.html, fetch };
};

const expectClean = (html) => {
  expect(html).not.toContain("{{ t:");
  expect(html).not.toContain("trankil-seedy-slot.");
  expect(html).not.toContain("192.168.1.10");
  expect(html).not.toContain(KEY);
  expect(html).not.toContain(SEERR_KEY);
  expect(html).not.toContain(TOKEN);
  expect(html).not.toContain(PERSONAL);
};

const route = async (method, path, { query = {}, body, authenticated = true, headers = {} } = {}) => {
  const r = routes.find((x) => x.method === method && x.path === path);
  const url = new URL(`http://localhost/api/plugin/trankil-seedy${path}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const init =
    body === undefined
      ? { method: method.toUpperCase(), headers }
      : { method: method.toUpperCase(), headers: { "Content-Type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) };
  return r.handler(new Request(url, init), { authenticated });
};

beforeEach(async () => {
  await setup();
});

afterEach(() => {
  slot.configure({ ...SETTINGS });
});

describe("trankil-seedy triggers", () => {
  test.each([
    ["stardust", "title"],
    ["Stardust", "title"],
    ["stardust 2007", "title"],
    ["stardust on seedy", "title"],
    ["continue watching", "continue"],
    ["Continue Watching on Seedy", "continue"],
    ["reprendre la lecture", "continue"],
    ["daredevil next episode", "next"],
    ["next episode of daredevil", "next"],
    ["daredevil prochain épisode", "next"],
    ["something like stardust", "similar"],
    ["movies like Stardust", "similar"],
    ["daft punk discovery", "album"],
    ["discovery by daft punk", "album"],
    ["the hobbit", "book"],
    ["hobbit", "book"],
    ["casanova 2005", "request"],
    ["request casanova", "request"],
    ["my requests", "requests"],
    ["mes demandes", "requests"],
    ["my watchlist", "watchlist"],
    ["new on seedy", "latest"],
    ["seedy status", "status"],
    ["Continuer à regarder", "continue"],
    ["continuer a regarder sur Seedy", "continue"],
    ["Reprendre où j’en étais", "continue"],
    ["reprendre ma série", "continue"],
    ["Mes demandes Seedy", "requests"],
    ["mes requêtes", "requests"],
    ["Ma liste", "watchlist"],
    ["ma liste à regarder", "watchlist"],
    ["Nouveautés sur Seedy", "latest"],
    ["quoi de neuf sur seedy", "latest"],
    ["derniers ajouts", "latest"],
    ["Statut Seedy", "status"],
    ["état du serveur Seedy", "status"],
    ["Seedy est-il en panne ?", "status"],
    ["le prochain épisode de Daredevil", "next"],
    ["l’épisode suivant de daredevil", "next"],
    ["des films comme Stardust", "similar"],
    ["similaire à stardust", "similar"],
    ["demander casanova", "request"],
  ])("%s → %s", (query, view) => {
    expect(slot.trigger(query)).toBe(true);
    expect(routeQuery(query)?.view).toBe(view);
  });

  test.each([
    "weather tomorrow",
    "home",
    "kin",
    "star",
    "stardust crystal",
    "12 € in yen",
    "continue",
    "watching",
    "next episode",
    "something like inception",
    "olympics 2024",
    "best movies 2024",
    "world cup 2026",
    "python 3",
    "charlie cox",
    "daft punk",
    "discovery",
    "seedy",
    "my seedy",
    "status",
    "",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("wrapped only answers in December", () => {
    expect(routeQuery("seedy wrapped", { now: new Date("2026-12-05T12:00:00") })?.view).toBe("wrapped");
    expect(routeQuery("seedy wrapped", { now: new Date("2026-07-05T12:00:00") })).toBe(null);
    for (const query of ["Mon année Seedy", "mon annee sur seedy", "bilan seedy", "Bilan de l’année Seedy", "récap seedy"]) {
      expect(routeQuery(query, { now: new Date("2026-12-05T12:00:00") })?.view).toBe("wrapped");
    }
  });

  test("request triggers need Seerr", async () => {
    await setup({ seerrUrl: "", seerrKey: "" });
    expect(slot.trigger("casanova 2005")).toBe(false);
    expect(slot.trigger("request casanova")).toBe(false);
    expect(slot.trigger("my requests")).toBe(false);
    expect(slot.trigger("stardust")).toBe(true);
  });

  test("nothing triggers until the server is configured", () => {
    slot.configure({ ...SETTINGS, apiKey: "" });
    expect(slot.trigger("continue watching")).toBe(false);
    expect(slot.trigger("stardust")).toBe(false);
  });
});

describe("trankil-seedy privacy", () => {
  test("renders nothing for visitors who are not signed in", async () => {
    const fetch = server();
    const { raw } = await render("stardust", { authenticated: false, fetch });
    expect(raw).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("show to everyone opens reads, never writes or the admin card", async () => {
    await setup({ showEveryone: "true" });
    const title = await render("stardust", { authenticated: false });
    expect(title.html).toContain("Stardust");
    expect(title.html).not.toContain("data-sd-fav");
    expect((await render("seedy status", { authenticated: false })).raw).toBe("");
    expect((await render("casanova 2005", { authenticated: false })).raw).toBe("");
  });
});

describe("trankil-seedy rendering", () => {
  test("stardust: resume card with progress, stream chips, watchlist toggle and links", async () => {
    const { html, fetch } = await render("stardust");
    expectClean(html);
    expect(html).toContain('data-tk="seedy-title"');
    expect(html).toContain("2007 · 2 h 7 min · Fantasy · on your server");
    expect(html).toContain("Paused at 47:12");
    expect(html).toContain("1 h 19 min left");
    expect(html).toContain('aria-valuenow="37"');
    expect(html).toContain(`href="https://seedy.home/play/${IDS.stardust}"`);
    expect(html).toContain(`/play/${IDS.stardust}?restart=1`);
    expect(html).toContain(">Start over<");
    expect(html).toContain("1080p HEVC");
    expect(html).toContain("FR 5.1");
    expect(html).toContain("EN subs");
    expect(html).toContain(`data-sd-fav data-id="${IDS.stardust}" aria-pressed="true" aria-label="Remove from watchlist"`);
    expect(html).toContain(`/api/plugin/trankil-seedy/img?id=${IDS.stardust}&amp;k=t&amp;w=960&amp;v=${TAG}`);
    expect(html).toContain("Seedy · seedy.home");
    expect(html).toContain(`href="https://seedy.home/details/${IDS.stardust}"`);
    expect(fetch.calls.every((c) => c.url.startsWith(JF))).toBe(true);
  });

  test("links are left out when no public address is set", async () => {
    await setup({ publicUrl: "" });
    const { html } = await render("stardust");
    expect(html).not.toContain("<a ");
    expect(html).toContain("Paused at 47:12");
    expect(html).not.toContain("seedy.home");
  });

  test("continue watching lists what is in progress", async () => {
    const { html } = await render("continue watching");
    expectClean(html);
    expect(html).toContain('<h2 class="tk-h">Continue watching</h2>');
    expect(html).toContain("Daredevil");
    expect(html).toContain("S1 · E4 · 34 min left");
    expect(html).toContain("The Theory of Everything");
    expect(html).toContain("1 h 2 min left");
    expect(html).toContain("Seedy · picks up on any device");
    expect(html).toContain('href="https://seedy.home/list/continue"');
  });

  test("next episode: season progress, the next ones and the play button", async () => {
    const { html } = await render("daredevil next episode");
    expectClean(html);
    expect(html).toContain("S1 · E4");
    expect(html).toContain("Daredevil · Season 1");
    expect(html).toContain("watched 3 of 6");
    expect(html).toContain("Up next");
    expect(html).toContain("Episode 5");
    expect(html).toContain("Episode 6");
    expect(html).toContain("Resume episode 4");
    expect(html).toContain(`href="https://seedy.home/play/${IDS.e4}"`);
    expect(html).toContain(`/details/${IDS.daredevil}?season=${IDS.s1}`);
  });

  test("next episode when you are caught up", async () => {
    const { html } = await render("daredevil next episode", { fetch: server({ caughtUp: true }) });
    expect(html).toContain("You’ve watched every episode on your server.");
  });

  test("casanova 2005: request card for the right year, with quality and the request button", async () => {
    const { html } = await render("casanova 2005");
    expectClean(html);
    expect(html).toContain('data-tk="seedy-request"');
    expect(html).toContain("2005 · 1 h 52 min · Lasse Hallström");
    expect(html).toContain("Not on your server. With Heath Ledger, Sienna Miller.");
    expect(html).toContain('data-sd-quality="true"');
    expect(html).toContain('data-sd-request data-media-type="movie" data-tmdb-id="9876"');
    expect(html).toContain(">Request Casanova<");
    expect(html).toContain("You’ll get a Seedy notification when it’s ready to watch.");
    expect(html).toContain("Seerr, through Seedy");
    expect(html).toContain('href="https://seedy.home/request/movie/9876"');
    expect(html).toContain(`/api/proxy/image?url=${encodeURIComponent("https://image.tmdb.org/t/p/w342/casanova.jpg")}`);
  });

  test("an already requested title shows its state instead of the button", async () => {
    const { html } = await render("casanova 2005", { fetch: server({ requested: true }) });
    expect(html).toContain("Requested, waiting for approval.");
    expect(html).not.toContain("data-sd-request");
  });

  test("a year that matches nothing renders nothing", async () => {
    expect((await render("casanova 1990")).raw).toBe("");
  });

  test("my requests: ready, downloading and pending", async () => {
    const { html, fetch } = await render("my requests");
    expectClean(html);
    expect(html).toContain("Your requests");
    expect(html).toContain("Paper Lanterns");
    expect(html).toContain("Ready");
    expect(html).toContain("Kin · Season 3");
    expect(html).toContain("Downloading · 62%");
    expect(html).toContain("Boardwalk Empire");
    expect(html).toContain("Series · waiting for approval");
    expect(html).toContain("Pending");
    expect(html).toContain('href="https://seedy.home/requests/my"');
    expect(fetch.opts.requestQuery).toContain("requestedBy=4");
  });

  test("daft punk discovery: album, tracks and artist link", async () => {
    const { html } = await render("daft punk discovery");
    expectClean(html);
    expect(html).toContain("Daft Punk · 2001 · 4 tracks");
    expect(html).toContain("One More Time");
    expect(html).toContain("5:20");
    expect(html).toContain("Digital Love");
    expect(html).not.toContain("Harder, Better");
    expect(html).toContain("3 albums by Daft Punk on your server");
    expect(html).toContain(`href="https://seedy.home/details/${IDS.daftPunk}"`);
    expect(html).toContain(`href="https://seedy.home/play/${IDS.discovery}"`);
  });

  test("the hobbit: both formats, the audiobook place and read/listen", async () => {
    const { html } = await render("the hobbit");
    expectClean(html);
    expect(html).toContain("J. R. R. Tolkien · EPUB and audiobook");
    expect(html).toContain("Chapter 5");
    expect(html).toContain("36%");
    expect(html).toContain("Continue reading");
    expect(html).toContain(`href="https://seedy.home/read/${IDS.hobbit}"`);
    expect(html).toContain(`href="https://seedy.home/play/${IDS.hobbitAudio}"`);
    expect(html).toContain("Book details");
  });

  test("something like stardust: similar titles from the library", async () => {
    const { html } = await render("something like stardust");
    expectClean(html);
    expect(html).toContain("Because you watched Stardust");
    expect(html).toContain("The Princess Bride · 1987");
    expect(html).toContain("Big Fish · 2003");
    expect(html).toContain("all 2 are on your server");
    expect(html).toContain(`/list/similar?seed=${IDS.stardust}&amp;name=Stardust`);
  });

  test("my watchlist: favorites and the Seerr watchlist, deduplicated", async () => {
    const { html } = await render("my watchlist");
    expectClean(html);
    expect(html).toContain("4 titles");
    expect(html).toContain("Stardust");
    expect(html).toContain("In progress");
    expect(html).toContain("Series · 3 seasons");
    expect(html).toContain("Casanova");
    expect(html.match(/Daredevil/g)).toHaveLength(1);
    expect(html).toContain("Northbound");
    expect(html).toContain("Upcoming");
    expect(html).toContain('href="https://seedy.home/favorites"');
  });

  test("new on seedy: this week's additions and what else came in", async () => {
    const { html } = await render("new on seedy");
    expectClean(html);
    expect(html).toContain("Added this week");
    expect(html).toContain("3 new");
    expect(html).toContain("Paper Lanterns");
    expect(html).toContain("Kin · season 2");
    expect(html).toContain(">S2<");
    expect(html).toContain("1 more in Music");
    expect(html).not.toContain("Old thing");
  });

  test("seedy status: streams, requests, storage and the last scan", async () => {
    const { html } = await render("seedy status");
    expectClean(html);
    expect(html).toContain("Online");
    expect(html).toContain("2 streams");
    expect(html).toContain("Both direct play");
    expect(html).toContain("3 pending");
    expect(html).toContain("1 needs your OK");
    expect(html).toContain("7.2 of 12.0 TB");
    expect(html).toContain("Last library scan");
    expect(html).toContain("Nothing to fix.");
    expect(html).toContain("admins only");
    expect(html).toContain('href="https://seedy.home/admin/server"');
  });

  test.each([
    ["statut seedy", "fr"],
    ["etat du serveur seedy", "fr"],
    ["mes demandes", "fr"],
    ["seedy status", "en"],
    ["continue watching", "en"],
  ])("%s is routed with its language (%s)", (query, lang) => {
    expect(routeQuery(query)?.lang).toBe(lang);
  });

  test("a French phrase gets a French status card on an English page", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      const { html } = await render("statut seedy", { locale: "en-US" });
      expectClean(html);
      expect(html).toContain("Serveur Seedy");
      expect(html).toContain("En ligne");
      expect(html).toContain("2 flux");
      expect(html).not.toContain("Online");
    } finally {
      slot.t = original;
    }
  });

  test("an English phrase keeps the English card", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      const { html } = await render("seedy status", { locale: "en-US" });
      expect(html).toContain("Online");
    } finally {
      slot.t = original;
    }
  });

  test("seedy status says when the server is down", async () => {
    const { html } = await render("seedy status", { fetch: server({ jellyfinDown: true }) });
    expect(html).toContain("Offline");
    expect(html).toContain("Seedy didn’t answer.");
  });

  test("seedy status tells a refused key apart from a server that is down", async () => {
    const fetch = await setup({ apiKey: "refused-key-0123456789" });
    const { html } = await render("seedy status", { fetch });
    expectClean(html);
    expect(html).toContain("Online");
    expect(html).toContain("refused the API key");
    expect(html).not.toContain("Offline");
    expect(fetch.calls.some((c) => c.url.endsWith("/System/Info/Public"))).toBe(true);
  });

  test("with a refused key the library cards stay hidden instead of looking empty", async () => {
    const fetch = await setup({ apiKey: "refused-key-0123456789" });
    for (const query of ["continue watching", "reprendre la lecture", "ma watchlist", "nouveautés seedy"]) {
      expect((await render(query, { fetch })).raw).toBe("");
    }
  });

  test("wrapped sums this year's plays", async () => {
    const { renderWrapped } = await import("../../plugins/trankil-seedy/widgets/wrapped.js");
    const { makeT } = await import("../../plugins/trankil-seedy/_kit/kit.js");
    const html = resolveTemplates(
      await renderWrapped({ ctx: { fetch: server() }, tr: makeT(slot, "trankil-seedy-slot"), locale: "en-US", now: new Date("2026-12-10T12:00:00Z") }),
      bank,
    );
    expectClean(html);
    expect(html).toContain("Your 2026 on Seedy");
    expect(html).toContain("8 h");
    expect(html).toContain("Daredevil");
    expect(html).toContain("6 episodes");
    expect(html).toContain('href="https://seedy.home/history"');
    expect(html).toContain('data-sd-share data-text="My 2026 on Seedy: 8 h watched, mostly Daredevil."');
  });

  test("French", async () => {
    slot.t = makeTranslate(frBank);
    const { html } = await render("stardust", { locale: "fr-FR", translations: frBank }).finally(() => {
      slot.t = makeTranslate(bank);
    });
    expect(html).toContain("En pause à 47:12");
    expect(html).toContain("encore 1 h 19 min");
    expect(html).toContain("Reprendre");
    expect(html).toContain("Fantasy · sur votre serveur");
    expect(html).toContain("sous-titres EN");
  });

  test("renders nothing when Jellyfin fails", async () => {
    const { raw } = await render("stardust", { fetch: server({ jellyfinDown: true }) });
    expect(raw).toBe("");
  });
});

describe("trankil-seedy !sd command", () => {
  const run = async (args, { authenticated = true } = {}) => {
    command.init(fakePluginContext({ fetch: server(), pluginId: "trankil-seedy" }));
    const out = await command.execute(args, { authenticated, locale: "en-US" });
    return { ...out, html: resolveTemplates(out.html, bank) };
  };

  test("is a bang command named sd", () => {
    expect(command.trigger).toBe("sd");
    expect(command.aliases).toContain("seedy");
  });

  test("library results and titles to request", async () => {
    const out = await run("charlie cox");
    expectClean(out.html);
    expect(out.title).toBe("Seedy: charlie cox");
    expect(out.html).toContain("In your library");
    expect(out.html).toContain("On your server · 3");
    expect(out.html).toContain("Daredevil · 3 seasons");
    expect(out.html).toContain("Not on your server");
    expect(out.html).toContain('data-tmdb-id="9876"');
    expect(out.html).toContain('data-tmdb-id="9877"');
    expect(out.html).not.toContain('data-tmdb-id="2270"');
    expect(out.html).toContain(">Requested<");
    expect(out.html).toContain('href="https://seedy.home/search?q=charlie%20cox"');
  });

  test("private unless signed in, and a usage hint without a query", async () => {
    expect((await run("charlie cox", { authenticated: false })).html).toContain("private");
    expect((await run("")).html).toContain("Type !sd");
  });
});

describe("trankil-seedy routes", () => {
  test("artwork is streamed from Jellyfin with the key kept server-side", async () => {
    const fetch = await setup();
    const res = await route("get", "/img", { query: { id: IDS.stardust, k: "t", w: "960", v: TAG } });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toContain("max-age");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    const call = fetch.calls.at(-1);
    expect(call.url).toBe(`${JF}/Items/${IDS.stardust}/Images/Thumb?fillWidth=960&quality=85&tag=${TAG}`);
    expect(call.init.headers.Authorization).toContain(KEY);
  });

  test("artwork parameters are checked against an allowlist", async () => {
    for (const query of [
      { id: "../../System/Info", k: "p", w: "320" },
      { id: IDS.stardust, k: "x", w: "320" },
      { id: IDS.stardust, k: "p", w: "321" },
      { id: IDS.stardust, k: "p", w: "320", v: "nope" },
    ]) {
      expect((await route("get", "/img", { query })).status).toBe(400);
    }
    expect((await route("get", "/img", { query: { id: IDS.stardust, k: "p", w: "320" }, authenticated: false })).status).toBe(403);
  });

  test("requests need a signed-in, same-origin JSON call", async () => {
    const fetch = await setup();
    const body = { mediaType: "movie", tmdbId: 9876, is4k: true };
    expect((await route("post", "/request", { body, authenticated: false })).status).toBe(401);
    expect((await route("post", "/request", { body, headers: { "Sec-Fetch-Site": "cross-site" } })).status).toBe(403);
    expect((await route("post", "/request", { body: { mediaType: "music", tmdbId: 1 } })).status).toBe(400);
    expect((await route("post", "/request", { body: { mediaType: "movie", tmdbId: -4 } })).status).toBe(400);
    expect((await route("post", "/request", { body: "not json" })).status).toBe(400);
    const res = await route("post", "/request", { body, headers: { "Sec-Fetch-Site": "same-origin" } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, status: "pending" });
    expect(fetch.opts.posted).toEqual({ body: { mediaType: "movie", mediaId: 9876, is4k: true }, user: "4" });
  });

  test("requests stay closed with show to everyone on", async () => {
    await setup({ showEveryone: "true" });
    expect((await route("post", "/request", { body: { mediaType: "tv", tmdbId: 1 }, authenticated: false })).status).toBe(401);
  });

  test("favorite toggles the Jellyfin favorite for the configured user", async () => {
    const fetch = await setup();
    expect((await route("post", "/favorite", { body: { id: "x", on: true } })).status).toBe(400);
    expect((await route("post", "/favorite", { body: { id: IDS.stardust, on: false }, authenticated: false })).status).toBe(401);
    const res = await route("post", "/favorite", { body: { id: IDS.stardust, on: false } });
    expect(await res.json()).toEqual({ ok: true, on: false });
    const call = fetch.calls.at(-1);
    expect(call.url).toBe(`${JF}/UserFavoriteItems/${IDS.stardust}?userId=${USER}`);
    expect(call.init.method).toBe("DELETE");
  });
});

describe("trankil-seedy settings", () => {
  test("the user list comes from the server being configured", async () => {
    const { options } = await slot.getFieldOptions("userId", { serverUrl: JF, apiKey: KEY });
    expect(options).toEqual([
      { value: USER, label: "Sam" },
      { value: id(0xdef), label: "Guest" },
    ]);
    expect((await slot.getFieldOptions("userId", { serverUrl: "", apiKey: KEY })).options).toEqual([]);
  });

  test("secrets are marked secret", () => {
    const fields = Object.fromEntries(slot.settingsSchema.map((f) => [f.key, f]));
    expect(fields.apiKey.secret).toBe(true);
    expect(fields.seerrKey.secret).toBe(true);
    expect(fields.showEveryone.default).toBe("false");
  });
});

describe("trankil-seedy with the Seedy plugin on the server", () => {
  const seedyCalls = (fetch, prefix) => fetch.calls.filter((c) => new URL(c.url).pathname.startsWith(prefix));
  const tokenOf = (call) => String(call.init.headers.Authorization || "");
  const signIns = (fetch) => fetch.calls.filter((c) => c.url.includes("/Users/Me") && tokenOf(c).includes(TOKEN));

  test("Seedy is detected once through its anonymous /Seedy/Client and cached", async () => {
    const fetch = await setup({}, server({ seedy: true }));
    await render("stardust", { fetch });
    await render("stardust", { fetch });
    const first = await render("continue watching", { fetch });
    await render("continue watching", { fetch });
    expect(seedyCalls(fetch, "/Seedy/Client")).toHaveLength(1);
    expect(seedyCalls(fetch, "/Seedy/Client")[0].init.headers.Authorization).toBeUndefined();
    expect(first.html).toContain("Continue watching");
  });

  test("a failed check is retried after a pause, not on every search, and a fresh answer lasts 15 minutes", async () => {
    const fetch = await setup({ seedyToken: TOKEN }, server({ seedy: true, seedyDown: true }));
    const probes = () => seedyCalls(fetch, "/Seedy/Client").length;
    expect((await render("continue watching", { fetch })).html).toContain("Daredevil");
    await render("continue watching", { fetch });
    expect(probes()).toBe(1);
    fetch.opts.seedyDown = false;
    try {
      setSystemTime(new Date(Date.now() + 61 * 1000));
      await render("continue watching", { fetch });
      await new Promise((r) => setTimeout(r, 5));
      expect(probes()).toBe(2);
      expect((await render("continue watching", { fetch })).html).toContain("S2 · E1");
      setSystemTime(new Date(Date.now() + 61 * 1000 + 10 * 60 * 1000));
      await render("continue watching", { fetch });
      expect(probes()).toBe(2);
      setSystemTime(new Date(Date.now() + 61 * 1000 + 16 * 60 * 1000));
      await render("continue watching", { fetch });
      await new Promise((r) => setTimeout(r, 5));
      expect(probes()).toBe(3);
    } finally {
      setSystemTime();
    }
  });

  test("a Seedy speaking a newer API than this plugin knows is treated as plain Jellyfin", async () => {
    const fetch = await setup({ seedyToken: TOKEN }, server({ seedy: true, seedyApi: 2 }));
    const { html } = await render("continue watching", { fetch });
    expect(html).toContain("Daredevil");
    expect(signIns(fetch)).toHaveLength(0);
  });

  test("without Seedy, a sign-in changes nothing: plain Jellyfin only", async () => {
    const fetch = await setup({ seedyToken: TOKEN }, server());
    const { html } = await render("continue watching", { fetch });
    expect(html).toContain("S1 · E4 · 34 min left");
    expect(fetch.calls.some((c) => c.url.includes("/UserItems/Resume"))).toBe(true);
    expect(fetch.calls.filter((c) => /\/Seedy\/(?!Client)/.test(c.url))).toHaveLength(0);
    expect(signIns(fetch)).toHaveLength(0);
  });

  test("Seedy without a sign-in keeps Jellyfin's resume list", async () => {
    const fetch = await setup({}, server({ seedy: true }));
    const { html } = await render("continue watching", { fetch });
    expect(html).toContain("Daredevil");
    expect(fetch.calls.some((c) => c.url.includes("/Seedy/Home/Continue"))).toBe(false);
  });

  test("continue watching comes from Seedy when signed in, with the user's token", async () => {
    const fetch = await setup({ seedyToken: TOKEN }, server({ seedy: true }));
    const { html } = await render("continue watching", { fetch });
    expectClean(html);
    expect(html).not.toContain(TOKEN);
    expect(html).toContain("Kin");
    expect(html).toContain("S2 · E1 · 12 min left");
    expect(html).toContain("The Theory of Everything");
    expect(html).not.toContain("Daredevil");
    const call = fetch.calls.find((c) => c.url.includes("/Seedy/Home/Continue"));
    expect(tokenOf(call)).toContain(`Token="${TOKEN}"`);
    expect(tokenOf(call)).not.toContain(KEY);
    expect(fetch.opts.continueQuery).toContain("limit=3");
    expect(fetch.calls.some((c) => c.url.includes("/UserItems/Resume"))).toBe(false);
  });

  test("the hobbit: the EPUB place comes from Seedy's reader", async () => {
    const fetch = await setup({ seedyToken: TOKEN }, server({ seedy: true }));
    const { html } = await render("the hobbit", { fetch });
    expectClean(html);
    expect(html).toContain("Chapter 7");
    expect(html).toContain("36%");
    expect(html).toContain("Continue reading");
    expect(fetch.calls.some((c) => c.url.includes(`/Seedy/Reading/${IDS.hobbit}`))).toBe(true);
    expect(fetch.calls.some((c) => c.url.includes(`/Seedy/Audiobooks/${IDS.hobbitAudio}`))).toBe(true);
  });

  test("my requests through Seedy: Seerr, Lidarr and Readarr, with no Seerr settings here", async () => {
    const fetch = await setup({ seedyToken: TOKEN, seerrUrl: "", seerrKey: "" }, server({ seedy: true }));
    expect(slot.trigger("my requests")).toBe(true);
    const { html } = await render("my requests", { fetch });
    expectClean(html);
    expect(html).toContain("Homework · Daft Punk");
    expect(html).toContain("Downloading · 50%");
    expect(html).toContain("Kin · Season 3");
    expect(html).toContain("Downloading · 62%");
    expect(html).toContain("Paper Lanterns");
    expect(html).toContain("The Silmarillion · J. R. R. Tolkien");
    expect(html).toContain("Book · waiting for approval");
    expect(html).not.toContain("Gone Book");
    expect(html).toContain("Seerr · Lidarr · Readarr, through Seedy");
    expect(html).toContain(`/api/proxy/image?url=${encodeURIComponent("https://coverartarchive.org/release-group/abc/front-250")}`);
    expect(fetch.opts.mediaQuery).toBe("scope=mine");
    expect(fetch.calls.some((c) => c.url.startsWith(SEERR))).toBe(false);
  });

  test("casanova 2005: the request card and the request itself go through Seedy", async () => {
    const fetch = await setup({ seedyToken: TOKEN, seerrUrl: "", seerrKey: "" }, server({ seedy: true }));
    await render("continue watching", { fetch });
    expect(slot.trigger("casanova 2005")).toBe(true);
    const { html } = await render("casanova 2005", { fetch });
    expectClean(html);
    expect(html).toContain("2005 · 1 h 52 min · Lasse Hallström");
    expect(html).toContain("Not on your server. With Heath Ledger, Sienna Miller.");
    expect(html).toContain('data-sd-quality="true"');
    expect(html).toContain('data-sd-request data-media-type="movie" data-tmdb-id="9876"');
    expect(html).toContain('href="https://seedy.home/request/movie/9876"');
    const res = await route("post", "/request", { body: { mediaType: "movie", tmdbId: 9876, is4k: true }, headers: { "Sec-Fetch-Site": "same-origin" } });
    expect(await res.json()).toEqual({ ok: true, status: "pending" });
    expect(fetch.opts.seedyPosted).toEqual({ mediaType: "movie", tmdbId: 9876, is4k: true });
    expect(tokenOf(fetch.calls.find((c) => c.init.method === "POST"))).toContain(TOKEN);
    expect(fetch.calls.some((c) => c.url.startsWith(SEERR))).toBe(false);
  });

  test("!sd offers Seedy's search results to request when Seerr isn't set up here", async () => {
    const fetch = server({ seedy: true });
    await setup({ seedyToken: TOKEN, seerrUrl: "", seerrKey: "" }, fetch);
    command.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    const out = await command.execute("charlie cox", { authenticated: true, locale: "en-US", fetch });
    const html = resolveTemplates(out.html, bank);
    expect(html).toContain('data-tmdb-id="9877"');
    expect(html).not.toContain('data-tmdb-id="2270"');
    expect(fetch.opts.searchQuery).toBe("charlie cox");
  });

  test("wrapped reads Seedy's play log with the API key, no sign-in needed", async () => {
    const fetch = await setup({}, server({ seedy: true }));
    const { renderWrapped } = await import("../../plugins/trankil-seedy/widgets/wrapped.js");
    const { makeT } = await import("../../plugins/trankil-seedy/_kit/kit.js");
    const seedy = async () => ({ present: true, version: "1.2.0", session: null });
    const html = resolveTemplates(
      await renderWrapped({ ctx: { fetch }, tr: makeT(slot, "trankil-seedy-slot"), locale: "en-US", now: new Date("2026-12-10T12:00:00Z"), seedy }),
      bank,
    );
    expectClean(html);
    expect(html).toContain("Your 2026 on Seedy");
    expect(html).toContain("7 h");
    expect(html).toContain("Daredevil");
    expect(html).toContain("5 episodes");
    expect(html).toContain("from your Seedy play log");
    expect(fetch.opts.exportQuery).toContain(`userId=${USER}`);
    expect(fetch.opts.exportQuery).toContain("range=12m");
    const call = fetch.calls.find((c) => c.url.includes("/Seedy/Admin/Stats/Export"));
    expect(tokenOf(call)).toContain(KEY);
  });

  test("seedy status adds Seedy's version, its update and the requests it handles", async () => {
    const fetch = await setup({ seedyToken: TOKEN, seerrUrl: "", seerrKey: "" }, server({ seedy: true }));
    const { html } = await render("seedy status", { fetch });
    expectClean(html);
    expect(html).toContain("Seedy 1.2.0 · admins only");
    expect(html).toContain("A Seedy update is available.");
    expect(html).toContain("4 pending");
    expect(html).toContain("2 need your OK");
  });

  test("daft punk discovery: missing albums from Seedy's Lidarr view", async () => {
    const fetch = await setup({ seedyToken: TOKEN }, server({ seedy: true }));
    const { html } = await render("daft punk discovery", { fetch });
    expectClean(html);
    expect(html).toContain("2 albums missing, request them with Lidarr");
    expect(html).not.toContain("3 albums by Daft Punk");
  });

  test("a refused sign-in falls back to plain Jellyfin, and is not retried on every search", async () => {
    const fetch = await setup({ seedyToken: TOKEN }, server({ seedy: true, tokenBad: true }));
    const first = await render("continue watching", { fetch });
    expect(first.html).toContain("S1 · E4 · 34 min left");
    expect(signIns(fetch)).toHaveLength(1);
    await render("continue watching", { fetch });
    await render("the hobbit", { fetch });
    expect(signIns(fetch)).toHaveLength(1);
    expect(fetch.calls.some((c) => c.url.includes("/Seedy/Home/Continue"))).toBe(false);
  });

  test("a token that stops working mid-way falls back on the spot", async () => {
    const fetch = await setup({ seedyToken: TOKEN }, server({ seedy: true }));
    expect((await render("continue watching", { fetch })).html).toContain("S2 · E1");
    fetch.opts.tokenBad = true;
    const { html } = await render("continue watching", { fetch });
    expect(html).toContain("S1 · E4 · 34 min left");
    const seedyBefore = fetch.calls.filter((c) => c.url.includes("/Seedy/Home/Continue")).length;
    await render("continue watching", { fetch });
    expect(fetch.calls.filter((c) => c.url.includes("/Seedy/Home/Continue")).length).toBe(seedyBefore);
  });

  test("a sign-in that belongs to another user is never used", async () => {
    const fetch = await setup({ seedyToken: TOKEN }, server({ seedy: true, otherUser: true }));
    const { html } = await render("continue watching", { fetch });
    expect(html).toContain("Daredevil");
    expect(fetch.calls.some((c) => c.url.includes("/Seedy/Home/Continue"))).toBe(false);
  });

  test("the sign-in field and the token stay out of every card", async () => {
    const fields = Object.fromEntries(slot.settingsSchema.map((f) => [f.key, f]));
    expect(fields.seedyToken.secret).toBe(true);
    expect(fields.seedyToken.type).toBe("password");
    expect(fields.seedyToken.optionsFrom.refreshLabel).toBe("Sign in with Quick Connect");
    expect(fields.seedyToken.optionsFrom.auto).toBeUndefined();
  });
});

describe("trankil-seedy Quick Connect sign-in", () => {
  const quick = (extra = {}) => {
    const state = { authorized: false, user: "00000000-0000-0000-0000-000000000abc", seedy: true, posts: [], ...extra };
    const fetch = fakeFetch([
      [
        /^http:\/\/192\.168\.1\.10:8096\//,
        (href, init) => {
          const url = new URL(href);
          const auth = String(init?.headers?.Authorization || "");
          state.posts.push({ path: url.pathname, method: init?.method || "GET", auth });
          if (url.pathname === "/Seedy/Client") return state.seedy ? { name: "Seedy", api: 1 } : json({}, 404);
          if (url.pathname === "/QuickConnect/Enabled") return true;
          if (url.pathname === "/QuickConnect/Initiate" && init?.method === "POST") return { Secret: "s3cr3t-quick-connect", Code: "123456", Authenticated: false };
          if (url.pathname === "/QuickConnect/Connect") return url.searchParams.get("secret") === "s3cr3t-quick-connect" ? { Authenticated: state.authorized } : json({}, 404);
          if (url.pathname === "/Users/AuthenticateWithQuickConnect" && init?.method === "POST") {
            state.body = JSON.parse(init.body);
            return { AccessToken: "fresh-user-token-0123456789", User: { Id: state.user, Name: state.user.endsWith("abc") ? "Sam" : "Guest" } };
          }
          throw new Error(`Unexpected Quick Connect call: ${url.pathname}`);
        },
      ],
    ]);
    fetch.state = state;
    return fetch;
  };

  const ask = (values = { serverUrl: JF, userId: USER }) => slot.getFieldOptions("seedyToken", values);

  test("a code, then the token once it was typed in Seedy", async () => {
    const fetch = quick();
    slot.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    slot.configure({ ...SETTINGS, serverUrl: "http://192.168.1.10:8096/" });
    slot.configure({ ...SETTINGS });
    const first = await ask();
    expect(first.notice).toContain("123456");
    expect(first.value).toBeUndefined();
    const initiate = fetch.state.posts.find((p) => p.path === "/QuickConnect/Initiate");
    expect(initiate.method).toBe("POST");
    expect(initiate.auth).toContain('Client="Trankil for degoog"');
    expect(initiate.auth).not.toContain("Token=");
    const waiting = await ask();
    expect(waiting.notice).toContain("Still waiting for 123456");
    expect(waiting.value).toBeUndefined();
    fetch.state.authorized = true;
    const done = await ask();
    expect(done.value).toBe("fresh-user-token-0123456789");
    expect(done.notice).toContain("Signed in to Seedy as Sam");
    expect(fetch.state.body).toEqual({ Secret: "s3cr3t-quick-connect" });
  });

  test("a code typed by another account gives no token", async () => {
    const fetch = quick({ user: "00000000-0000-0000-0000-000000000def" });
    slot.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    slot.configure({ ...SETTINGS, serverUrl: "http://192.168.1.10:8096/" });
    slot.configure({ ...SETTINGS });
    await ask();
    fetch.state.authorized = true;
    const done = await ask();
    expect(done.value).toBeUndefined();
    expect(done.notice).toContain("Guest");
  });

  test("no Seedy on the server, no sign-in; missing fields are named", async () => {
    const fetch = quick({ seedy: false });
    slot.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    expect((await ask()).notice).toContain("Seedy isn’t installed");
    expect(fetch.state.posts.some((p) => p.path.startsWith("/QuickConnect"))).toBe(false);
    expect((await ask({ serverUrl: "", userId: USER })).notice).toContain("server URL");
    expect((await ask({ serverUrl: JF, userId: "" })).notice).toContain("Jellyfin user");
  });
});

describe("trankil-seedy with a Seedy personal API key", () => {
  const tokenOf = (call) => String(call.init.headers.Authorization || "");
  const PERSONAL_ONLY = { apiKey: PERSONAL, userId: "", seerrUrl: "", seerrKey: "" };
  const quiet = async (run) => {
    const said = [];
    const keep = { warn: console.warn, error: console.error };
    console.warn = (...args) => said.push(args.join(" "));
    console.error = (...args) => said.push(args.join(" "));
    try {
      return { out: await run(), said };
    } finally {
      Object.assign(console, keep);
    }
  };

  test("a Jellyfin API key is told apart once: /Users/Me has no user for it", async () => {
    const fetch = await setup({}, server({ seedy: true }));
    await render("continue watching", { fetch });
    await render("seedy status", { fetch });
    const checks = fetch.calls.filter((c) => c.url.endsWith("/Users/Me"));
    expect(checks).toHaveLength(1);
    expect(tokenOf(checks[0])).toContain(KEY);
    expect((await render("seedy status", { fetch })).html).toContain("2 streams");
  });

  test("a personal key alone is enough: the user comes from the key, every Seedy card works", async () => {
    const fetch = await setup(PERSONAL_ONLY, server({ seedy: true }));
    const { html } = await render("continue watching", { fetch });
    expectClean(html);
    expect(html).toContain("S2 · E1");
    const cont = fetch.calls.find((c) => c.url.includes("/Seedy/Home/Continue"));
    expect(tokenOf(cont)).toContain(PERSONAL);
    expect(fetch.calls.filter((c) => c.url.endsWith("/Users/Me") && tokenOf(c).includes(PERSONAL)).length).toBeGreaterThanOrEqual(1);
    const requests = await render("my requests", { fetch });
    expectClean(requests.html);
    expect(requests.html).toContain("The Silmarillion");
    expect(fetch.opts.forbidden || []).toEqual([]);
  });

  test("Jellyfin calls act as the key's user", async () => {
    const fetch = await setup({ apiKey: PERSONAL, userId: "" }, server());
    const { html } = await render("continue watching", { fetch });
    expect(html).toContain("S1 · E4 · 34 min left");
    const resume = fetch.calls.find((c) => c.url.includes("/UserItems/Resume"));
    expect(new URL(resume.url).searchParams.get("userId")).toBe(USER);
    expect(tokenOf(resume)).toContain(PERSONAL);
  });

  test("seedy status without administration: what a profile may see, no refused calls, no warnings", async () => {
    const fetch = await setup(PERSONAL_ONLY, server({ seedy: true }));
    const { out, said } = await quiet(() => render("seedy status", { fetch }));
    expectClean(out.html);
    expect(out.html).toContain("Online");
    expect(out.html).toContain("Seedy 1.2.0");
    expect(out.html).toContain("4 pending");
    expect(out.html).not.toContain("streams");
    expect(out.html).not.toContain("admins only");
    expect(out.html).not.toContain("/admin/server");
    expect(fetch.opts.forbidden || []).toEqual([]);
    expect(fetch.calls.some((c) => /\/Seedy\/Admin\/|\/Sessions|\/ScheduledTasks|\/System\/Info\/Storage/.test(c.url))).toBe(false);
    expect(said).toEqual([]);
  });

  test("wrapped without administration estimates from Jellyfin instead of the play log", async () => {
    const fetch = await setup(PERSONAL_ONLY, server({ seedy: true }));
    await render("continue watching", { fetch });
    const { renderWrapped } = await import("../../plugins/trankil-seedy/widgets/wrapped.js");
    const { makeT } = await import("../../plugins/trankil-seedy/_kit/kit.js");
    const seedy = async () => ({ present: true, version: "1.2.0", session: {} });
    const { out, said } = await quiet(async () =>
      resolveTemplates(
        await renderWrapped({ ctx: { fetch }, tr: makeT(slot, "trankil-seedy-slot"), locale: "en-US", now: new Date("2026-12-10T12:00:00Z"), seedy }),
        bank,
      ),
    );
    expect(out).toContain("8 h");
    expect(out).toContain("from what you finished this year");
    expect(fetch.calls.some((c) => c.url.includes("/Seedy/Admin/Stats/Export"))).toBe(false);
    expect(said).toEqual([]);
  });

  test("a Jellyfin API key plus a personal key in the second field: administration and Seedy together", async () => {
    const fetch = await setup({ seedyToken: PERSONAL, seerrUrl: "", seerrKey: "" }, server({ seedy: true }));
    const status = await render("seedy status", { fetch });
    expect(status.html).toContain("2 streams");
    expect(status.html).toContain("Seedy 1.2.0 · admins only");
    expect(status.html).toContain("4 pending");
    const cont = await render("continue watching", { fetch });
    expect(cont.html).toContain("S2 · E1");
    expect(tokenOf(fetch.calls.find((c) => c.url.includes("/Seedy/Home/Continue")))).toContain(PERSONAL);
    expect(tokenOf(fetch.calls.find((c) => c.url.includes("/Seedy/Admin/Status")))).toContain(KEY);
  });

  test("a personal key of someone else than the saved user shows nothing", async () => {
    const fetch = await setup({ apiKey: PERSONAL, userId: USER }, server({ seedy: true, keyOwner: "guest" }));
    expect((await render("continue watching", { fetch })).raw).toBe("");
    expect(fetch.calls.some((c) => c.url.includes("/Seedy/Home/Continue") || c.url.includes("/UserItems/Resume"))).toBe(false);
  });

  test("a key check that fails is retried after a pause", async () => {
    const fetch = await setup(PERSONAL_ONLY, server({ seedy: true, keyCheckDown: true }));
    expect((await render("continue watching", { fetch })).raw).toBe("");
    await render("continue watching", { fetch });
    const checks = () => fetch.calls.filter((c) => c.url.endsWith("/Users/Me")).length;
    expect(checks()).toBe(1);
    fetch.opts.keyCheckDown = false;
    try {
      setSystemTime(new Date(Date.now() + 61 * 1000));
      expect((await render("continue watching", { fetch })).html).toContain("S2 · E1");
      expect(checks()).toBe(2);
    } finally {
      setSystemTime();
    }
  });

  test("settings: the user field follows the key, and the second field says it isn't needed", async () => {
    const fetch = server({ seedy: true });
    slot.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    const mine = await slot.getFieldOptions("userId", { serverUrl: JF, apiKey: PERSONAL });
    expect(mine.options).toEqual([{ value: USER, label: "Sam" }]);
    expect(mine.value).toBe(USER);
    expect(mine.notice).toContain("Seedy personal API key of Sam");
    const other = await slot.getFieldOptions("userId", { serverUrl: JF, apiKey: PERSONAL, userId: id(0xdef) });
    expect(other.notice).toContain("belongs to Sam");
    expect(fetch.calls.some((c) => new URL(c.url).pathname === "/Users")).toBe(false);
    const second = await slot.getFieldOptions("seedyToken", { serverUrl: JF, apiKey: PERSONAL, userId: USER });
    expect(second.notice).toContain("isn’t needed");
    expect(second.value).toBeUndefined();
    expect(fetch.calls.some((c) => c.url.includes("/QuickConnect"))).toBe(false);
    const server_ = await slot.getFieldOptions("userId", { serverUrl: JF, apiKey: KEY });
    expect(server_.options).toHaveLength(2);
    expect(server_.notice).toBeUndefined();
  });

  test("the schema names both kinds of key, and the second field keeps its saved setting", () => {
    const fields = Object.fromEntries(slot.settingsSchema.map((f) => [f.key, f]));
    expect(fields.apiKey.description).toContain("Seedy personal API key");
    expect(fields.apiKey.description).toContain("Jellyfin API key");
    expect(fields.seedyToken.label).toBe("Seedy personal API key");
    expect(fields.seedyToken.description).toStartWith("Create a personal API key in Seedy under Settings > API keys");
    expect(fields.seedyToken.secret).toBe(true);
    expect(fields.userId.required).not.toBe(true);
  });
});

describe("trankil-seedy library index", () => {
  const BRIDGE = Symbol.for("trankil.seedy.bridge");

  test("people are paged through /Items, so a big library never needs one huge request", async () => {
    const people = Array.from({ length: 2500 }, (_, i) => ({ Id: id(0x10000 + i), Name: `Person Number${i}` }));
    const fetch = await setup({}, server({ people }));
    const pages = fetch.calls.filter((c) => c.url.includes("includeItemTypes=Person")).map((c) => new URL(c.url).searchParams);
    expect(pages.map((q) => q.get("startIndex"))).toEqual(["0", "2000"]);
    expect(pages.every((q) => q.get("limit") === "2000")).toBe(true);
    expect(globalThis[BRIDGE].matchPerson("person number2400")?.name).toBe("Person Number2400");
    expect(fetch.calls.some((c) => c.url.includes("/Persons?"))).toBe(false);
  });

  test("a failing index backs off instead of retrying on every search, and titles still work", async () => {
    const fetch = server({ peopleDown: true });
    slot.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    slot.configure({ ...SETTINGS, apiKey: "other-key" });
    slot.configure({ ...SETTINGS });
    await refreshLibrary({ fetch }, { force: true });
    const tries = fetch.opts.personPages;
    expect(tries).toBeGreaterThan(0);
    expect(slot.trigger("stardust")).toBe(true);
    for (let i = 0; i < 5; i++) slot.trigger("stardust");
    await new Promise((r) => setTimeout(r, 5));
    expect(fetch.opts.personPages).toBe(tries);
    try {
      setSystemTime(new Date(Date.now() + 2 * 60 * 1000));
      slot.trigger("stardust");
      await new Promise((r) => setTimeout(r, 5));
      expect(fetch.opts.personPages).toBe(tries + 1);
    } finally {
      setSystemTime();
    }
  });

  test("the bridge's lookup tells AI mode what is on the server, how long it is and where the user stopped", async () => {
    const fetch = await setup();
    const api = globalThis[BRIDGE];
    expect(api.requestPath()).toBe("/api/plugin/trankil-seedy/request");
    const found = await api.lookup({ fetch }, { titles: [{ title: "Stardust", year: 2007 }, { title: "Daredevil" }, "Casanova", { title: "Stardust", year: 1974 }], person: "" });
    expect(found.items).toEqual([
      { id: IDS.stardust, name: "Stardust", year: 2007, type: "movie", runtime: 7620, position: 2832, played: false, seasons: 0, href: `https://seedy.home/details/${IDS.stardust}`, img: `/api/plugin/trankil-seedy/img?id=${IDS.stardust}&k=p&w=96&v=${TAG}` },
      { id: IDS.daredevil, name: "Daredevil", year: 2015, type: "series", runtime: 0, position: 0, played: false, seasons: 3, href: `https://seedy.home/details/${IDS.daredevil}`, img: `/api/plugin/trankil-seedy/img?id=${IDS.daredevil}&k=p&w=96&v=${TAG}` },
    ]);
    expect(found.missing).toEqual(["Casanova", "Stardust"]);
    const short = await api.lookup({ fetch }, { titles: ["Kin", "Home"] });
    expect(short.missing).toEqual([]);
    const byPerson = await api.lookup({ fetch }, { person: "Charlie Cox" });
    expect(byPerson.person).toBe("Charlie Cox");
    expect(byPerson.items.map((item) => item.name)).toEqual(["Stardust", "The Theory of Everything", "Daredevil"]);
    expect((await api.lookup({ fetch }, { person: "Nobody Atall" })).personMissing).toBe(true);
  });

  test("the bridge lists the visitor's Seerr requests with where each stands", async () => {
    const fetch = await setup();
    const list = await globalThis[BRIDGE].requests({ fetch }, { take: 5 });
    expect(list).toEqual([
      { title: "Paper Lanterns", type: "movie", status: "available", requestedAt: fetch.opts.monday },
      { title: "Kin", type: "series", status: "processing", requestedAt: fetch.opts.monday },
      { title: "Boardwalk Empire", type: "series", status: "pending", requestedAt: fetch.opts.monday },
    ]);
    expect(fetch.opts.requestQuery).toContain("take=5");
    expect(typeof globalThis[BRIDGE].canRequest()).toBe("boolean");
  });

  test("the bridge's lookup fails loudly when the server refuses, instead of saying nothing is there", async () => {
    const fetch = server({ jellyfinDown: true });
    slot.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    slot.configure({ ...SETTINGS, apiKey: "refused-key" });
    await expect(globalThis[BRIDGE].lookup({ fetch }, { titles: ["Stardust"] })).rejects.toThrow();
    slot.configure({ ...SETTINGS });
  });

  test("a slow index never holds up the search", async () => {
    const slow = server();
    const base = slow;
    const fetch = fakeFetch([
      [/includeItemTypes=Person/, () => new Promise((resolve) => setTimeout(() => resolve({ Items: PEOPLE }), 200))],
      [/^http:\/\/192\.168\.1\.10:8096\//, (href, init) => base(href, init)],
    ]);
    slot.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    slot.configure({ ...SETTINGS, apiKey: "other-key" });
    slot.configure({ ...SETTINGS });
    const started = performance.now();
    const answer = slot.trigger("stardust");
    expect(typeof answer).toBe("boolean");
    expect(performance.now() - started).toBeLessThan(50);
    await refreshLibrary({ fetch });
  });
});

describe("trankil-seedy tools for AI mode", () => {
  const tools = async (settings = {}) => {
    const fetch = await setup(settings);
    const { tools: offered } = await aiToolsOf(slot, fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    return { ...offered, fetch };
  };

  const french = async (run) => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      return await run();
    } finally {
      slot.t = t;
    }
  };

  test("offers my_library (seedy) and my_requests (seerr), and keeps the bridge AI mode's title cards use", async () => {
    const { my_library, my_requests } = await tools();
    expect([my_library.group, my_requests.group]).toEqual(["seedy", "seerr"]);
    expect(my_library.use).toContain("my server");
    expect(my_requests.use).toContain("on its way");
    expect(my_library.call({ person: "Charlie Cox" })).toBe('seedy.search(person: "Charlie Cox")');
    expect(my_library.call({ titles: [{ title: "Stardust", year: 2007 }, "Daredevil"] })).toBe('seedy.search(titles: ["Stardust", "Daredevil"])');
    expect(my_requests.call({})).toBe("seerr.requests()");
    expect(my_requests.call({ titles: ["Kin"] })).toBe('seerr.requests(titles: ["Kin"])');
    const bridge = globalThis[Symbol.for("trankil.seedy.bridge")];
    expect(["lookup", "canRequest", "requestPath"].every((name) => typeof bridge[name] === "function")).toBe(true);
  });

  test("my_library shows to whoever may see the library; my_requests only to signed-in visitors when requests are possible", async () => {
    const { my_library, my_requests } = await tools();
    expect(my_library.available({ authenticated: true })).toBe(true);
    expect(my_library.available({ authenticated: false })).toBe(false);
    expect(my_requests.available({ authenticated: true })).toBe(true);
    expect(my_requests.available({ authenticated: false })).toBe(false);
    slot.configure({ ...SETTINGS, showEveryone: "true" });
    expect(my_library.available({ authenticated: false })).toBe(true);
    expect(my_requests.available({ authenticated: false })).toBe(false);
    slot.configure({ ...SETTINGS, seerrUrl: "", seerrKey: "" });
    expect(my_library.available({ authenticated: true })).toBe(true);
    expect(my_requests.available({ authenticated: true })).toBe(false);
    slot.configure({});
    expect(my_library.available({ authenticated: true })).toBe(false);
    expect(my_requests.available({ authenticated: true })).toBe(false);
  });

  test("my_library says what the server has, how long it is and where the user stopped, each title's page as a source", async () => {
    const { my_library } = await tools();
    const out = await my_library.run({ titles: [{ title: "Stardust", year: 2007 }, { title: "Daredevil" }, "Casanova", { title: "Stardust", year: 1974 }] }, aiContext());
    expect(out.text).toBe(
      [
        "On the user's server:",
        "- Stardust (2007), film, 2 h 07, stopped at 47:12",
        "- Daredevil (2015), series, 3 seasons",
        "Not on the server: Casanova, Stardust.",
      ].join("\n"),
    );
    expect(out.summary).toBe("2 titles on Seedy · 2 not on Seedy");
    expect(out.sources).toEqual([
      { title: "Stardust (2007) - Seedy", url: `https://seedy.home/details/${IDS.stardust}`, snippet: "Stardust (2007), film, 2 h 07, stopped at 47:12", name: "Seedy" },
      { title: "Daredevil (2015) - Seedy", url: `https://seedy.home/details/${IDS.daredevil}`, snippet: "Daredevil (2015), series, 3 seasons", name: "Seedy" },
    ]);
  });

  test("my_library lists a person's titles, sums up in French, and says plainly what is missing", async () => {
    const { my_library } = await tools();
    await french(async () => {
      const out = await my_library.run({ person: "Charlie Cox" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(out.text.split("\n")).toEqual([
        "On the user's server with Charlie Cox:",
        "- Stardust (2007), film, 2 h 07, stopped at 47:12",
        "- The Theory of Everything (2014), film, 2 h 03, not watched yet",
        "- Daredevil (2015), series, 3 seasons",
      ]);
      expect(out.summary).toBe("3 titres avec Charlie Cox sur Seedy");
      const nobody = await my_library.run({ person: "Nobody Atall" }, aiContext({ locale: "fr-FR" }));
      expect(nobody.text).toBe("Nobody called Nobody Atall on the user's server.\n(From the user's own server, Seedy: no page to cite.)");
      expect(nobody.summary).toBe("Personne du nom de Nobody Atall sur Seedy");
      const none = await my_library.run({ titles: ["Casanova"] }, aiContext({ locale: "fr-FR" }));
      expect(none.text).toBe("On the user's server:\n- nothing\nNot on the server: Casanova.\n(From the user's own server, Seedy: no page to cite.)");
      expect(none.summary).toBe("Pas sur Seedy");
      expect(none.sources).toBeUndefined();
    });
    expect((await my_library.run({}, aiContext())).text).toBe("Call my_library with titles or a person.");
  });

  test("my_library has nothing to cite without a Seedy address for links", async () => {
    const { my_library } = await tools({ publicUrl: "" });
    const out = await my_library.run({ titles: ["Stardust"] }, aiContext());
    expect(out.sources).toBeUndefined();
    expect(out.text).toEndWith("(From the user's own server, Seedy: no page to cite.)");
  });

  test("my_requests lists the requests and where each stands, or only the titles asked about", async () => {
    const { my_requests, fetch } = await tools();
    const day = fetch.opts.monday.slice(0, 10);
    const out = await my_requests.run({}, aiContext());
    expect(out.text).toBe(
      [
        "The user's requests in Seerr:",
        `- Paper Lanterns (film): available, requested ${day}`,
        `- Kin (series): processing, requested ${day}`,
        `- Boardwalk Empire (series): pending, requested ${day}`,
        "(From the user's own requests: no page to cite.)",
      ].join("\n"),
    );
    expect(out.summary).toBe("3 requests in Seerr · 1 pending");
    expect(out.sources).toBeUndefined();
    await french(async () => {
      const some = await my_requests.run({ titles: ["kin", "Dune"] }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(some.text).toBe(["The user's requests in Seerr:", `- Kin (series): processing, requested ${day}`, "Not requested: Dune.", "(From the user's own requests: no page to cite.)"].join("\n"));
      expect(some.summary).toBe("1 demande dans Seerr");
      const none = await my_requests.run({ titles: ["Dune"] }, aiContext({ locale: "fr-FR" }));
      expect(none.text).toBe("None of Dune is requested in Seerr.");
      expect(none.summary).toBe("Pas demandé dans Seerr");
    });
  });

  test("the tools throw when the server refuses, instead of saying nothing is there", async () => {
    const fetch = server({ jellyfinDown: true });
    slot.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    slot.configure({ ...SETTINGS, apiKey: "refused-key" });
    const { tools: offered } = await aiToolsOf(slot, fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
    await expect(offered.my_library.run({ titles: ["Stardust"] }, aiContext())).rejects.toThrow();
    slot.configure({ ...SETTINGS });
  });
});
