// Pass to locator.evaluate(). A single-letter column can fit a button's
// measured width, so scrollWidth alone misses broken action labels.
export function labelIssues(scope) {
  const issues=[];
  const range=document.createRange();
  const labels='button,summary,h2,.travel-controls strong,.moment-origin,.action-detail';
  for(const el of scope.querySelectorAll(labels)){
    if(el.closest('[hidden],[inert],.sr-feedback,.vd-sr') || !el.getClientRects().length)continue;
    if(el.closest('details:not([open])') && !el.matches('summary'))continue;
    const text=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    for(let node=text.nextNode();node;node=text.nextNode()){
      const parent=node.parentElement;
      if(parent.closest('svg,[hidden],.sr-feedback,.vd-sr') || parent.closest(labels)!==el)continue;
      range.selectNodeContents(node);
      if(range.getClientRects().length<2)continue;
      // A cost should keep its quantity and unit on the same line.
      const words=parent.matches('.fx-price') ? /\d+(?:\.\d+)?\s+[A-Za-z]+/g : /[A-Za-z0-9]+/g;
      for(const word of node.data.matchAll(words)){
        range.setStart(node,word.index);
        range.setEnd(node,word.index+word[0].length);
        const rects=[...range.getClientRects()].filter(r=>r.width>0);
        if(rects.some(r=>Math.abs(r.y-rects[0].y)>1))issues.push('split word '+word[0]+' in '+el.outerHTML.slice(0,90));
      }
    }
    if(el.clientWidth && el.scrollWidth>el.clientWidth+1 && getComputedStyle(el).textOverflow==='ellipsis'){
      issues.push('truncated label '+el.textContent);
    }
  }
  return issues;
}
