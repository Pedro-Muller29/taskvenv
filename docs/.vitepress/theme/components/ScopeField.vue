<script setup lang="ts">
// The product thesis as a picture: a dim global registry, a lit subset (your
// scope). The lit chips "activate" in sequence on load.
const chips: { label: string; lit?: boolean }[] = [
  { label: "figma" },
  { label: "feature-dev", lit: true },
  { label: "k8s" },
  { label: "marketing" },
  { label: "code-review", lit: true },
  { label: "blender" },
  { label: "gmail" },
  { label: "playwright", lit: true },
  { label: "terraform" },
  { label: "video-edit" },
  { label: "tlc-specs", lit: true },
  { label: "stripe" },
  { label: "sql" },
  { label: "calendar" },
];

let litSeen = 0;
const litCount = chips.filter((c) => c.lit).length;
function delay(c: { lit?: boolean }): string {
  if (!c.lit) return "0ms";
  const d = 360 + litSeen * 140;
  litSeen += 1;
  return `${d}ms`;
}
</script>

<template>
  <figure class="scope">
    <span class="crop tl" /><span class="crop tr" />
    <span class="crop bl" /><span class="crop br" />

    <figcaption class="scope-cap">
      <span class="reg">~/.claude</span>
      <span class="arrow">→</span>
      <span class="env">(dev)</span>
      <span class="count">{{ litCount }} of {{ chips.length }} active</span>
    </figcaption>

    <div class="grid">
      <span
        v-for="c in chips"
        :key="c.label"
        class="chip"
        :class="{ lit: c.lit }"
        :style="{ animationDelay: delay(c) }"
      >{{ c.label }}</span>
    </div>
  </figure>
</template>

<style scoped>
.scope {
  position: relative;
  margin: 0;
  padding: 26px 24px 22px;
  background: var(--paper-raise);
  border: 1px solid var(--hairline);
}
.crop {
  position: absolute;
  width: 11px;
  height: 11px;
  border: 2px solid var(--accent);
}
.crop.tl { top: -1px; left: -1px; border-right: 0; border-bottom: 0; }
.crop.tr { top: -1px; right: -1px; border-left: 0; border-bottom: 0; }
.crop.bl { bottom: -1px; left: -1px; border-right: 0; border-top: 0; }
.crop.br { bottom: -1px; right: -1px; border-left: 0; border-top: 0; }

.scope-cap {
  display: flex;
  align-items: center;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.02em;
  color: var(--ink-faint);
  margin-bottom: 16px;
}
.scope-cap .reg { color: var(--ink-faint); }
.scope-cap .arrow { color: var(--ink-faint); }
.scope-cap .env { color: var(--accent); font-weight: 600; }
.scope-cap .count { margin-left: auto; }

.grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  font-family: var(--font-mono);
  font-size: 0.78rem;
  padding: 5px 10px;
  border: 1px solid var(--hairline);
  border-radius: 2px;
  color: var(--ink-faint);
  background: transparent;
  opacity: 0;
  animation: settle 0.5s ease forwards;
}
.chip.lit {
  color: var(--accent);
  border-color: var(--accent);
  background: var(--accent-soft);
  font-weight: 500;
  animation: activate 0.55s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
}
@keyframes settle {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 0.85; transform: none; }
}
@keyframes activate {
  0% { opacity: 0; transform: translateY(6px) scale(0.96); }
  60% { opacity: 1; }
  100% { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .chip,
  .chip.lit { animation: none; opacity: 1; }
}
</style>
