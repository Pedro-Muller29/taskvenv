import DefaultTheme from "vitepress/theme";
import type { Theme } from "vitepress";

// Self-hosted type system (Fontsource) — display / body / mono.
import "@fontsource/bricolage-grotesque/600.css";
import "@fontsource/bricolage-grotesque/700.css";
import "@fontsource-variable/hanken-grotesk/wght.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";

import "./styles/tokens.css";
import "./styles/doc.css";

import HomeEditorial from "./components/HomeEditorial.vue";
import ScopeField from "./components/ScopeField.vue";

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component("HomeEditorial", HomeEditorial);
    app.component("ScopeField", ScopeField);
  },
} satisfies Theme;
