// Survival-only testing picker. Uses the existing equip and pause clocks.
(function(){
 let count=0, tildeCount=0, anglePending=false, panel=null, owner=1;
 function clearInput(){survivalFireHeld=false;p2SurvivalState.survivalFireHeld=false;for(const k of Object.keys(mpKeys))mpKeys[k]=false;keys.left=keys.right=keys.jump=false;dashRequested=false;}
 function close(){if(!panel)return;panel.remove();panel=null;endWeaponChoicePause();clearInput();}
 function open(){
  if(!running||currentGameMode!=='survival'||expansionMode==='lab'||expansionMode==='target'||runPaused||pendingWeaponChestChoice||runExtras.choice)return;
  beginWeaponChoicePause();clearInput();owner=1;
  panel=document.createElement('div');panel.style.cssText='position:fixed;inset:0;z-index:99999;background:#000c;display:flex;align-items:center;justify-content:center';
  const box=document.createElement('div');box.style.cssText='background:#111c36;color:#fff;border:2px solid #71e8db;padding:24px;width:min(560px,85vw);font:16px monospace';panel.append(box);
  const title=document.createElement('h2');title.textContent='TEST: CHOOSE WEAPON';box.append(title);
  const info=document.createElement('p');info.textContent='Arrow keys to select • Enter to equip • Escape to cancel';box.append(info);
  const list=document.createElement('select');list.style.cssText='width:100%;font:inherit;padding:12px;background:#18283b;color:white';list.size=10;
  const entries=Object.entries(SURVIVAL_WEAPONS).filter(([k,w])=>!w.removed&&(!w.secret||secretSpiralUnlocked)).sort((a,b)=>a[1].name.localeCompare(b[1].name));
  for(const [key,w] of entries){const opt=document.createElement('option');opt.value=key;opt.textContent=w.name;list.append(opt);}
  list.value=survivalWeaponKey;if(list.selectedIndex<0)list.selectedIndex=0;box.append(list);
  if(multiplayerActive()){const b=document.createElement('button');b.textContent='Player 1';b.onclick=()=>{owner=owner===1?2:1;b.textContent='Player '+owner;list.value=owner===2?p2SurvivalState.survivalWeaponKey:survivalWeaponKey;};box.append(b);}
  function equip(){if(!list.value)return;if(owner===2)withP2Survival(()=>equipSurvivalWeapon(list.value));else equipSurvivalWeapon(list.value);close();updateSurvivalHud();}
  for(const [label,fn] of [['Equip',equip],['Cancel',close]]){const b=document.createElement('button');b.textContent=label;b.style.cssText='margin:12px 8px 0 0;padding:10px';b.onclick=fn;box.append(b);}
  panel._equip=equip;panel._list=list;document.body.append(panel);list.focus();
 }
 function openEvolution(){
  if(!running||!survivalModeActive()||runPaused||pendingWeaponChestChoice||runExtras.choice)return;
  beginWeaponChoicePause();clearInput();
  panel=document.createElement('div');panel.style.cssText='position:fixed;inset:0;z-index:100020;background:#000c;display:flex;align-items:center;justify-content:center';
  const box=document.createElement('div');box.style.cssText='background:#111c36;color:#fff;border:2px solid #71e8db;padding:24px;width:min(560px,85vw);font:16px monospace';panel.append(box);
  const title=document.createElement('h2');title.textContent='TEST: CHOOSE EVOLUTION';box.append(title);
  const info=document.createElement('p');info.textContent='Arrow keys to select • Enter to apply • Escape to cancel';box.append(info);
  const list=document.createElement('select');list.style.cssText='width:100%;font:inherit;padding:12px;background:#18283b;color:white';list.size=7;
  for(const value of ['0','1','2','3','4','5','auto']){const opt=document.createElement('option');opt.value=value;opt.textContent=value==='auto'?'AUTO — Normal progression':'Stage '+value+(value==='5'?' (MAX)':'');list.append(opt);}
  list.value=String(evolutionTestStage===null?extrasStage(survivalWeaponKey):evolutionTestStage);box.append(list);
  function apply(){evolutionTestStage=list.value==='auto'?null:Number(list.value);close();updateSurvivalHud();extrasDrawUI();}
  for(const [label,fn] of [['Apply',apply],['Cancel',close]]){const b=document.createElement('button');b.textContent=label;b.style.cssText='margin:12px 8px 0 0;padding:10px';b.onclick=fn;box.append(b);}
  panel._equip=apply;panel._list=list;document.body.append(panel);list.focus();
 }
 function openTeacherType(){
  if(!running||!survivalModeActive()||runPaused||pendingWeaponChestChoice||runExtras.choice)return;
  const eligible=t=>t.hp>0&&!t.labDummy&&!t.labDpsDummy&&!t.duelPlayerId&&!t.bossType&&!t.bossHelper;
  const targets=teachers.filter(eligible);
  beginWeaponChoicePause();clearInput();
  panel=document.createElement('div');panel.style.cssText='position:fixed;inset:0;z-index:100020;background:#000c;display:flex;align-items:center;justify-content:center';
  const box=document.createElement('div');box.style.cssText='background:#111c36;color:#fff;border:2px solid #71e8db;padding:24px;width:min(560px,85vw);font:16px monospace';panel.append(box);
  const title=document.createElement('h2');title.textContent='TEST: CHOOSE TEACHER TYPE';box.append(title);
  const info=document.createElement('p');info.textContent=targets.length+' living teachers • Enter to transform • Escape to cancel';box.append(info);
  const list=document.createElement('select');list.style.cssText='width:100%;font:inherit;padding:12px;background:#18283b;color:white';list.size=10;
  for(const role of ['normal',...SURVIVAL_SPECIAL_TEACHER_ROLES,'commander','mini']){const opt=document.createElement('option');opt.value=role;opt.textContent=({protector:'Holodome',phantomTeacher:'Voidghost'})[role]||role[0].toUpperCase()+role.slice(1);list.append(opt);}
  box.append(list);
  function apply(){const role=list.value;if(!role)return;for(const t of targets){if(!teachers.includes(t)||!eligible(t))continue;
    const ratio=Math.max(0,Math.min(1,t.hp/(t.maxHp||t.hp)));
    const bottom=t.y+t.h;
    if(t.splitChild){t.normalSpeed/=1.55;t.w=62;t.h=60;t.y=Math.max(0,bottom-t.h);}
    if(t.commander){t.normalSpeed=240;t.speed=240;t.enragedSpeed=360;}
    t.jump=randomTeacherJumpPower();
    if(role==='commander')configureCommanderTeacher(t);
    else if(role==='mini'){clearTeacherClassTraits(t);t.splitChild=true;t.w=35;t.h=38;t.y=Math.max(0,bottom-t.h);t.maxHp=40;t.normalSpeed*=1.55;t.jump=780;}
    else rollTeacherClassTraits(t,role);
    t.hp=Math.max(1,t.maxHp*ratio);t.decisionTimer=0;t.committedJumpTarget=-1;t.targetFloorSection=-1;
  }close();updateSurvivalHud();}
  for(const [label,fn] of [['Transform',apply],['Cancel',close]]){const b=document.createElement('button');b.textContent=label;b.style.cssText='margin:12px 8px 0 0;padding:10px';b.onclick=fn;box.append(b);}
  panel._equip=apply;panel._list=list;document.body.append(panel);list.focus();
 }
 window.addEventListener('keydown',e=>{
  if(panel){e.stopImmediatePropagation();if(e.key==='Escape'){e.preventDefault();close();}else if(e.key==='Enter'||e.key===' '){e.preventDefault();panel._equip();}else if(['ArrowUp','ArrowDown','w','s','W','S'].includes(e.key)){e.preventDefault();const l=panel._list;l.selectedIndex=Math.max(0,Math.min(l.options.length-1,l.selectedIndex+(['ArrowUp','w','W'].includes(e.key)?-1:1)));l.options[l.selectedIndex].scrollIntoView({block:'nearest'});}return;}
  if(window.gameCheatsUnlocked !== true){count=0;tildeCount=0;anglePending=false;return;}
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='<'){anglePending=running&&survivalModeActive();count=0;tildeCount=0;if(anglePending){e.preventDefault();e.stopImmediatePropagation();}return;}
  if(e.key==='>'&&anglePending){anglePending=false;e.preventDefault();e.stopImmediatePropagation();openTeacherType();return;}
  if(e.key!=='Shift')anglePending=false;
  if(e.key==='~'||(e.code==='Backquote'&&e.shiftKey)){count=0;if(!running||!survivalModeActive()){tildeCount=0;return;}e.preventDefault();e.stopImmediatePropagation();if(++tildeCount===3){tildeCount=0;openEvolution();}return;}
  if(e.key==='Shift')return;tildeCount=0;
  if(e.key!=='|'){count=0;return;}if(!running||currentGameMode!=='survival'){count=0;return;}if(++count===3){count=0;e.preventDefault();e.stopImmediatePropagation();open();}
 },true);
 window.addEventListener('keyup',e=>{if(panel)e.stopImmediatePropagation();},true);
 window.weaponTestPickerOpen=()=>!!panel;
})();
