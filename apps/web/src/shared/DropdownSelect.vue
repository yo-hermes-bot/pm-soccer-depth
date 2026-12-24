<script setup lang="ts" generic="T extends string | number">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: T
    options: readonly { value: T; label: string }[]
    ariaLabel: string
    disabled?: boolean
    title?: string
    size?: 'sm' | 'md'
  }>(),
  {
    disabled: false,
    title: undefined,
    size: 'md',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: T]
}>()

const listboxId = `dropdown-listbox-${useId()}`

const OPTION_HEIGHT_MD = 30
const OPTION_HEIGHT_SM = 28
const MENU_CHROME = 10
const MENU_GAP = 4
const MENU_MAX_HEIGHT = 280
const VIEWPORT_MARGIN = 8

const rootEl = ref<HTMLElement | null>(null)
const triggerEl = ref<HTMLButtonElement | null>(null)
const menuEl = ref<HTMLUListElement | null>(null)
const open = ref(false)
const activeIndex = ref(0)
const dropUp = ref(false)
const alignEnd = ref(false)

const selectedIndex = computed(() =>
  props.options.findIndex((option) => option.value === props.modelValue),
)
const selectedLabel = computed(() => {
  const option = props.options[selectedIndex.value]
  return option ? option.label : String(props.modelValue)
})

let searchBuffer = ''
let searchTimer: number | null = null

function optionId(index: number): string {
  return `${listboxId}-option-${index}`
}

function clampIndex(index: number): number {
  if (props.options.length === 0) return 0
  return Math.min(props.options.length - 1, Math.max(0, index))
}

function updateVerticalPlacement(menuHeight: number): void {
  const rect = triggerEl.value?.getBoundingClientRect()
  if (!rect) return
  const below = window.innerHeight - rect.bottom - MENU_GAP - VIEWPORT_MARGIN
  const above = rect.top - MENU_GAP - VIEWPORT_MARGIN
  dropUp.value = menuHeight > below && above > below
}

function openMenu(initialIndex = selectedIndex.value): void {
  if (props.disabled || props.options.length === 0) return
  activeIndex.value = clampIndex(initialIndex)
  const optionHeight = props.size === 'sm' ? OPTION_HEIGHT_SM : OPTION_HEIGHT_MD
  const estimated = Math.min(
    props.options.length * optionHeight + MENU_CHROME,
    MENU_MAX_HEIGHT,
  )
  updateVerticalPlacement(estimated)
  alignEnd.value = false
  open.value = true
  void nextTick(() => {
    const trigger = triggerEl.value
    const menu = menuEl.value
    if (!trigger || !menu) return
    const rect = trigger.getBoundingClientRect()
    const menuRect = menu.getBoundingClientRect()
    updateVerticalPlacement(menuRect.height)
    const overflowsRight = rect.left + menuRect.width > window.innerWidth - VIEWPORT_MARGIN
    const fitsLeft = rect.right - menuRect.width >= VIEWPORT_MARGIN
    alignEnd.value = overflowsRight && fitsLeft
    scrollActiveIntoView()
  })
}

function closeMenu(returnFocus = false): void {
  if (!open.value) return
  open.value = false
  if (returnFocus) triggerEl.value?.focus()
}

function toggleMenu(): void {
  if (open.value) closeMenu()
  else openMenu()
}

function scrollActiveIntoView(): void {
  const options = menuEl.value?.querySelectorAll<HTMLElement>('[role="option"]')
  options?.[activeIndex.value]?.scrollIntoView({ block: 'nearest' })
}

function setActive(index: number, scroll = false): void {
  const next = clampIndex(index)
  if (next === activeIndex.value) return
  activeIndex.value = next
  if (scroll) void nextTick(scrollActiveIntoView)
}

function choose(index: number): void {
  const option = props.options[index]
  if (!option) return
  if (option.value !== props.modelValue) emit('update:modelValue', option.value)
  closeMenu(true)
}

function onDocumentPointerDown(event: PointerEvent): void {
  if (!open.value) return
  const target = event.target as Node | null
  if (target && rootEl.value?.contains(target)) return
  closeMenu()
}

function onWindowResize(): void {
  closeMenu()
}

function onOptionKey(event: KeyboardEvent): boolean {
  const last = props.options.length - 1
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      setActive(activeIndex.value >= last ? 0 : activeIndex.value + 1, true)
      return true
    case 'ArrowUp':
      event.preventDefault()
      setActive(activeIndex.value <= 0 ? last : activeIndex.value - 1, true)
      return true
    case 'Home':
      event.preventDefault()
      setActive(0, true)
      return true
    case 'End':
      event.preventDefault()
      setActive(last, true)
      return true
    case 'Enter':
    case ' ':
      event.preventDefault()
      choose(activeIndex.value)
      return true
    case 'Escape':
      event.preventDefault()
      closeMenu()
      return true
    case 'Tab':
      closeMenu()
      return false
    default:
      return false
  }
}

function onTypeahead(key: string, wasOpen: boolean): void {
  searchBuffer += key.toLowerCase()
  if (searchTimer != null) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    searchBuffer = ''
    searchTimer = null
  }, 600)
  const start = wasOpen
    ? activeIndex.value + 1
    : Math.max(selectedIndex.value + 1, 0)
  for (let offset = 0; offset < props.options.length; offset += 1) {
    const index = (start + offset) % props.options.length
    if (props.options[index].label.toLowerCase().startsWith(searchBuffer)) {
      if (!wasOpen) openMenu(index)
      else setActive(index, true)
      return
    }
  }
}

function onTriggerKeydown(event: KeyboardEvent): void {
  if (props.disabled) return
  if (open.value) {
    if (!onOptionKey(event) && event.key.length === 1) onTypeahead(event.key, true)
    return
  }
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      openMenu(selectedIndex.value >= 0 ? selectedIndex.value : 0)
      return
    case 'ArrowUp':
      event.preventDefault()
      openMenu(selectedIndex.value >= 0 ? selectedIndex.value : props.options.length - 1)
      return
    case 'Home':
      event.preventDefault()
      openMenu(0)
      return
    case 'End':
      event.preventDefault()
      openMenu(props.options.length - 1)
      return
    case 'Escape':
      return
    case ' ':
    case 'Enter':
    case 'Tab':
      return
    default:
      if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
        onTypeahead(event.key, false)
      }
  }
}

watch(
  () => props.modelValue,
  () => {
    if (open.value && selectedIndex.value >= 0) activeIndex.value = selectedIndex.value
  },
)

watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) closeMenu()
  },
)

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  window.addEventListener('resize', onWindowResize)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  window.removeEventListener('resize', onWindowResize)
  if (searchTimer != null) window.clearTimeout(searchTimer)
})
</script>

<template>
  <div ref="rootEl" class="dropdown" :class="[`dropdown--${size}`, { 'dropdown--open': open }]">
    <button
      ref="triggerEl"
      type="button"
      class="dropdown-trigger"
      role="combobox"
      aria-haspopup="listbox"
      :aria-label="ariaLabel"
      :aria-expanded="open"
      :aria-controls="listboxId"
      :aria-activedescendant="open ? optionId(activeIndex) : undefined"
      :title="title"
      :disabled="disabled"
      @click="toggleMenu"
      @keydown="onTriggerKeydown"
    >
      <span class="dropdown-value">{{ selectedLabel }}</span>
      <svg
        class="dropdown-chevron"
        viewBox="0 0 12 12"
        width="12"
        height="12"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M2.5 4.5 6 8l3.5-3.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>

    <Transition name="dropdown-menu">
      <ul
        v-if="open"
        :id="listboxId"
        ref="menuEl"
        class="dropdown-menu"
        :class="{
          'dropdown-menu--up': dropUp,
          'dropdown-menu--end': alignEnd,
        }"
        role="listbox"
        :aria-label="ariaLabel"
        @mousedown.prevent
      >
        <li
          v-for="(option, index) in options"
          :id="optionId(index)"
          :key="String(option.value)"
          class="dropdown-option"
          :class="{
            'is-selected': option.value === modelValue,
            'is-active': index === activeIndex,
          }"
          role="option"
          :aria-selected="option.value === modelValue"
          @pointermove="setActive(index)"
          @click="choose(index)"
        >
          <span class="dropdown-option-label">{{ option.label }}</span>
          <span class="dropdown-check" aria-hidden="true">
            <svg
              v-if="option.value === modelValue"
              viewBox="0 0 12 12"
              width="12"
              height="12"
              focusable="false"
            >
              <path
                d="M2 6.2 4.8 9 10 3"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
        </li>
      </ul>
    </Transition>
  </div>
</template>

<style scoped>
.dropdown {
  position: relative;
  display: inline-flex;
  min-width: 0;
  vertical-align: middle;
}

.dropdown-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-xs);
  width: 100%;
  min-width: 0;
  height: var(--control-height);
  padding: 0 var(--space-xs) 0 var(--space-sm);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-panel-inset);
  color: var(--color-text);
  font-size: var(--font-sm);
  font-variant-numeric: tabular-nums;
  line-height: var(--leading-tight);
  cursor: pointer;
  transition:
    border-color var(--motion-fast) ease,
    background-color var(--motion-fast) ease,
    box-shadow var(--motion-fast) ease;
}

.dropdown--sm .dropdown-trigger {
  height: 1.75rem;
  padding: 0 var(--space-2xs) 0 var(--space-xs);
  font-size: var(--font-xs);
}

.dropdown-trigger:hover:not(:disabled) {
  border-color: var(--color-text);
}

.dropdown--open .dropdown-trigger {
  border-color: var(--color-accent);
  background: var(--color-panel);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-accent) 22%, transparent);
}

.dropdown-trigger:disabled {
  opacity: var(--disabled-opacity);
  cursor: not-allowed;
}

.dropdown-value {
  min-width: 0;
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dropdown-chevron {
  flex: 0 0 auto;
  color: var(--color-muted);
  transition:
    transform var(--motion-fast) ease,
    color var(--motion-fast) ease;
}

.dropdown-trigger:hover:not(:disabled) .dropdown-chevron,
.dropdown--open .dropdown-chevron {
  color: var(--color-text);
}

.dropdown--open .dropdown-chevron {
  transform: rotate(180deg);
}

.dropdown-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  min-width: 100%;
  width: max-content;
  max-width: min(18rem, calc(100vw - 1rem));
  max-height: 17.5rem;
  margin: 0;
  padding: 4px;
  overflow-y: auto;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
  box-shadow:
    0 10px 24px -8px rgb(0 0 0 / 0.24),
    0 2px 6px rgb(0 0 0 / 0.08);
  list-style: none;
  scrollbar-width: thin;
  transform-origin: top left;
}

.dropdown-menu--up {
  top: auto;
  bottom: calc(100% + 4px);
  transform-origin: bottom left;
}

.dropdown-menu--end {
  right: 0;
  left: auto;
  transform-origin: top right;
}

.dropdown-menu--up.dropdown-menu--end {
  transform-origin: bottom right;
}

.dropdown-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-md);
  min-height: 1.875rem;
  padding: 0 var(--space-2xs) 0 var(--space-sm);
  border-radius: var(--radius-xs);
  color: var(--color-text);
  font-size: var(--font-sm);
  line-height: var(--leading-tight);
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition:
    background-color var(--motion-fast) ease,
    color var(--motion-fast) ease;
}

.dropdown--sm .dropdown-option {
  min-height: 1.75rem;
  padding-left: var(--space-xs);
  font-size: var(--font-xs);
}

.dropdown-option.is-active {
  background: var(--tint-row-hover);
}

.dropdown-option.is-selected {
  background: var(--tint-active-row);
  color: var(--color-text-strong);
  font-weight: var(--weight-semibold);
}

.dropdown-option.is-selected.is-active {
  background: color-mix(in srgb, var(--color-accent) 16%, transparent);
}

.dropdown-option-label {
  overflow: hidden;
  text-overflow: ellipsis;
}

.dropdown-check {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 12px;
  color: var(--color-accent);
}

.dropdown-menu-enter-active,
.dropdown-menu-leave-active {
  transition:
    opacity var(--motion-fast) ease,
    transform var(--motion-fast) ease;
}

.dropdown-menu-leave-active {
  pointer-events: none;
}

.dropdown-menu-enter-from,
.dropdown-menu-leave-to {
  opacity: 0;
  transform: translateY(-3px) scale(0.98);
}

.dropdown-menu--up.dropdown-menu-enter-from,
.dropdown-menu--up.dropdown-menu-leave-to {
  transform: translateY(3px) scale(0.98);
}

@media (max-width: 900px) {
  .dropdown-trigger {
    height: var(--touch-target-size);
  }

  .dropdown--sm .dropdown-trigger {
    height: var(--touch-target-size);
  }

  .dropdown-option {
    min-height: var(--touch-target-size);
  }
}
</style>
