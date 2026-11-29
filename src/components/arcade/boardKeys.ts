import type { KeyboardEvent } from 'react';

/** Keep directional reading in the scorecard while the cartridge is listening for navigation. */
export function scrollArcadeBoard(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const list = event.currentTarget;
  const page = Math.max(44, list.clientHeight - 44);
  switch (event.key) {
    case 'Home':
      list.scrollTop = 0;
      break;
    case 'End':
      list.scrollTop = list.scrollHeight;
      break;
    case 'PageUp':
      list.scrollTop -= page;
      break;
    case 'PageDown':
      list.scrollTop += page;
      break;
    case 'ArrowUp':
      list.scrollTop -= 44;
      break;
    case 'ArrowDown':
      list.scrollTop += 44;
      break;
    default:
      return;
  }
  event.preventDefault();
  event.stopPropagation();
}
