export function handlePlaybackSpaceKeydown(
  event: KeyboardEvent,
  toggle: () => void,
): void {
  if (event.code !== 'Space' && event.key !== ' ') return
  const target = event.target
  if (target instanceof HTMLElement) {
    if (target.isContentEditable) return
    const tag = target.tagName
    if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return
    if (tag === 'INPUT' && (target as HTMLInputElement).type !== 'range') return
  }
  event.preventDefault()
  if (event.repeat) return
  toggle()
}
