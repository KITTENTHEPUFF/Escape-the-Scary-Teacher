(() => {
  const gameRoot = document.getElementById('game');
  let activeInput = 'keyboard';
  const playerTwoButton = document.querySelector('[data-player-count="2"]');
  const playerTwoInfo = playerTwoButton?.querySelector('small');
  const playerTwoOriginalLabel = playerTwoInfo?.textContent || '';
  window.__twoPlayerInputBlocked = () => activeInput === 'gamepad';
  function syncTwoPlayerOption() {
    if (!playerTwoButton) return;
    const blocked = window.__twoPlayerInputBlocked();
    playerTwoButton.disabled = blocked;
    playerTwoButton.title = blocked ? '2-player mode requires a PC keyboard.' : '';
    if (playerTwoInfo) playerTwoInfo.textContent = blocked ? 'Keyboard only · not supported on controller' : playerTwoOriginalLabel;
    if (blocked && typeof setupPlayerCount !== 'undefined' && setupPlayerCount === 2 &&
        typeof running !== 'undefined' && !running &&
        !document.getElementById('gameSetup').classList.contains('hidden')) {
      setupPlayerCount = 1;
      if (typeof showGameSetupStep === 'function') showGameSetupStep('players');
    }
  }
  window.__syncTwoPlayerOption = syncTwoPlayerOption;
  function setInput(type) {
    if (activeInput === type) return;
    activeInput = type;
    gameRoot.dataset.activeInput = type;
    if (type !== 'gamepad') releaseGamepadInputs();
    syncTwoPlayerOption();
  }
  gameRoot.dataset.activeInput = activeInput;
  window.addEventListener('keydown', e => {
    if (e.isTrusted && !e.repeat) setInput('keyboard');
  }, true);
  document.addEventListener('pointerdown', e => {
    if (e.isTrusted) setInput('keyboard');
  }, true);
  /*
   * Browser-compatible controller support.
   * Safari exposes Gamepad / GamepadButtonList as array-like objects on some
   * versions, so never call .find() or .some() on the native lists directly.
   * Gameplay writes the SAME input state that the keyboard / touch code reads.
   */
  const gamepadHeld={left:false,right:false,jump:false,fire:false};
  let padControlsActive=false;
  let previousPadActions=new Set();
  let navigationRepeatAt=0;
  let navigationDirection='';
  let detectedPadId='';
  let lastPadError='';
  let eventPad=null;
  let preferredPadIndex=null;
  let pendingPadBind=null;
  let mappingCaptureWaitForRelease=false;
  let previousPhysicalButtons=new Set();
  let chestPadSelection=0;
  let chestPadWasOpen=false;
  // Dedicated controller focus for the Weapon Testing Lab side panel.
  // Normal left-stick gameplay remains unchanged until the player intentionally
  // presses the mapped Pause (+) button to enter the panel.
  let labPadFocus=false;
  let labPadIndex=0;
  let labPadDirection='';
  let labPadNextRepeat=0;
  const labButtonIds=['weaponLabChangeWeapon','weaponLabSpawn','weaponLabDummy','weaponLabClear'];
  const labButtons=()=>labButtonIds.map(id=>document.getElementById(id)).filter(b=>b&&!b.disabled);
  function clearLabFocus(){
    labPadFocus=false;labPadDirection='';labPadNextRepeat=0;
    labButtons().forEach(b=>b.classList.remove('keyboard-menu-selected'));
  }
  function markLabFocus(){
    const options=labButtons();if(!options.length){clearLabFocus();return;}
    labPadIndex=Math.max(0,Math.min(labPadIndex,options.length-1));
    options.forEach((b,i)=>b.classList.toggle('keyboard-menu-selected',labPadFocus&&i===labPadIndex));
  }
  // Explain the shortcut right inside the panel; no mouse is required.
  const labHint=document.createElement('div');
  labHint.id='labControllerHint';
  labHint.textContent='CONTROLLER: + toggle panel • ↑/↓ choose • A select • + return to play';
  labHint.style.cssText='display:none;color:#8ef0cb;font:11px/1.5 monospace;text-align:center;padding:8px 5px;';
  document.getElementById('weaponLabControls')?.appendChild(labHint);
  const labHintStyle=document.createElement('style');
  labHintStyle.textContent='body.weaponLabMode #labControllerHint{display:block!important}';
  document.head.appendChild(labHintStyle);

  const padMappingsKey='teacherGameControllerMappingsV2';
  let padMappings={};
  try { const saved=JSON.parse(localStorage.getItem(padMappingsKey)||'{}');
    if(saved && typeof saved==='object' && !Array.isArray(saved))padMappings=saved;
  } catch(_) {}
  const currentPadMapping = p => (padMappings[String(p.id||'default')] || {});
  const storePadMapping = (p,key,value) => {
    const id=String(p.id||'default');
    padMappings[id]={...currentPadMapping(p),[key]:value};
    try{localStorage.setItem(padMappingsKey,JSON.stringify(padMappings));}catch(_){}
    updateBindingLabels(p);
  };
  const controllerPanel=document.getElementById('controllerTestPanel');
  const controllerConnectionText=document.getElementById('controllerConnectionText');
  const controllerRawInput=document.getElementById('controllerRawInput');
  const controllerBindStatus=document.getElementById('controllerBindStatus');
  const controllerOpen=document.getElementById('controllerTestOpen');
  const controllerClose=document.getElementById('controllerClose');
  const controllerCancelMapping=document.getElementById('controllerCancelMapping');
  const settingsControllerMapping=document.getElementById('settingsControllerMapping');
  const bindingLabels={confirm:'SELECT',jump:'JUMP',fire:'SHOOT',reload:'RELOAD',dash:'DASH',pause:'PAUSE',back:'BACK',left:'D-PAD LEFT',right:'D-PAD RIGHT',up:'D-PAD UP',down:'D-PAD DOWN',axisX:'LEFT STICK HORIZONTAL'};
  // Nintendo Switch Pro Controller: physical A is commonly Gamepad button 1
  // and physical B is button 0 on macOS/Safari (opposite Xbox labels).
  const defaultPadButtons={confirm:1,jump:1,fire:7,reload:5,dash:4,pause:9,back:0,left:14,right:15,up:12,down:13};
  function isNintendoPad(p){return /nintendo|switch|pro controller|057e/i.test(String(p?.id||''));}
  function buttonFor(p,name){
    const saved=currentPadMapping(p);
    if(Number.isInteger(saved[name]))return saved[name];
    // Retain the original mapping for non-Nintendo controllers.
    if(!isNintendoPad(p) && (name==='confirm'||name==='jump'||name==='back'))
      return name==='back'?1:0;
    return defaultPadButtons[name];
  }
  function physicalButtonName(p,index){
    const nintendo=['B','A','Y','X','L','R','ZL','ZR','−','+','LEFT STICK CLICK','RIGHT STICK CLICK','D-PAD UP','D-PAD DOWN','D-PAD LEFT','D-PAD RIGHT','HOME','CAPTURE'];
    const generic=['A / CROSS','B / CIRCLE','X / SQUARE','Y / TRIANGLE','LB / L1','RB / R1','LT / L2','RT / R2','BACK','START','LEFT STICK CLICK','RIGHT STICK CLICK','D-PAD UP','D-PAD DOWN','D-PAD LEFT','D-PAD RIGHT'];
    return (isNintendoPad(p)?nintendo:generic)[index]||'BUTTON '+index;
  }
  function updateBindingLabels(p){
    const map=p?currentPadMapping(p):{};
    for(const btn of controllerPanel.querySelectorAll('[data-pad-bind]')){
      const action=btn.dataset.padBind;
      const index=action==='axisX'?(Number.isInteger(map.axisX)?map.axisX:0):(p?buttonFor(p,action):defaultPadButtons[action]);
      const detail=action==='axisX'?'AXIS '+index:physicalButtonName(p,index)+' (#'+index+')';
      btn.textContent=bindingLabels[action]+' · '+detail+(map[action]!==undefined?' ✓':'');
      btn.title='Change '+bindingLabels[action]+' (currently '+detail+')';
      btn.setAttribute('aria-label',btn.textContent);
    }
  }
  function setPendingPadBind(action){
    const p=getConnectedGamepad();
    if(!p){controllerBindStatus.textContent='No controller detected. Pair your controller, focus this browser tab, then press a button.';return;}
    pendingPadBind=action;
    controllerCancelMapping.hidden=false;
    // Ignore the A/Select press that opened the mapping action.
    const bs=Array.from(p.buttons||[]);
    previousPhysicalButtons=new Set(bs.flatMap((b,i)=>buttonDown(bs,i)?[i]:[]));
    controllerBindStatus.textContent=action==='axisX'?'MOVE THE LEFT STICK FULLY LEFT to assign its horizontal axis.':'NOW PRESS THE BUTTON for '+bindingLabels[action]+'. This includes A, B, ZR, and R.';
  }
  function clearPendingPadBind(message){
    pendingPadBind=null;
    controllerCancelMapping.hidden=true;
    if(message)controllerBindStatus.textContent=message;
  }
  if(controllerOpen)controllerOpen.addEventListener('click',()=>{
    controllerPanel.classList.remove('hidden');
    clearPendingPadBind('Navigate with the D-pad or stick, press A to select an action, then press the button to assign. B goes back.');
    // Do not carry a held A press from the main menu into the mapping screen.
    const p=getConnectedGamepad();
    if(p && buttonDown(Array.from(p.buttons||[]),buttonFor(p,'confirm')))previousPadActions.add('mappingSelect');
    updateBindingLabels(getConnectedGamepad());
    window.__gameMenuNavigation?.refresh?.();
  });
  if(settingsControllerMapping)settingsControllerMapping.addEventListener('click',()=>controllerOpen?.click());
  if(controllerClose)controllerClose.addEventListener('click',()=>{
    controllerPanel.classList.add('hidden');
    clearPendingPadBind();
    navigationDirection='';
    navigationRepeatAt=0;
    window.__gameMenuNavigation?.refresh?.();
  });
  controllerCancelMapping?.addEventListener('click',()=>clearPendingPadBind('Assignment canceled. Select another action or press B to go back.'));
  controllerPanel.querySelectorAll('[data-pad-bind]').forEach(el=>el.addEventListener('click',()=>setPendingPadBind(el.dataset.padBind)));
  document.getElementById('controllerResetMappings')?.addEventListener('click',()=>{
    const p=getConnectedGamepad();
    if(!p){controllerBindStatus.textContent='No controller detected yet.';return;}
    delete padMappings[String(p.id||'default')];
    try{localStorage.setItem(padMappingsKey,JSON.stringify(padMappings));}catch(_){}
    clearPendingPadBind();
    updateBindingLabels(p);
    controllerBindStatus.textContent='Default mapping restored: Nintendo A selects and jumps, B goes back, ZR shoots, R reloads, L dashes.';
  });
  const gamepadStatus=document.createElement('div');
  gamepadStatus.id='gamepadStatus';
  gamepadStatus.style.cssText='display:block;margin-top:10px;color:#78efb6;font:bold 12px/1.6 monospace;';
  const controlsNote=document.querySelector('#menu .controls');
  if(controlsNote)controlsNote.appendChild(gamepadStatus);
  setPadStatus('press a controller button, or open CONTROLLER TEST');
  function setPadStatus(message){
    if(!controlsNote)return;
    const txt=message?'CONTROLLER: '+message:'';
    if(gamepadStatus.textContent!==txt){gamepadStatus.textContent=txt;gamepadStatus.style.display=txt?'block':'none';}
  }
  function releaseGamepadInputs(){
    if(!padControlsActive) return;
    padControlsActive=false;
    for(const key of ['left','right','jump'])setKey(key,false);
    if(gamepadHeld.fire&&typeof releaseHeatwaveShot==='function')releaseHeatwaveShot();
    if(typeof survivalFireHeld!=='undefined')survivalFireHeld=false;
    for(const key of Object.keys(gamepadHeld))gamepadHeld[key]=false;
  }
  function getConnectedGamepad(){
    const getter=navigator.getGamepads||navigator.webkitGetGamepads;
    if(typeof getter!=='function'){
      lastPadError='This browser does not expose the Gamepad API.';
      return eventPad&&eventPad.connected!==false?eventPad:null;
    }
    try {
      const available=Array.from(getter.call(navigator)||[]).filter(p=>p&&p.connected!==false);
      lastPadError='';
      if(!available.length)return eventPad&&eventPad.connected!==false?eventPad:null;
      // A Mac may have an idle virtual controller at slot 0. Pick the one
      // receiving live input, otherwise remember the last actively used pad.
      const active=available.find(p=>{
        const b=Array.from(p.buttons||[]),a=Array.from(p.axes||[]);
        return b.some(x=>x&&(x.pressed||Number(x.value||0)>.4))||a.some(x=>Math.abs(Number(x)||0)>.42);
      });
      if(active){preferredPadIndex=active.index;return active;}
      return available.find(p=>p.index===preferredPadIndex)||available[0];
    }catch(err){
      lastPadError=(err&&err.name==='SecurityError')?'Browser permissions blocked Gamepad API. Open your game directly in Safari or Chrome.':String(err);
      return eventPad&&eventPad.connected!==false?eventPad:null;
    }
  }
  function buttonDown(buttons,index){
    const b=buttons[index];
    return !!b&&(b.pressed===true||Number(b.value||0)>.48||b===1);
  }
  function mappedButton(p,buttons,name,extras=[]){
    const map=currentPadMapping(p);
    if(Number.isInteger(map[name]))return buttonDown(buttons,map[name]);
    return [buttonFor(p,name),...extras].some(i=>buttonDown(buttons,i));
  }
  function syntheticEscape(){
    window.dispatchEvent(new KeyboardEvent('keydown',{
      code:'Escape',key:'Escape',bubbles:true,cancelable:true
    }));
  }
  function handleGamepadBack(){
    if(typeof running!=='undefined'&&running){
      // Let the existing Escape listener close pause settings or the pause menu.
      if(typeof runPaused!=='undefined'&&runPaused)syntheticEscape();
      else if(typeof openRunPause==='function')openRunPause();
    }else syntheticEscape(); // Close the main menu's topmost popup.
  }
  function navigateController(direction,now){
    if(!direction){navigationDirection='';navigationRepeatAt=0;return;}
    if(direction!==navigationDirection||now>=navigationRepeatAt){
      // Bypass KeyboardEvent synthesis: call the existing universal menu API.
      window.__gameMenuNavigation?.navigateSpatial?.(direction);
      const newlyPressed=direction!==navigationDirection;
      navigationDirection=direction;
      navigationRepeatAt=now+(newlyPressed?330:175);
    }
  }
  function updateGamepadGameplay(actions){
    const left=actions.has('left');
    const right=actions.has('right');
    const jump=actions.has('jump');
    const fire=actions.has('fire');
    padControlsActive=true;
    setKey('left',left);
    setKey('right',right);
    setKey('jump',jump);
    if(typeof survivalFireHeld!=='undefined'){
      if(gamepadHeld.fire&&!fire&&typeof releaseHeatwaveShot==='function')releaseHeatwaveShot();
      survivalFireHeld=fire;
    }
    if(fire&&!gamepadHeld.fire && typeof fireSurvivalBlaster==='function')fireSurvivalBlaster();
    if(actions.has('reload')&&!previousPadActions.has('reload') && typeof beginSurvivalReload==='function')beginSurvivalReload();
    if(actions.has('dash')&&!previousPadActions.has('dash') && typeof dashRequested!=='undefined')dashRequested=true;
    gamepadHeld.left=left;
    gamepadHeld.right=right;
    gamepadHeld.jump=jump;
    gamepadHeld.fire=fire;
  }
  window.addEventListener('gamepadconnected',e=>{
    eventPad=e.gamepad||null;
    preferredPadIndex=eventPad?.index ?? preferredPadIndex;
    const pad=getConnectedGamepad();
    if(pad){setPadStatus('connected · controller detected');updateBindingLabels(pad);}
  });
  window.addEventListener('gamepaddisconnected',e=>{
    if(eventPad?.index===e.gamepad?.index)eventPad=null;
    if(preferredPadIndex===e.gamepad?.index)preferredPadIndex=null;
    releaseGamepadInputs();
    previousPadActions.clear();
    navigationDirection='';
    detectedPadId='';
    if(activeInput==='gamepad')setInput('keyboard');
    setPadStatus('disconnected · reconnect controller');
  });
  function gamepadFrame(now){
    const p=getConnectedGamepad();
    if(!p){
      if(detectedPadId){detectedPadId='';setPadStatus('not detected · open CONTROLLER TEST');}
      if(activeInput==='gamepad')setInput('keyboard');
      releaseGamepadInputs();
      previousPadActions.clear();
      previousPhysicalButtons.clear();
      navigationDirection='';
      if(controllerPanel && !controllerPanel.classList.contains('hidden')){
        const msg=lastPadError||'No gamepad exposed to this webpage. Click once inside this browser tab, then press a controller button. On Mac, use Safari or Chrome and check that the controller is connected in macOS Bluetooth settings.';
        if(controllerConnectionText.textContent!==msg)controllerConnectionText.textContent=msg;
        if(controllerRawInput.textContent!=='No controller input available.')controllerRawInput.textContent='No controller input available.';
      }
      return;
    }
    if(controllerPanel && !controllerPanel.classList.contains('hidden')){
      const state='CONNECTED: '+String(p.id||'Controller')+' · slot '+p.index;
      if(controllerConnectionText.textContent!==state)controllerConnectionText.textContent=state;
    }
    if(detectedPadId!==String(p.id||'controller')){
      detectedPadId=String(p.id||'controller');
      setPadStatus('connected · D-pad / stick to move · A / Cross to select');
    }
    const buttons=Array.from(p.buttons||[]);
    const axes=Array.from(p.axes||[]);
    const mapping=currentPadMapping(p);
    const axisIndex=Number.isInteger(mapping.axisX)?mapping.axisX:0;
    const axisSign=mapping.axisXSign===-1?-1:1;
    const x=Number(axes[axisIndex]||0)*axisSign;
    const y=Number(axes[Number.isInteger(mapping.axisY)?mapping.axisY:1]||0);
    const left=x<-.30||mappedButton(p,buttons,'left');
    const right=x>.30||mappedButton(p,buttons,'right');
    const up=y<-.33||mappedButton(p,buttons,'up');
    const down=y>.33||mappedButton(p,buttons,'down');
    const confirm=mappedButton(p,buttons,'confirm');
    const jump=mappedButton(p,buttons,'jump');
    const back=mappedButton(p,buttons,'back');
    // Nintendo Pro Controller standard Gamepad mapping: ZR=7, R=5, L=4.
    // Avoid fallback face buttons, which otherwise fire or reload unexpectedly.
    const fire=mappedButton(p,buttons,'fire');
    const reload=mappedButton(p,buttons,'reload');
    const dash=mappedButton(p,buttons,'dash');
    const start=mappedButton(p,buttons,'pause');
    const hasActivity=left||right||up||down||buttons.some(b=>b&&
      (b.pressed===true||Number(b.value||0)>.48))||axes.some(v=>Math.abs(Number(v)||0)>.42);
    const downNow=new Set(buttons.flatMap((b,i)=>buttonDown(buttons,i)?[i]:[]));
    const newlyDown=[...downNow].filter(i=>!previousPhysicalButtons.has(i));
    previousPhysicalButtons=downNow;
    const actions=new Set();
    if(left)actions.add('left');
    if(right)actions.add('right');
    if(up)actions.add('up');
    if(down)actions.add('down');
    if(confirm)actions.add('confirm');
    if(back)actions.add('back');
    if(fire)actions.add('fire');
    if(reload)actions.add('reload');
    if(dash)actions.add('dash');
    if(start)actions.add('start');
    let capturedThisFrame=false;
    if(controllerPanel && !controllerPanel.classList.contains('hidden')){
      const pressed=[...downNow].join(', ') || 'none';
      const ax=axes.map((v,i)=>i+':'+Number(v||0).toFixed(2)).join(' · ');
      const raw='Device: '+String(p.id||'Controller')+'\nMapping: '+String(p.mapping||'non-standard')+
        '\nButtons pressed: '+pressed+'\nAxes: '+(ax||'none');
      if(controllerRawInput.textContent!==raw)controllerRawInput.textContent=raw;
      if(pendingPadBind){
        if(pendingPadBind==='axisX'){
          const hit=axes.findIndex(v=>Math.abs(Number(v)||0)>.58);
          if(hit!==-1){
            storePadMapping(p,'axisX',hit);
            storePadMapping(p,'axisXSign',Number(axes[hit])>0?-1:1);
            clearPendingPadBind('Left stick horizontal axis saved (#'+hit+').');
            capturedThisFrame=true;
            mappingCaptureWaitForRelease=true;
          }
        }else if(newlyDown.length){
          storePadMapping(p,pendingPadBind,newlyDown[0]);
          const action=pendingPadBind;
          clearPendingPadBind(bindingLabels[action]+' mapped to '+physicalButtonName(p,newlyDown[0])+' (#'+newlyDown[0]+'). Saved automatically.');
          capturedThisFrame=true;
          mappingCaptureWaitForRelease=true;
        }
      }
    }
    if(hasActivity && activeInput!=='gamepad')setInput('gamepad');
    if(activeInput!=='gamepad' && !pendingPadBind)return;
    if(controllerPanel && !controllerPanel.classList.contains('hidden')){
      // Button mapping is itself fully controller-navigable. The normal game
      // receives no movement, fire, or menu input while this overlay is open.
      releaseGamepadInputs();
      if(pendingPadBind || capturedThisFrame || mappingCaptureWaitForRelease){
        navigationDirection='';
        navigationRepeatAt=0;
        // A newly assigned A/B/Start must not immediately activate a menu
        // or exit the mapping screen while the same button remains held.
        if(mappingCaptureWaitForRelease && !downNow.size && axes.every(v=>Math.abs(Number(v)||0)<.25))
          mappingCaptureWaitForRelease=false;
        previousPadActions=new Set(actions);
        return;
      }
      const dir=up?'up':down?'down':left?'left':right?'right':'';
      navigateController(dir,now);
      // Use the currently mapped confirm button, but always accept physical
      // Nintendo A as a recovery key inside the mapping screen.
      const selectMapping=confirm || (isNintendoPad(p)&&buttonDown(buttons,1));
      const previouslySelecting=previousPadActions.has('mappingSelect') || previousPadActions.has('confirm');
      if(selectMapping&&!previouslySelecting)window.__gameMenuNavigation?.activate?.();
      if(back&&!previousPadActions.has('back'))controllerClose?.click();
      previousPadActions=new Set(actions);
      if(selectMapping)previousPadActions.add('mappingSelect');
      return;
    }
    if(pendingPadBind){releaseGamepadInputs();return;}

    // Controller usage is deliberately single-player only.
    if(typeof running!=='undefined'&&running&&typeof multiplayerActive==='function'&&multiplayerActive()){
      releaseGamepadInputs();
      previousPadActions.clear();
      return;
    }
    const pauseOpen=typeof runPaused!=='undefined'&&runPaused;
    const choosingWeapon=typeof pendingWeaponChestChoice!=='undefined'&&!!pendingWeaponChestChoice;
    const tutorialOpen=typeof tutorial!=='undefined'&&!!tutorial.active;
    const settingsOpen=!!document.querySelector('#settingsPanel.show');
    // Only visible overlays should block gameplay. The previous broad
    // '.screen:not(.hidden)' selector included unrelated UI screens and could
    // silently classify a live run as menu navigation forever.
    const blocksGameplay = el => {
      if (!el || el.classList.contains('hidden')) return false;
      const style=getComputedStyle(el);
      return style.display!=='none' && style.visibility!=='hidden' &&
        el.getClientRects().length>0;
    };
    const blockingOverlays = [
      'menu','gameSetup','gameOver','controllerTestPanel',
      'runPauseMenu','expPanel','settingsPanel','shopPanel','questPanel',
      'bestScoresPanel','playerStatsPanel'
    ];
    const modalOpen=blockingOverlays.some(id=>blocksGameplay(document.getElementById(id)));
    const gameplay=typeof running!=='undefined'&&running&&
      !pauseOpen&&!choosingWeapon&&!tutorialOpen&&!settingsOpen&&!modalOpen;

    // The weapon-chest modal sits outside the usual menu screen hierarchy.
    // Give it dedicated, reliable controller focus instead of relying on the
    // generic menu's overlay sorting or mouse hover state.
    if(choosingWeapon){
      releaseGamepadInputs();
      const choice=document.getElementById('weaponChestChoice');
      const take=document.getElementById('weaponChestTake');
      const keep=document.getElementById('weaponChestKeep');
      const revealing=!!pendingWeaponChestChoice?.revealing;
      const awaiting=!!pendingWeaponChestChoice?.awaitingContinue;
      if(!chestPadWasOpen){chestPadSelection=0;chestPadWasOpen=true;navigationDirection='';navigationRepeatAt=0;}
      // A reveal cannot be dismissed by holding A through the animation.
      if(awaiting){
        if(confirm&&!previousPadActions.has('confirm')&&typeof continueWeaponChestReveal==='function')continueWeaponChestReveal();
      }else if(!revealing&&choice?.style.display!=='none'){
        if(left||up){if(navigationDirection!=='chest-left'){chestPadSelection=0;navigationDirection='chest-left';}}
        else if(right||down){if(navigationDirection!=='chest-right'){chestPadSelection=1;navigationDirection='chest-right';}}
        else navigationDirection='';
        [take,keep].forEach((el,i)=>{if(!el)return;el.classList.toggle('keyboard-menu-selected',i===chestPadSelection);});
        if(confirm&&!previousPadActions.has('confirm')){
          (chestPadSelection===0?take:keep)?.click();
        }
      }
      previousPadActions=actions;
      return;
    }
    if(chestPadWasOpen){
      chestPadWasOpen=false;
      document.getElementById('weaponChestTake')?.classList.remove('keyboard-menu-selected');
      document.getElementById('weaponChestKeep')?.classList.remove('keyboard-menu-selected');
    }
    const inLab=gameplay && typeof expansionMode!=='undefined' && expansionMode==='lab' &&
      !!document.body.classList.contains('weaponLabMode');
    if(!inLab && labPadFocus)clearLabFocus();
    if(inLab){
      // + exclusively toggles the lab side-panel selection mode. Do not use
      // Up/Down to enter it, and do not leave the lab when + is pressed.
      // While unfocused, all normal weapon-testing controls remain active.
      if(start && !previousPadActions.has('start')){
        if(labPadFocus){
          clearLabFocus();
        }else{
          labPadFocus=true;
          labPadIndex=0;
          labPadDirection='';
          labPadNextRepeat=0;
          markLabFocus();
          releaseGamepadInputs();
        }
        previousPadActions=actions;
        return;
      }
      const labDir=up?'up':down?'down':'';
      if(labPadFocus){
        releaseGamepadInputs();
        if(back && !previousPadActions.has('back') || left && !previousPadActions.has('left')){
          clearLabFocus();
        }else{
          if(labDir && (labDir!==labPadDirection || now>=labPadNextRepeat)){
            const len=labButtons().length;
            labPadIndex=Math.max(0,Math.min(len-1,labPadIndex+(labDir==='down'?1:-1)));
            labPadNextRepeat=now+(labDir===labPadDirection?170:330);
            markLabFocus();
          }
          labPadDirection=labDir;
          if(confirm&&!previousPadActions.has('confirm')){
            const target=labButtons()[labPadIndex];
            if(target){target.click();}
            // A weapon chooser is a modal: relinquish panel focus so its
            // newly opened controls are immediately controller navigable.
            clearLabFocus();
          }
        }
        previousPadActions=actions;
        return;
      }
    }
    if(gameplay){
      const movement=new Set();
      if(left)movement.add('left');
      if(right)movement.add('right');
      // Only the mapped jump button triggers a jump during gameplay.
      // Stick-up / D-pad-up remains available for menu navigation only.
      if(jump)movement.add('jump');
      if(fire)movement.add('fire');
      if(reload)movement.add('reload');
      if(dash)movement.add('dash');
      updateGamepadGameplay(movement);
    }else{
      releaseGamepadInputs();
      const dir=up?'up':down?'down':left?'left':right?'right':'';
      navigateController(dir,now);
      if(confirm&&!previousPadActions.has('confirm')){
        if(choosingWeapon && pendingWeaponChestChoice?.awaitingContinue){
          if(typeof continueWeaponChestReveal==='function')continueWeaponChestReveal();
        }else window.__gameMenuNavigation?.activate?.();
      }
      if(back&&!previousPadActions.has('back'))handleGamepadBack();
    }
    if(start&&!previousPadActions.has('start')&&!inLab)handleGamepadBack();
    previousPadActions=actions;
  }
  function frame(now){
    try{gamepadFrame(now);}
    catch(error){
      // Keep polling even if a browser returns temporarily malformed gamepad data.
      if(!frame.lastError||now-frame.lastError>4000){console.warn('Controller input:',error);frame.lastError=now;}
    }
    requestAnimationFrame(frame);
  }
  window.__controllerDebug={getPad:getConnectedGamepad,getInput:()=>activeInput,getMapping:p=>p?currentPadMapping(p):null};
  requestAnimationFrame(frame);
})();
