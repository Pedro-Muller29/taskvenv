import { defineConfig } from "vitepress";

// GitHub Pages project site → served under /taskvenv/.
// If you later point a custom domain at it, change `base` to "/".
const base = "/taskvenv/";
const site = "https://pedromezacasamuller.github.io/taskvenv/";

export default defineConfig({
  lang: "en-US",
  title: "taskvenv",
  description: "Virtualenvs for your coding agent — scoped, task-mode Claude Code environments.",
  base,
  cleanUrls: true,
  lastUpdated: true,

  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: `${base}favicon.svg` }],
    ["meta", { name: "theme-color", content: "#e2380f" }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:title", content: "taskvenv" }],
    ["meta", { property: "og:description", content: "Virtualenvs for your coding agent — scoped, task-mode Claude Code environments." }],
    ["meta", { property: "og:image", content: `${site}og.png` }],
    ["meta", { property: "og:url", content: site }],
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
    ["meta", { name: "twitter:image", content: `${site}og.png` }],
  ],

  themeConfig: {
    logo: { light: "/logo.svg", dark: "/logo-dark.svg" },
    siteTitle: "taskvenv",

    nav: [
      { text: "Guide", link: "/guide/", activeMatch: "/guide/" },
      { text: "Reference", link: "/reference/cli", activeMatch: "/reference/" },
      { text: "Concepts", link: "/concepts/why", activeMatch: "/concepts/" },
      { text: "Design", link: "/design/", activeMatch: "/design/" },
      { text: "v0.1.0", link: "/design/" },
    ],

    sidebar: {
      "/guide/": [
        {
          text: "Getting started",
          items: [
            { text: "Introduction", link: "/guide/" },
            { text: "Installation", link: "/guide/installation" },
            { text: "Quickstart", link: "/guide/quickstart" },
          ],
        },
        {
          text: "Workflows",
          items: [
            { text: "Activate", link: "/guide/activate" },
            { text: "Run (one-shot)", link: "/guide/run" },
            { text: "Install & skills", link: "/guide/install-and-skills" },
            { text: "Accounts", link: "/guide/accounts" },
            { text: "The wizard", link: "/guide/wizard" },
          ],
        },
      ],
      "/reference/": [
        {
          text: "Reference",
          items: [
            { text: "CLI commands", link: "/reference/cli" },
            { text: "Manifest (env.yaml)", link: "/reference/manifest" },
            { text: "The overlay", link: "/reference/overlay" },
            { text: "Keychain backends", link: "/reference/keychain" },
          ],
        },
      ],
      "/concepts/": [
        {
          text: "Concepts",
          items: [
            { text: "Why taskvenv", link: "/concepts/why" },
            { text: "The isolation model", link: "/concepts/isolation" },
          ],
        },
      ],
      "/design/": [
        {
          text: "Design & rationale",
          items: [
            { text: "Overview", link: "/design/" },
            { text: "ADR 0001 — Architecture", link: "/adr/0001-foundational-architecture" },
          ],
        },
      ],
    },

    socialLinks: [
      { icon: "github", link: "https://github.com/pedromezacasamuller/taskvenv" },
    ],

    editLink: {
      pattern: "https://github.com/pedromezacasamuller/taskvenv/edit/main/docs/:path",
      text: "Edit this page on GitHub",
    },

    search: { provider: "local" },

    footer: {
      message: "Released under the MIT License.",
      copyright: "taskvenv — virtualenvs for your coding agent.",
    },
  },
});
