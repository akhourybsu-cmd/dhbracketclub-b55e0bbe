import { useCallback, useLayoutEffect, useRef } from 'react';

// Limit scrolling to the sheet. Scrolling the whole document also moves the
// iOS visual viewport and can cause a loop while the keyboard is animating.
function reveal(node: HTMLDialogElement) {
  const field = document.activeElement;
  const area = node.querySelector<HTMLElement>('.fp-fields');
  if (!area || !(field instanceof HTMLElement) || !area.contains(field) || !field.matches('textarea,input')) return;
  const bounds = area.getBoundingClientRect();
  const box = field.getBoundingClientRect();
  if (box.height > bounds.height - 8 || box.top < bounds.top + 4) area.scrollTop += box.top - bounds.top - 4;
  else if (box.bottom > bounds.bottom - 4) area.scrollTop += box.bottom - bounds.bottom + 4;
}

// Safari can resize the field without scrolling its contents to the caret.
// Measure a wrapped mid-draft line only when restoring focus or resizing.
function revealCaret(input: HTMLTextAreaElement) {
  if (!input.clientHeight || input.scrollHeight <= input.clientHeight) return;
  const pos=input.selectionEnd;
  if (pos===input.value.length || pos===0) {
    input.scrollTop=pos ? input.scrollHeight : 0;
    return;
  }
  const copy=input.cloneNode(false) as HTMLTextAreaElement;
  copy.setAttribute('aria-hidden','true');
  copy.style.cssText='position:absolute;visibility:hidden;pointer-events:none;height:1px;min-height:0;max-height:none;overflow:hidden;';
  copy.style.width=input.offsetWidth+'px';
  copy.value=input.value.slice(0,pos)+'\u200b';
  input.after(copy);
  const bottom=copy.scrollHeight;
  copy.remove();
  const top=bottom-parseFloat(getComputedStyle(input).lineHeight)-20;
  if (top<input.scrollTop) input.scrollTop=top;
  else if (bottom>input.scrollTop+input.clientHeight) input.scrollTop=bottom-input.clientHeight;
}

export function useWritingSheet(body: string, cursor?: number) {
  const ref = useRef<HTMLDialogElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const initialCaret = useRef(cursor);
  const focusEditor = useCallback(() => {
    const input = editor.current;
    if (!input || input.readOnly) return;
    input.focus({preventScroll:true});
    if (ref.current) reveal(ref.current);
  },[]);

  useLayoutEffect(()=>{
    const node=ref.current!;
    node.showModal();
    const input=editor.current;
    if (input?.hasAttribute('data-reply')) {
      focusEditor();
      const start=initialCaret.current ?? input.value.length;
      input.setSelectionRange(start,start);
    }
    let frame=0;
    const viewport=window.visualViewport;
    const fit=()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const obscured=viewport ? window.innerHeight-viewport.height : 0;
        if (!viewport || viewport.scale!==1 || obscured<80) {
          delete node.dataset.keyboard;
        } else {
          node.dataset.keyboard=viewport.height<245?'compact':'true';
          node.style.setProperty('--fp-y',viewport.offsetTop+'px');
          node.style.setProperty('--fp-space',viewport.height+'px');
          node.style.setProperty('--fp-inset',Math.max(0,obscured-viewport.offsetTop)+'px');
        }
        reveal(node);
        if (document.activeElement instanceof HTMLTextAreaElement && node.contains(document.activeElement)) {
          revealCaret(document.activeElement);
        }
      });
    };
    fit();
    viewport?.addEventListener('resize',fit);
    viewport?.addEventListener('scroll',fit);
    node.addEventListener('focusin',fit);
    return ()=>{
      viewport?.removeEventListener('resize',fit);
      viewport?.removeEventListener('scroll',fit);
      node.removeEventListener('focusin',fit);
      cancelAnimationFrame(frame);
      node.close();
    };
  },[focusEditor]);

  useLayoutEffect(()=>{
    const input=editor.current;
    if (!input?.hasAttribute('data-reply')) return;
    // At the line cap let the browser track the caret. Shrinking and expanding
    // an overflowing textarea every keystroke jumps the scroll position on iOS.
    const cap=parseFloat(getComputedStyle(input).maxHeight);
    if (input.scrollHeight<=cap || input.clientHeight<cap-3) {
      input.style.height='auto';
      input.style.height=(input.scrollHeight+2)+'px';
    }
    if (document.activeElement===input && input.selectionEnd===body.length && input.scrollHeight>input.clientHeight) {
      input.scrollTop=input.scrollHeight;
    }
    if (ref.current?.dataset.keyboard) reveal(ref.current);
  },[body]);

  return {ref,editor,focusEditor};
}
