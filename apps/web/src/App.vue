<script setup lang="ts">
import { THEME } from "./shared/constants";

const theme = THEME;
</script>

<template>
  <main class="shell" :style="{ '--bg': theme.background, '--fg': theme.text }">
    <header class="masthead">
      <p class="eyebrow">Premier League · prediction markets</p>
      <h1>Soccer depth visualizer</h1>
      <p class="lede">
        Order book depth replay for two matches, synchronised with the match
        timeline.
      </p>
    </header>
    <section class="placeholder">
      <p>The replay workspace is being assembled.</p>
    </section>
  </main>
</template>

<style>
:root {
  color-scheme: dark;
}

html,
body,
#app {
  height: 100%;
}

body {
  margin: 0;
  background: var(--bg);
  color: var(--fg);
  font-family: "Inter", "Segoe UI", system-ui, sans-serif;
}

.shell {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  gap: 2rem;
  padding: 3rem clamp(1.5rem, 6vw, 5rem);
  box-sizing: border-box;
}

.masthead h1 {
  margin: 0.35rem 0 0.75rem;
  font-size: clamp(2rem, 5vw, 3.5rem);
  letter-spacing: -0.03em;
}

.eyebrow {
  margin: 0;
  text-transform: uppercase;
  letter-spacing: 0.18em;
  font-size: 0.72rem;
  opacity: 0.6;
}

.lede {
  max-width: 46ch;
  margin: 0;
  opacity: 0.75;
}

.placeholder {
  flex: 1;
  display: grid;
  place-items: center;
  border: 1px dashed rgba(230, 230, 230, 0.18);
  border-radius: 12px;
  opacity: 0.6;
}
</style>
