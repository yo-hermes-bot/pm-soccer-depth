<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RAIL_DRAWER_LABELS } from './constants'

const dialogRef = ref<HTMLDialogElement | null>(null)
const drawerOpen = ref(false)
let desktopQuery: MediaQueryList | null = null

function openDrawer(): void {
  drawerOpen.value = true
  dialogRef.value?.showModal()
}

function closeDrawer(): void {
  dialogRef.value?.close()
}

function onDialogClose(): void {
  drawerOpen.value = false
}

function onDialogClick(event: MouseEvent): void {
  if (event.target === dialogRef.value) closeDrawer()
}

function onDesktopChange(event: MediaQueryListEvent): void {
  if (event.matches) closeDrawer()
}

onMounted(() => {
  desktopQuery = window.matchMedia('(min-width: 901px)')
  desktopQuery.addEventListener('change', onDesktopChange)
})

onBeforeUnmount(() => {
  desktopQuery?.removeEventListener('change', onDesktopChange)
})
</script>

<template>
  <button
    type="button"
    class="rail-drawer-button"
    aria-haspopup="dialog"
    :aria-expanded="drawerOpen"
    @click="openDrawer"
  >
    {{ RAIL_DRAWER_LABELS.button }}
  </button>
  <dialog
    ref="dialogRef"
    class="rail-dialog"
    :aria-label="RAIL_DRAWER_LABELS.button"
    @click="onDialogClick"
    @close="onDialogClose"
  >
    <button type="button" class="rail-drawer-close" @click="closeDrawer">
      {{ RAIL_DRAWER_LABELS.close }}
    </button>
    <slot />
  </dialog>
</template>

<style scoped>
.rail-dialog {
  padding: 0;
  margin: 0;
  border: none;
  background: var(--color-rail);
  color: var(--color-text);
}

.rail-drawer-button,
.rail-drawer-close {
  display: none;
}

@media (max-width: 900px) {
  .rail-dialog[open] {
    position: fixed;
    inset: 0 auto 0 0;
    display: flex;
    flex-direction: column;
    width: min(85vw, var(--left-pane-width));
    max-width: 85vw;
    height: 100vh;
    height: 100dvh;
    max-height: none;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--color-border) transparent;
  }

  .rail-dialog::backdrop {
    background: rgb(0 0 0 / 0.35);
  }

  .rail-drawer-button {
    display: flex;
    align-items: center;
    justify-self: start;
    min-height: var(--touch-target-size);
    margin: var(--space-sm) var(--rail-padding-x) 0;
    padding: 0 var(--space-md);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-panel-raised);
    color: var(--color-text-strong);
    font: inherit;
    font-size: var(--font-sm);
    font-weight: var(--weight-semibold);
    text-align: left;
    cursor: pointer;
  }

  .rail-drawer-button:hover {
    border-color: var(--color-accent);
    background: var(--tint-active-row);
  }

  .rail-drawer-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    align-self: flex-end;
    min-height: var(--touch-target-size);
    margin: var(--space-xs) var(--space-sm) 0;
    padding: 0 var(--space-md);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--font-sm);
    font-weight: var(--weight-medium);
    cursor: pointer;
  }
}

@media (min-width: 901px) {
  .rail-dialog {
    position: sticky;
    top: var(--top-bar-height);
    align-self: start;
    display: flex;
    flex-direction: column;
    width: auto;
    max-width: none;
    height: auto;
    max-height: calc(100vh - var(--top-bar-height));
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--color-border) transparent;
  }
}
</style>
