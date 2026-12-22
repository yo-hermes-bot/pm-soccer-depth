<script setup lang="ts">
import { computed } from "vue";

import { useGameStore } from "../../stores/game";

const game = useGameStore();

const warnings = computed(() => game.meta?.warnings ?? []);
</script>

<template>
  <footer v-if="warnings.length" class="warnings">
    <h2>Data warnings</h2>
    <ul>
      <li v-for="(warning, index) in warnings" :key="index">{{ warning }}</li>
    </ul>
  </footer>
</template>

<style scoped>
.warnings {
  margin-top: auto;
  padding-top: 0.75rem;
  border-top: 1px solid rgba(230, 230, 230, 0.08);
}

h2 {
  margin: 0 0 0.35rem;
  font-size: 0.66rem;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  opacity: 0.6;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  max-height: 8rem;
  overflow-y: auto;
}

li {
  position: relative;
  padding-left: 0.9rem;
  font-size: 0.68rem;
  line-height: 1.35;
  opacity: 0.65;
}

li::before {
  content: "!";
  position: absolute;
  left: 0;
  top: 0;
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 50%;
  background: rgba(240, 200, 8, 0.25);
  color: #f0c808;
  font-size: 0.5rem;
  line-height: 0.6rem;
  text-align: center;
  font-weight: 700;
}
</style>
