
// Escape closes the topmost main-menu popup; never intercept in-game pause.
(() => {
  const visible = el => {
    if (!el || !el.isConnected) return false;
    for (let n=el; n && n.nodeType===1; n=n.parentElement) {
      const st=getComputedStyle(n);
      if (st.display==='none' || st.visibility==='hidden' || n.classList.contains('hidden')) return false;
    }
    return el.getClientRects().length>0;
  };
  window.addEventListener('keydown', e => {
    if (e.code!=='Escape' || e.repeat || e.defaultPrevented) return;
    if (typeof running!=='undefined' && running) return;
    const menu=document.getElementById('menu');
    if (!menu || !visible(menu)) return;
    const panels=[...document.querySelectorAll('[id$="Panel"], [id$="Overlay"], [role="dialog"]')]
      .filter(el=>el!==menu && !menu.contains(el) && visible(el) && el.querySelector('button'))
      .map((el,i)=>{
        let z=0;
        for(let n=el;n&&n.nodeType===1;n=n.parentElement){const v=getComputedStyle(n).zIndex;if(v!=='auto'&&Number.isFinite(+v))z=Math.max(z,+v);}
        return {el,z,i};
      }).sort((a,b)=>b.z-a.z||b.i-a.i);
    if (!panels.length) return;
    const panel=panels[0].el;
    const close=panel.querySelector('button[class*="Close"], button[class*="close"], button[id*="Close"], button[id*="close"], button[data-action="close"]');
    if (!close) return;
    e.preventDefault();e.stopImmediatePropagation();
    close.click();
    requestAnimationFrame(()=>window.__gameMenuNavigation?.refresh?.());
  },true);
})();
