<script setup lang="ts">
import { withBase } from "vitepress";

const features = [
  {
    n: "01",
    label: "activate",
    title: "Activate like a venv",
    body: "A subshell with the env live — a (dev) prompt, a claude shim on PATH, the env dir as cwd. exit to leave.",
    link: "/guide/activate",
  },
  {
    n: "02",
    label: "scope",
    title: "A filter, not an identity",
    body: "Name the skills, plugins, and MCPs a task needs. The rest never loads, so it never costs context.",
    link: "/concepts/why",
  },
  {
    n: "03",
    label: "overlay",
    title: "Composable overlays",
    body: "Each run builds a fresh CLAUDE_CONFIG_DIR — symlinked globals, real local skills, purged orphans. No global mutation.",
    link: "/reference/overlay",
  },
  {
    n: "04",
    label: "account",
    title: "Per-venv accounts",
    body: "Bind a Claude Max account. Tokens stay in the OS keychain and reach claude through a pipe FD — never an env var.",
    link: "/guide/accounts",
  },
  {
    n: "05",
    label: "install",
    title: "Sandboxed install",
    body: "Run any installer in a sandboxed cwd + HOME, then harvest the skills it dropped into the env's local store.",
    link: "/guide/install-and-skills",
  },
  {
    n: "06",
    label: "wizard",
    title: "Interactive wizard",
    body: "init and edit open a five-tab picker for plugins, skills, MCPs, settings, and frozen user-setting snapshots.",
    link: "/guide/wizard",
  },
];
</script>

<template>
  <div class="ed">
    <!-- ── Hero ─────────────────────────────────────────────── -->
    <section class="hero">
      <div class="hero-copy">
        <p class="kicker reveal" style="--d: 0ms">
          taskvenv <span class="sep">/</span> scoped environments for Claude Code
        </p>
        <h1 class="reveal" style="--d: 70ms">
          Activate <em>only</em> what the task needs.
        </h1>
        <p class="lede reveal" style="--d: 150ms">
          Your global <code>~/.claude/</code> piles up skills, plugins, and
          connectors across every domain you touch — and each one costs context
          on every session. taskvenv is a virtualenv for your coding agent:
          name the set a task needs, activate it, throw it away.
        </p>
        <div class="cmd reveal" style="--d: 230ms">
          <span class="dollar">$</span> taskvenv activate dev
          <span class="caret" />
        </div>
        <div class="cta reveal" style="--d: 300ms">
          <a class="btn brand" :href="withBase('/guide/')">Get started</a>
          <a class="btn ghost" :href="withBase('/concepts/why')">Why taskvenv</a>
          <a class="btn bare" href="https://github.com/pedromezacasamuller/taskvenv">GitHub ↗</a>
        </div>
      </div>
      <div class="hero-fig reveal" style="--d: 200ms">
        <ScopeField />
      </div>
    </section>

    <!-- ── Command flow ─────────────────────────────────────── -->
    <section class="flow">
      <div class="flow-rail">
        <span class="rail-label">the thirty-second version</span>
      </div>
      <pre class="flow-code"><code><span class="c-dim">npm install -g</span> taskvenv
taskvenv <span class="c-acc">init</span> dev      <span class="c-dim"># pick skills · plugins · mcps · account</span>
taskvenv <span class="c-acc">activate</span> dev  <span class="c-dim"># drop into a subshell with just that set</span></code></pre>
    </section>

    <!-- ── Capabilities ─────────────────────────────────────── -->
    <section class="caps">
      <h2 class="caps-head">What you get</h2>
      <ul class="caps-grid">
        <li v-for="f in features" :key="f.n">
          <a :href="withBase(f.link)">
            <span class="n">{{ f.n }}</span>
            <span class="lbl">{{ f.label }}</span>
            <h3>{{ f.title }}</h3>
            <p>{{ f.body }}</p>
            <span class="go">read →</span>
          </a>
        </li>
      </ul>
    </section>

    <!-- ── Pull quote ───────────────────────────────────────── -->
    <section class="quote">
      <span class="q-mark">“</span>
      <blockquote>
        An env is a <em>filter</em> over your global registry —<br />
        not a snapshot of who you are.
      </blockquote>
      <a class="q-link" :href="withBase('/concepts/why')">The reframe →</a>
    </section>

    <!-- ── Final CTA ────────────────────────────────────────── -->
    <section class="end">
      <div>
        <p class="end-kick">macOS · Linux · Node ≥ 20</p>
        <h2>Scope your next task.</h2>
      </div>
      <a class="btn brand big" :href="withBase('/guide/installation')">Install taskvenv →</a>
    </section>
  </div>
</template>

<style scoped>
.ed {
  max-width: 1180px;
  margin: 0 auto;
  padding: 0 28px 100px;
}

/* ── Reveal on load ── */
.reveal {
  opacity: 0;
  animation: rise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
  animation-delay: var(--d, 0ms);
}
@keyframes rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .reveal { animation: none; opacity: 1; }
}

/* ── Hero ── */
.hero {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 56px;
  align-items: center;
  padding: clamp(48px, 7vw, 96px) 0 clamp(40px, 5vw, 72px);
  border-bottom: 1px solid var(--hairline);
}
.kicker {
  font-family: var(--font-mono);
  font-size: 0.78rem;
  letter-spacing: 0.04em;
  color: var(--ink-faint);
  text-transform: uppercase;
  margin: 0 0 22px;
}
.kicker .sep { color: var(--accent); margin: 0 4px; }
.hero h1 {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: clamp(2.5rem, 1.3rem + 4.6vw, 4.6rem);
  line-height: 0.98;
  letter-spacing: -0.03em;
  color: var(--ink);
  margin: 0 0 26px;
}
.hero h1 em {
  font-style: normal;
  color: var(--accent);
}
.lede {
  font-size: 1.08rem;
  line-height: 1.62;
  color: var(--ink-soft);
  max-width: 34em;
  margin: 0 0 30px;
}
.lede code {
  font-family: var(--font-mono);
  font-size: 0.9em;
  background: var(--paper-raise);
  border: 1px solid var(--hairline);
  border-radius: 3px;
  padding: 0.05em 0.35em;
}
.cmd {
  font-family: var(--font-mono);
  font-size: 0.98rem;
  color: var(--ink);
  background: var(--paper-sink);
  border: 1px solid var(--hairline);
  border-left: 3px solid var(--accent);
  padding: 14px 18px;
  margin: 0 0 30px;
  display: flex;
  align-items: center;
}
.cmd .dollar { color: var(--accent); margin-right: 12px; }
.cmd .caret {
  width: 9px;
  height: 1.1em;
  background: var(--accent);
  margin-left: 8px;
  animation: blink 1.1s step-end infinite;
}
@keyframes blink { 50% { opacity: 0; } }

.cta { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }
.btn {
  font-family: var(--font-mono);
  font-size: 0.86rem;
  font-weight: 500;
  padding: 11px 20px;
  border-radius: 2px;
  text-decoration: none;
  transition: all 0.16s;
  border: 1px solid transparent;
}
.btn.brand { background: var(--accent); color: var(--paper-on-accent); }
.btn.brand:hover { background: var(--accent-2); }
.btn.ghost { border-color: var(--ink); color: var(--ink); }
.btn.ghost:hover { background: var(--ink); color: var(--paper); }
.btn.bare { color: var(--ink-soft); padding-left: 6px; }
.btn.bare:hover { color: var(--accent); }
.btn.big { padding: 15px 26px; font-size: 0.95rem; }

/* ── Command flow ── */
.flow {
  display: grid;
  grid-template-columns: 200px 1fr;
  gap: 32px;
  padding: 44px 0;
  border-bottom: 1px solid var(--hairline);
  align-items: start;
}
.rail-label {
  font-family: var(--font-mono);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.72rem;
  color: var(--ink-faint);
}
.flow-code {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.95rem;
  line-height: 1.85;
  color: var(--ink);
  overflow-x: auto;
}
.flow-code .c-dim { color: var(--ink-faint); }
.flow-code .c-acc { color: var(--accent); }

/* ── Capabilities ── */
.caps { padding: 56px 0 12px; }
.caps-head {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 1.7rem;
  letter-spacing: -0.02em;
  margin: 0 0 28px;
}
.caps-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border-top: 1px solid var(--hairline);
  border-left: 1px solid var(--hairline);
}
.caps-grid li {
  border-right: 1px solid var(--hairline);
  border-bottom: 1px solid var(--hairline);
}
.caps-grid a {
  display: block;
  height: 100%;
  padding: 26px 24px 22px;
  text-decoration: none;
  color: var(--ink);
  position: relative;
  transition: background 0.18s;
}
.caps-grid a:hover { background: var(--paper-raise); }
.caps-grid .n {
  font-family: var(--font-mono);
  font-size: 0.78rem;
  color: var(--ink-faint);
}
.caps-grid .lbl {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--accent);
  margin-left: 10px;
}
.caps-grid h3 {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 1.16rem;
  letter-spacing: -0.01em;
  margin: 16px 0 8px;
}
.caps-grid p {
  font-size: 0.92rem;
  line-height: 1.6;
  color: var(--ink-soft);
  margin: 0 0 18px;
}
.caps-grid .go {
  font-family: var(--font-mono);
  font-size: 0.78rem;
  color: var(--ink-faint);
  transition: color 0.16s;
}
.caps-grid a:hover .go { color: var(--accent); }

/* ── Pull quote ── */
.quote {
  padding: 80px 0;
  text-align: center;
  position: relative;
}
.q-mark {
  font-family: var(--font-display);
  font-size: 5rem;
  line-height: 0;
  color: var(--accent);
  display: block;
  height: 2.2rem;
}
.quote blockquote {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: clamp(1.5rem, 1rem + 2.2vw, 2.5rem);
  line-height: 1.18;
  letter-spacing: -0.02em;
  color: var(--ink);
  margin: 0 auto 22px;
  max-width: 18em;
  border: 0;
  padding: 0;
}
.quote blockquote em { font-style: italic; color: var(--accent); }
.q-link {
  font-family: var(--font-mono);
  font-size: 0.82rem;
  color: var(--ink-soft);
  text-decoration: none;
}
.q-link:hover { color: var(--accent); }

/* ── End ── */
.end {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  padding: 44px 36px;
  border: 1px solid var(--ink);
  flex-wrap: wrap;
}
.end-kick {
  font-family: var(--font-mono);
  text-transform: uppercase;
  letter-spacing: 0.07em;
  font-size: 0.72rem;
  color: var(--ink-faint);
  margin: 0 0 8px;
}
.end h2 {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: clamp(1.6rem, 1rem + 2vw, 2.4rem);
  letter-spacing: -0.02em;
  margin: 0;
}

/* ── Responsive ── */
@media (max-width: 860px) {
  .hero { grid-template-columns: 1fr; gap: 40px; }
  .flow { grid-template-columns: 1fr; gap: 16px; }
  .caps-grid { grid-template-columns: 1fr; }
}
</style>
