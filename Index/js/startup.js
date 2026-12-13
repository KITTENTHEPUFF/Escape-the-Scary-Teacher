"use strict";
/* ============================================================
   INITIAL DRAW
============================================================ */

draw();


/*
 * SECRET SURVIVAL INVINCIBILITY CODES:
 *   bangbangchickengang
 * Toggles Survival-only invincibility.
 */
function toggleSurvivalInvincibilityCheat() {
  /* The cheat only activates/toggles during an active Survival run. */
  if (!running || !survivalModeActive()) return;

  survivalInvincibleMode = !survivalInvincibleMode;

  if (survivalInvincibleMode) {
    student.health = SURVIVAL_MAX_HEALTH;
    student.damageCooldown = 0;
  }

  updateSurvivalHud();

  let msg =
    document.getElementById("survivalInvincibilityCheatMessage");

  if (!msg) {
    msg = document.createElement("div");
    msg.id = "survivalInvincibilityCheatMessage";
    msg.style.cssText =
      "position:fixed;top:22px;left:50%;transform:translateX(-50%);" +
      "z-index:100006;background:rgba(8,12,22,.96);" +
      "border:1px solid rgba(120,255,220,.75);border-radius:12px;" +
      "padding:12px 20px;color:#78ffdc;font:800 16px system-ui,sans-serif;" +
      "letter-spacing:.6px;box-shadow:0 8px 30px rgba(0,0,0,.48);" +
      "pointer-events:none;opacity:0;transition:opacity .2s";
    document.body.appendChild(msg);
  }

  msg.textContent =
    survivalInvincibleMode
      ? "SURVIVAL INVINCIBILITY: ON"
      : "SURVIVAL INVINCIBILITY: OFF";
  msg.style.opacity = "1";

  setTimeout(function() {
    msg.style.opacity = "0";
  }, 2200);
}

window.addEventListener("keydown", function(event) {
  if (window.gameCheatsUnlocked !== true) return;
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;

  const rawKey = String(event.key || "");
  const key = rawKey.toLowerCase();

  /* Word code: bangbangchickengang */
  if (/^[a-z]$/.test(key)) {
    survivalInvincibilityCheatBuffer += key;

    while (
      survivalInvincibilityCheatBuffer.length > 0 &&
      !survivalInvincibilityCheatCode.startsWith(
        survivalInvincibilityCheatBuffer
      )
    ) {
      survivalInvincibilityCheatBuffer =
        survivalInvincibilityCheatBuffer.slice(1);
    }

    if (
      survivalInvincibilityCheatBuffer ===
      survivalInvincibilityCheatCode
    ) {
      survivalInvincibilityCheatBuffer = "";
      toggleSurvivalInvincibilityCheat();
      return;
    }
  }

});

/* Secret weapon code: ,.,. (comma, period, comma, period).
 * The weapon is absent from all menus and loot until this is entered.
 */
window.addEventListener("keydown", function(event) {
  if (window.gameCheatsUnlocked !== true) return;
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
  const key = String(event.key || "");
  if (key !== "," && key !== ".") {
    secretSpiralBuffer = "";
    return;
  }
  secretSpiralBuffer += key;
  while (secretSpiralBuffer && !secretSpiralCode.startsWith(secretSpiralBuffer)) {
    secretSpiralBuffer = secretSpiralBuffer.slice(1);
  }
  if (secretSpiralBuffer !== secretSpiralCode) return;
  secretSpiralBuffer = "";
  secretSpiralUnlocked = true;
  if (running && survivalModeActive()) {
    // The code also equips the hidden weapon directly during a run or lab.
    survivalBullets.length = 0;
    equipSurvivalWeapon("prism");
    if (expansionMode === "lab") expansionClosePanel();
  }
  // Display the secret only after the cheat is entered.
  let notice = document.getElementById("secretSpiralNotice");
  if (!notice) {
    notice = document.createElement("div");
    notice.id = "secretSpiralNotice";
    notice.style.cssText = "position:fixed;top:18px;left:50%;transform:translateX(-50%);" +
      "z-index:100010;background:rgba(20,10,38,.95);border:1px solid #d58cff;" +
      "border-radius:10px;padding:12px 18px;color:#f0d6ff;font:800 16px system-ui;" +
      "box-shadow:0 5px 25px #0008;pointer-events:none;opacity:0;transition:opacity .2s";
    document.body.appendChild(notice);
  }
  notice.textContent = running && survivalModeActive()
    ? "SECRET WEAPON EQUIPPED: SPIRAL SHOTGUN"
    : "SECRET WEAPON UNLOCKED: SPIRAL SHOTGUN — AVAILABLE IN TRAINING";
  notice.style.opacity = "1";
  if (notice.hideTimer) clearTimeout(notice.hideTimer);
  notice.hideTimer = setTimeout(() => { notice.style.opacity = "0"; }, 2800);
});

// Secret code: type K T P to toggle invincibility.
window.addEventListener("keydown", function(event) {
  if (window.gameCheatsUnlocked !== true) return;
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  const key=String(event.key || "").toLowerCase();
  if (!/^[a-z]$/.test(key)) return;
  ktpCodeBuffer=(ktpCodeBuffer+key).slice(-3);
  if (ktpCodeBuffer==="ktp") {
    ktpInvincibleMode=!ktpInvincibleMode;
    ktpCodeBuffer="";
    if (typeof message!=="undefined" && message) {
      const oldText=message.textContent;
      const notice=ktpInvincibleMode ? "KTP INVINCIBILITY: ON" : "KTP INVINCIBILITY: OFF";
      message.textContent=notice;
      setTimeout(function(){
        if (message && message.textContent===notice) {
          message.textContent=running ? "DODGE THE TEACHER!" : oldText;
        }
      },1400);
    }
  }
});


/* Editable per-mode gameplay key bindings. Stored locally on this browser. */
(function installModeKeybindings() {
  const modes = {
    classic: {label:'Classic Chase', actions:{left:['Move left','KeyA'],right:['Move right','KeyD'],jump:['Jump','KeyW'],dash:['Dash','KeyS']}},
    survival: {label:'Survival', actions:{left:['Move left','KeyA'],right:['Move right','KeyD'],jump:['Jump','KeyW'],fire:['Shoot','KeyS'],reload:['Reload','KeyR'],dash:['Dash','ShiftLeft']}},
    boss: {label:'Boss Fights', actions:{left:['Move left','KeyA'],right:['Move right','KeyD'],jump:['Jump','KeyW'],fire:['Attack','KeyS'],reload:['Reload','KeyR'],dash:['Dash','ShiftLeft']}},
    duel: {label:'1v1 Duel', actions:{left:['P1 left','KeyA'],right:['P1 right','KeyD'],jump:['P1 jump','KeyW'],fire:['P1 shoot','KeyS'],reload:['P1 reload','KeyR'],dash:['P1 dash','ShiftLeft'],p2left:['P2 left','ArrowLeft'],p2right:['P2 right','ArrowRight'],p2jump:['P2 jump','ArrowUp'],p2fire:['P2 shoot','ArrowDown'],p2reload:['P2 reload','Enter'],p2dash:['P2 dash','ShiftRight']}},
    coop: {label:'2-Player Co-op', actions:{left:['P1 left','KeyA'],right:['P1 right','KeyD'],jump:['P1 jump','KeyW'],fire:['P1 shoot','KeyS'],reload:['P1 reload','KeyR'],dash:['P1 dash','ShiftLeft'],p2left:['P2 left','ArrowLeft'],p2right:['P2 right','ArrowRight'],p2jump:['P2 jump','ArrowUp'],p2fire:['P2 shoot','ArrowDown'],p2reload:['P2 reload','Enter'],p2dash:['P2 dash','ShiftRight']}}
  };
  // Arrow keys are the initial single-player defaults; players may choose WASD after tutorial.
  const arrowDefaults={left:'ArrowLeft',right:'ArrowRight',jump:'ArrowUp',dash:'ArrowDown',fire:'ArrowDown',reload:'KeyR'};
  const wasdDefaults={left:'KeyA',right:'KeyD',jump:'KeyW',dash:'KeyS',fire:'KeyS',reload:'KeyR'};
  const singleModes=['classic','survival','boss'];
  let controlScheme='arrows';
  try { controlScheme=localStorage.getItem('teacherGameControlScheme')||'arrows'; }catch(e){}
  if(controlScheme!=='wasd')controlScheme='arrows';
  for(const mode of singleModes) for(const action of Object.keys(modes[mode].actions)) {
    if(arrowDefaults[action])modes[mode].actions[action][1]=(controlScheme==='wasd'?wasdDefaults:arrowDefaults)[action];
  }
  let saved={};
  try { saved=JSON.parse(localStorage.getItem('teacherGameCustomKeybinds')||'{}')||{}; } catch(e) {}
  const bindings={};
  for(const [mode,def] of Object.entries(modes)) {
    bindings[mode]={};
    for(const [action,info] of Object.entries(def.actions)) bindings[mode][action]=(saved[mode]&&saved[mode][action])||info[1];
  }
  // Existing installs keep their saved custom keys; first-time players get arrow defaults.
  // Migrate the previous Classic default (Left Shift) to S; retain user-defined alternatives.
  if(bindings.classic.dash==='ShiftLeft') bindings.classic.dash=modes.classic.actions.dash[1];
  const persist=()=>{try{localStorage.setItem('teacherGameCustomKeybinds',JSON.stringify(bindings));}catch(e){}};
  function applyScheme(scheme){
    controlScheme=scheme;
    const defaults=scheme==='wasd'?wasdDefaults:arrowDefaults;
    for(const mode of singleModes)for(const action of Object.keys(modes[mode].actions)){
      if(!defaults[action])continue;
      modes[mode].actions[action][1]=defaults[action];
      bindings[mode][action]=defaults[action];
    }
    try{localStorage.setItem('teacherGameControlScheme',scheme);}catch(e){}
    persist();render();
  }
  const choice=document.createElement('div');
  choice.id='controlSchemeChoice';
  choice.style.cssText='position:fixed;inset:0;z-index:100100;background:rgba(2,5,16,.96);display:none;align-items:center;justify-content:center;padding:20px;color:white;font-family:Courier New,monospace';
  choice.innerHTML='<div style="width:min(600px,95vw);background:#10172b;border:3px solid #5ef2d6;padding:30px;text-align:center;box-shadow:9px 9px #177d73"><h2 style="color:#5ef2d6">CHOOSE YOUR CONTROLS</h2><p>Arrow keys are the default. Choose your preferred single-player controls after the tutorial.</p><div style="display:grid;gap:14px;margin:22px 0"><button type="button" data-scheme="arrows">ARROW KEYS (DEFAULT)<small style="display:block;margin-top:5px">← → move · ↑ jump · ↓ dash / shoot</small></button><button type="button" data-scheme="wasd">WASD<small style="display:block;margin-top:5px">A D move · W jump · S dash / shoot</small></button></div><p style="font-size:12px;color:#9ca8ce">Use ↑/↓ or W/S to highlight, then Enter or Space to choose. You can change individual keys in Settings.</p></div>';
  document.body.appendChild(choice);
  const schemeButtons=[...choice.querySelectorAll('[data-scheme]')];
  let choiceIndex=0;
  function highlightChoice(){schemeButtons.forEach((b,i)=>{b.style.outline=i===choiceIndex?'4px solid white':'none';b.style.outlineOffset='3px';});}
  window.showControlSchemeChoice=()=>{choiceIndex=0;choice.style.display='flex';highlightChoice();schemeButtons[0].focus();};
  schemeButtons.forEach(b=>b.addEventListener('click',()=>{applyScheme(b.dataset.scheme);choice.style.display='none';}));
  window.addEventListener('keydown',e=>{
    if(choice.style.display==='none')return;
    e.preventDefault();e.stopImmediatePropagation();
    if(['ArrowUp','KeyW','ArrowLeft','KeyA'].includes(e.code))choiceIndex=0;
    else if(['ArrowDown','KeyS','ArrowRight','KeyD'].includes(e.code))choiceIndex=1;
    else if(['Enter','NumpadEnter','Space'].includes(e.code)&&!e.repeat){schemeButtons[choiceIndex].click();return;}
    highlightChoice();schemeButtons[choiceIndex].focus();
  },true);

  const keyName=code=>({Space:'Space',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',ShiftLeft:'Left Shift',ShiftRight:'Right Shift',NumpadEnter:'Numpad Enter'})[code]||code.replace(/^(Key|Digit)/,'');
  const settings=document.querySelector('#settingsPanel .settingsBox');
  if(!settings)return;
  const row=document.createElement('div'); row.className='performanceRow';
  row.innerHTML='<div class="performanceTitle">CUSTOM KEY BINDS — EACH GAME MODE</div><div class="performanceDetails">Choose a mode, then click a control and press the new key. Controls are saved automatically. Enter or Space activates the selected menu option; S and Down navigate downward.</div><select id="bindModeSelect" aria-label="Choose game mode" style="width:100%;padding:12px;background:#10172b;color:white;border:2px solid #5ef2d6;font:inherit"></select><div id="bindActionList" style="display:grid;gap:8px;margin-top:12px"></div><button id="bindResetMode" type="button" style="width:100%;margin-top:12px">RESET THIS MODE</button>';
  settings.insertBefore(row,settings.querySelector('.settingsClose'));
  const modeSelect=row.querySelector('#bindModeSelect'), actionList=row.querySelector('#bindActionList');
  for(const [id,def] of Object.entries(modes)){const opt=document.createElement('option');opt.value=id;opt.textContent=def.label;modeSelect.appendChild(opt);}
  let listening=null;
  function render(){
    listening=null;actionList.replaceChildren();
    const mode=modeSelect.value;
    for(const [action,info] of Object.entries(modes[mode].actions)){
      const line=document.createElement('div');line.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:10px;color:white;font-size:13px';
      const label=document.createElement('span');label.textContent=info[0];
      const button=document.createElement('button');button.type='button';button.style.cssText='padding:9px 12px;min-width:120px;font-size:12px';button.textContent=keyName(bindings[mode][action]);
      button.addEventListener('click',()=>{listening={mode,action,button};button.textContent='PRESS A KEY…';button.style.background='#fff';});
      line.append(label,button);actionList.append(line);
    }
  }
  modeSelect.addEventListener('change',render);
  row.querySelector('#bindResetMode').addEventListener('click',()=>{const mode=modeSelect.value;for(const [action,info] of Object.entries(modes[mode].actions))bindings[mode][action]=info[1];persist();render();});
  render();
  const generated=new WeakSet();
  function activeMode(){
    if(typeof running==='undefined'||!running)return null;
    if(typeof tutorial!=='undefined'&&tutorial.active)return null;
    if(typeof expansionMode!=='undefined'&&expansionMode==='lab')return 'survival';
    if(typeof multiplayerActive==='function'&&multiplayerActive())return currentGameMode==='duel'?'duel':'coop';
    return modes[currentGameMode]?currentGameMode:null;
  }
  function gameplayBlocked(){
    if(document.querySelector('#settingsPanel.show'))return true;
    if(document.querySelector('#gameSetup:not(.hidden)'))return true;
    return false;
  }
  function intercept(event){
    if(generated.has(event))return;
    if(listening&&event.type==='keydown'){
      event.preventDefault();event.stopImmediatePropagation();
      if(event.repeat)return;
      const {mode,action}=listening;
      if(event.code==='Escape'){render();return;}
      const other=Object.entries(bindings[mode]).find(([name,code])=>name!==action&&code===event.code);
      if(other){listening.button.textContent='KEY IN USE';setTimeout(()=>{if(listening)listening.button.textContent='PRESS A KEY…';},900);return;}
      bindings[mode][action]=event.code;persist();render();return;
    }
    if(listening){event.preventDefault();event.stopImmediatePropagation();return;}
    const mode=activeMode();
    if(!mode||gameplayBlocked()||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||''))return;
    const entries=Object.entries(modes[mode].actions);
    const remap=entries.find(([action,info])=>bindings[mode][action]===event.code&&info[1]!==event.code);
    const isDefaultReassigned=entries.some(([action,info])=>info[1]===event.code&&bindings[mode][action]!==event.code);
    if(!remap&&!isDefaultReassigned)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!remap)return;
    const code=remap[1][1][1];
    const key=code.startsWith('Key')?code.slice(3).toLowerCase():code.startsWith('Digit')?code.slice(5):code==='Space'?' ':code;
    const simulated=new KeyboardEvent(event.type,{code,key,bubbles:true,cancelable:true,repeat:event.repeat,shiftKey:event.shiftKey});
    generated.add(simulated);window.dispatchEvent(simulated);
  }
  window.addEventListener('keydown',intercept,true);
  window.addEventListener('keyup',intercept,true);
})();

/* Universal menu navigation: every visible button, including weapon and skin equips. */
(function installKeyboardMenuNavigation() {
  const css=document.createElement('style');
  css.textContent='.keyboard-menu-selected{outline:4px solid #fff!important;outline-offset:3px!important;box-shadow:0 0 0 2px #111827,0 0 0 6px #ffffff77!important}';
  document.head.appendChild(css);
  const selector='button:not(:disabled),a[href],select:not(:disabled),input:not(:disabled),textarea:not(:disabled),label.modifierChoice,[role="button"],[tabindex]:not([tabindex="-1"])';
  let root=null,selected=null,lastRoot=null;
  function visible(el){if(!el||!el.isConnected)return false;let n=el;while(n&&n.nodeType===1){const st=getComputedStyle(n);if(st.display==='none'||st.visibility==='hidden'||st.opacity==='0'||n.hidden||n.hasAttribute('inert')||n.getAttribute('aria-hidden')==='true')return false;n=n.parentElement;}const r=el.getBoundingClientRect();return r.width>0&&r.height>0;}
  function choices(r){return r?[...r.querySelectorAll(selector)].filter(el=>visible(el)&&!el.disabled):[];}
  function findRoot(){
    // During an active multiplayer round, keyboard input belongs to both
    // players, not to visible HUD/sidebar buttons. Only a genuine paused
    // state or weapon-choice popup may take over menu navigation.
    if (typeof running !== 'undefined' && running &&
        typeof multiplayerActive === 'function' && multiplayerActive() &&
        !(typeof runPaused !== 'undefined' && runPaused) &&
        !(typeof pendingWeaponChestChoice !== 'undefined' && pendingWeaponChestChoice)) {
      return null;
    }
    const containers=[...document.querySelectorAll('.screen,[role="dialog"],[aria-modal="true"],[id$="Panel"],[id$="Overlay"],#gameSetup')].filter(el=>visible(el)&&choices(el).length);
    // Prefer the highest displayed modal; ignore nested children of another candidate at equal z-index.
    const scored=containers.map((el,i)=>{let z=0,n=el;while(n&&n.nodeType===1){const v=getComputedStyle(n).zIndex;if(v!=='auto'&&Number.isFinite(+v))z=Math.max(z,+v);n=n.parentElement;}return {el,z,i};});
    // Explicit sorting avoids selecting a tiny inner card instead of the whole modal.
    scored.sort((a,b)=>b.z-a.z||(a.el.contains(b.el)?-1:b.el.contains(a.el)?1:b.i-a.i));
    if(scored.length&&(scored[0].z>=8||typeof running==='undefined'||!running))return scored[0].el;
    return typeof running!=='undefined'&&running?null:(document.getElementById('game')||document.body);
  }
  function reveal(el){
    if(!el)return;
    for(let n=el.parentElement;n;n=n.parentElement){const st=getComputedStyle(n);if(!/(auto|scroll)/.test(st.overflowY+st.overflowX))continue;
      const e=el.getBoundingClientRect(),r=n.getBoundingClientRect();
      if(n.scrollHeight>n.clientHeight+2){if(e.bottom>r.bottom-12)n.scrollTop+=e.bottom-r.bottom+20;if(e.top<r.top+12)n.scrollTop-=r.top-e.top+20;}
      if(n.scrollWidth>n.clientWidth+2){if(e.right>r.right-12)n.scrollLeft+=e.right-r.right+20;if(e.left<r.left+12)n.scrollLeft-=r.left-e.left+20;}
    }
  }
  function choose(el){if(selected&&selected!==el)selected.classList.remove('keyboard-menu-selected');selected=el;if(!el)return;el.classList.add('keyboard-menu-selected');if(el.matches('label.modifierChoice'))el.tabIndex=0;reveal(el);}
  function move(dir,list){
    if(!list.length)return;
    const i=Math.max(0,list.indexOf(selected));
    // Vertical movement follows DOM order across ALL menu panels, including offscreen
    // equip buttons, chest buttons and settings, so every control is reachable.
    if(dir==='down'||dir==='up'){choose(list[(i+(dir==='down'?1:-1)+list.length)%list.length]);return;}
    const r=selected.getBoundingClientRect(),cx=(r.left+r.right)/2,cy=(r.top+r.bottom)/2;
    const opts=list.filter(e=>e!==selected).map(el=>{const b=el.getBoundingClientRect(),dx=(b.left+b.right)/2-cx,dy=(b.top+b.bottom)/2-cy;return {el,dx,dy};}).filter(v=>dir==='right'?v.dx>4:v.dx< -4).sort((a,b)=>(Math.abs(a.dx)+Math.abs(a.dy)*2)-(Math.abs(b.dx)+Math.abs(b.dy)*2));
    choose(opts.length?opts[0].el:list[(i+(dir==='right'?1:-1)+list.length)%list.length]);
  }
  // Controller directions use visual positions, not DOM order. A menu's
  // source order can differ from the actual on-screen rows and columns.
  function moveSpatial(dir,list){
    if(!list.length || !selected)return;
    const r=selected.getBoundingClientRect();
    const cx=(r.left+r.right)/2,cy=(r.top+r.bottom)/2;
    const candidates=list.filter(el=>el!==selected).map(el=>{
      const b=el.getBoundingClientRect();
      const dx=(b.left+b.right)/2-cx,dy=(b.top+b.bottom)/2-cy;
      const horizontalOverlap=Math.min(r.right,b.right)-Math.max(r.left,b.left);
      return {el,dx,dy,horizontalOverlap};
    }).filter(v=>dir==='up'?v.dy< -6:dir==='down'?v.dy>6:dir==='left'?v.dx< -6:v.dx>6);
    if(!candidates.length)return; // No wraparound to an unrelated option.
    const aligned=candidates.filter(v=>v.horizontalOverlap>0);
    const pool=(dir==='up'||dir==='down')&&aligned.length?aligned:candidates;
    pool.sort((a,b)=>{
      const cost=v=>(dir==='up'||dir==='down')?
        Math.abs(v.dy)+Math.abs(v.dx)*1.6:
        Math.abs(v.dx)+Math.abs(v.dy)*1.6;
      return cost(a)-cost(b);
    });
    choose(pool[0].el);
  }
  function refresh(){const r=findRoot(),list=choices(r);if(!r||!list.length){choose(null);root=null;return [];}if(root!==r||!list.includes(selected)){root=r;choose(list.find(el=>el.matches('button,a[href],[role="button"]'))||list[0]);}return list;}
  function onKey(e){
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    const dir=({ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down'})[e.code];
    const activate=['Enter','NumpadEnter','Space'].includes(e.code),tab=e.code==='Tab';
    if(!dir&&!activate&&!tab)return;
    // Weapon chest is dynamically appended to body, not a .screen or Panel.
    // Handle it explicitly so keyboard-only players can always make a choice.
    if(typeof pendingWeaponChestChoice!=='undefined' && pendingWeaponChestChoice){
      const choice=pendingWeaponChestChoice;
      if(choice.revealing || choice.awaitingContinue)return; // Reveal has its own key handler.
      const modal=document.getElementById('weaponChestChoice');
      if(modal && modal.style.display!=='none'){
        const take=document.getElementById('weaponChestTake');
        const keep=document.getElementById('weaponChestKeep');
        if(!take||!keep)return;
        e.preventDefault();e.stopImmediatePropagation();
        if(root!==modal || (selected!==take && selected!==keep)){
          root=modal;choose(take);
          if(!activate)return;
        }
        if(dir || tab){
          // Either axis switches between the two choices; no mouse required.
          choose(selected===take?keep:take);
        }else if(activate && !e.repeat){selected.click();}
        return;
      }
    }
    const r=findRoot();if(!r)return;
    const list=choices(r);if(!list.length)return;
    const focused=document.activeElement;
    if(focused&&focused.matches('input[type="text"],input[type="number"],textarea,select')&&dir&&focused===selected){
      // First vertical arrow leaves an input and enters regular button navigation.
      // Horizontal arrows still edit text/numeric input values.
      if(dir==='left'||dir==='right')return;
    }
    e.preventDefault();e.stopImmediatePropagation();
    const changed=root!==r||!list.includes(selected);
    if(changed){root=r;choose(list[0]);if(!activate)return;}
    if(dir)moveSpatial(dir,list);
    else if(tab)choose(list[(list.indexOf(selected)+(e.shiftKey?-1:1)+list.length)%list.length]);
    else if(!e.repeat){const target=selected;if(target.matches('select,input[type="text"],input[type="number"],textarea'))target.focus();else target.click();requestAnimationFrame(refresh);}
  }
  window.addEventListener('keydown',onKey,true);
  // Mouse/touch selections also update the highlight, so switching devices is seamless.
  document.addEventListener('pointerdown',e=>{const el=e.target.closest?.(selector);if(el&&visible(el)){const r=findRoot();if(r&&r.contains(el)){root=r;choose(el);}}},false);
  let syncTimer=0;
  function sync(){const r=findRoot();if(r!==lastRoot){lastRoot=r;root=null;refresh();}else if(r&&(!selected||!selected.isConnected||!visible(selected)))refresh();}
  syncTimer=setInterval(sync,250);sync();
  window.__gameMenuNavigation={navigate:dir=>{const list=refresh();if(!list.length)return false;move(dir,list);return true;},navigateSpatial:dir=>{const list=refresh();if(!list.length)return false;moveSpatial(dir,list);return true;},activate:()=>{const list=refresh();if(!list.length)return false;selected.click();return true;},refresh};
})();
