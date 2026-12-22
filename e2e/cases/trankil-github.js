export default [
  { q: "react github", kind: "github", has: [/(?:facebook|react)\/react/, /JavaScript/, /git clone https:\/\/github\.com\/(?:facebook|react)\/react/, "Latest"], not: [/· \d+\.\d+\.\d+ \w+ \d/] },
  { q: "degoog github", kind: "github", has: ["degoog", "git clone"] },
  { q: "facebook/react", none: "github" },
  { q: "facebook/react github", kind: "github", has: [/(?:facebook|react)\/react/] },
  { q: "github.com/vercel/next.js", kind: "github", has: ["vercel/next.js"] },
  { q: "https://github.com/sveltejs/svelte", kind: "github", has: ["sveltejs/svelte"] },
  { q: "dépôt github de vscode", kind: "github", has: ["microsoft/vscode", "Dernière", "Tickets"], not: ["Latest", "Issues"] },
  { q: "vscode sur github", kind: "github", has: ["microsoft/vscode", /fourches?|forks?/] },
  { q: "github login", none: "github" },
  { q: "github copilot", none: "github" },
  { q: "github pages", none: "github" },
  { q: "zzqxwv-nonexistent-repo github", none: "github" },
];
