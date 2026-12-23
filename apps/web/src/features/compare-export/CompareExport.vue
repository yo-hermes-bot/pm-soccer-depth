<script setup lang="ts">
import { ref } from 'vue'
import {
  COMPARE_EXPORT,
  COMPARE_EXPORT_LABELS,
} from '../../shared/constants'
import { useCompareStore } from '../../stores/compare'
import {
  downloadExportBlob,
  isVideoExportSupported,
  runExportVideo,
} from './exportVideo'

const store = useCompareStore()
const exportLength = ref<number>(COMPARE_EXPORT.defaultLength)
const busy = ref(false)
const status = ref('')
const readyBlob = ref<Blob | null>(null)
let cancelFlag = false

function onLengthChange(event: Event): void {
  exportLength.value = Number((event.target as HTMLSelectElement).value)
}

async function onExportClick(): Promise<void> {
  if (busy.value) {
    cancelFlag = true
    return
  }
  readyBlob.value = null
  status.value = ''
  if (!isVideoExportSupported()) {
    status.value = COMPARE_EXPORT_LABELS.unsupported
    return
  }
  busy.value = true
  cancelFlag = false
  const startSec = store.currentSec
  store.pause()
  try {
    const outcome = await runExportVideo({
      lengthSec: exportLength.value,
      windowStart: store.windowStart,
      windowEnd: store.windowEnd,
      seek: (sec) => store.seek(sec),
      onStatus: (message) => {
        status.value = message
      },
      isCancelled: () => cancelFlag,
    })
    if (outcome.kind === 'done') {
      readyBlob.value = outcome.blob
      status.value = COMPARE_EXPORT_LABELS.ready
    } else if (outcome.kind === 'cancelled') {
      status.value = COMPARE_EXPORT_LABELS.cancelled
    } else if (outcome.kind === 'unsupported') {
      status.value = COMPARE_EXPORT_LABELS.unsupported
    } else {
      status.value = `${COMPARE_EXPORT_LABELS.failedPrefix}${outcome.message}`
    }
  } finally {
    store.seek(startSec)
    busy.value = false
  }
}

function onSaveClick(): void {
  if (!readyBlob.value) return
  try {
    downloadExportBlob(readyBlob.value, store.selectedSlug)
    status.value = COMPARE_EXPORT_LABELS.saved
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    status.value = `${COMPARE_EXPORT_LABELS.notSavedPrefix}${message}${COMPARE_EXPORT_LABELS.notSavedSuffix}`
  }
}
</script>

<template>
  <div
    class="compare-export"
    data-compare-export
    role="group"
    :aria-label="COMPARE_EXPORT_LABELS.exports"
  >
    <span class="export-message" role="status" aria-live="polite">{{ status }}</span>
    <select
      :value="exportLength"
      :aria-label="COMPARE_EXPORT_LABELS.lengthAria"
      :disabled="busy"
      @change="onLengthChange"
    >
      <option
        v-for="length in COMPARE_EXPORT.lengths"
        :key="length"
        :value="length"
      >
        {{ length }} {{ COMPARE_EXPORT_LABELS.secondsSuffix }}
      </option>
    </select>
    <button
      type="button"
      class="export-button"
      :aria-label="busy ? COMPARE_EXPORT_LABELS.cancelButton : COMPARE_EXPORT_LABELS.exportButton"
      @click="onExportClick"
    >
      {{ busy ? COMPARE_EXPORT_LABELS.cancelButton : COMPARE_EXPORT_LABELS.exportButton }}
    </button>
    <button
      v-if="readyBlob"
      type="button"
      class="export-button"
      @click="onSaveClick"
    >
      {{ COMPARE_EXPORT_LABELS.saveButton }}
    </button>
  </div>
</template>

<style scoped>
.compare-export {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-sm);
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: var(--font-xs);
}

.export-message {
  color: var(--color-muted);
}

.compare-export select,
.export-button {
  height: var(--control-height);
  padding: 0 var(--space-sm);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-panel-inset);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--font-sm);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition:
    border-color var(--motion-fast) ease,
    background-color var(--motion-fast) ease;
}

.export-button {
  background: var(--color-panel-raised);
}

.compare-export select:hover:not(:disabled),
.export-button:hover {
  border-color: var(--color-accent);
}

.export-button:hover {
  background: var(--tint-active-row);
}

.compare-export select:disabled {
  opacity: var(--disabled-opacity);
  cursor: not-allowed;
}

@media (max-width: 767px) {
  .compare-export {
    margin-left: 0;
  }
}
</style>
