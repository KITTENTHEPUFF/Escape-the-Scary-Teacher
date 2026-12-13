"use strict";
/* ============================================================
   MAIN LOOP
============================================================ */

// A single pending frame is shared by input, startup, and the game loop.
let gameFramePending = false;
function scheduleGameFrame() {
  if (!running || gameFramePending) return;
  gameFramePending = true;
  requestAnimationFrame(time => {
    gameFramePending = false;
    if (running) loop(time);
  });
}
let nextFrozenPaintAt = 0;
function drawFrozenFrame(time) {
  // No simulation occurs behind a pause or modal. Paint at most 15 fps.
  if (!multiplayerActive() || time >= nextFrozenPaintAt) {
    nextFrozenPaintAt = time + 1000/15;
    draw();
  }
}
let nextScoreboardPaintAt = 0;
let gameFrameFaults = 0;
let lastGameFrameFaultAt = 0;
let gameFrameWarning = null;
function loop(time) {
  try {
    runGameFrame(time);
    if (gameFrameFaults && time - lastGameFrameFaultAt > 1500) {
      gameFrameFaults = 0;
      if (gameFrameWarning) gameFrameWarning.hidden = true;
    }
  } catch (error) {
    console.error("Gameplay frame recovered after an error:", error);
    gameFrameFaults++;
    lastGameFrameFaultAt = time;
    // Prevent a single failed simulation step from permanently stopping the
    // requestAnimationFrame chain. Reset the delta before the next frame.
    lastTime = time;
    if (running) {
      scheduleGameFrame();
    }
    if (!gameFrameWarning) {
      gameFrameWarning = document.createElement('div');
      gameFrameWarning.style.cssText =
        'position:absolute;bottom:8px;left:8px;z-index:9999;' +
        'max-width:85%;padding:7px 10px;background:#1b2136;' +
        'color:#fff;border:1px solid #77f1dd;font:12px monospace;' +
        'pointer-events:none;white-space:normal';
      document.body.appendChild(gameFrameWarning);
    }
    // Show the underlying exception, rather than silently freezing.
    gameFrameWarning.textContent = 'Gameplay error (auto-retrying): ' +
      (error && error.message ? error.message : String(error));
    gameFrameWarning.hidden = false;
  }
}

function runGameFrame(time) {
  if (showFPSCounter) {
    if (!fpsWindowStart) fpsWindowStart = time;
    fpsFrameCount++;
    const elapsed = time - fpsWindowStart;
    if (elapsed >= 500) {
      fpsCounterDisplay.textContent = Math.round(fpsFrameCount * 1000 / elapsed) + " FPS";
      fpsFrameCount = 0;
      fpsWindowStart = time;
    }
  }
  if (!running)
    return;

  if (runPaused) {
    lastTime = time;
    drawFrozenFrame(time);
    scheduleGameFrame();
    return;
  }

  if (pendingWeaponChestChoice || (window.weaponTestPickerOpen && window.weaponTestPickerOpen())) {
    // Keep rendering the frozen world behind the choice UI, but do not advance
    // any teacher AI, projectiles, time-based abilities, timers, or effects.
    lastTime = time;
    drawFrozenFrame(time);
    scheduleGameFrame();
    return;
  }

  let dt =
    (time - lastTime) / 1000;

  lastTime = time;


  dt =
    Math.max(0, Math.min(dt, 0.033));
  if(currentGameMode!=="survival")updateModeRegeneration(dt);

  if (duelActive() && duelBetweenRounds > 0) {
    duelBetweenRounds = Math.max(0, duelBetweenRounds - dt);
    if (duelBetweenRounds === 0) {
      duelRoundNumber++;
      resetGame();
      duelRoundNeedsResolution = false;
      // Keep the match score, but clear all old-round inputs and bullets.
      survivalFireHeld = false;
      p2SurvivalState.survivalFireHeld = false;
      for (const key of Object.keys(mpKeys)) mpKeys[key] = false;
      keys.left = keys.right = keys.jump = false;
      dashRequested = false;
      mpHudLast = '';
      updateMultiplayerHud();
    }
    draw();
    if (running) scheduleGameFrame();
    return;
  }

  if (typeof extrasUpdate === 'function') {
    extrasUpdate(dt);
    if (runExtras.choice) {
      lastTime=time;
      draw();
      scheduleGameFrame();
      return;
    }
  }
  gameTime += dt;
  expansionTick(dt);

  if (expansionMode !== "lab" && !duelActive()) {
  addPlayerStat("totalSurvivalSeconds", dt);

  if (!playerStats.mapSurvivalSeconds ||
      typeof playerStats.mapSurvivalSeconds !== "object") {
    playerStats.mapSurvivalSeconds = {};
  }

  playerStats.mapSurvivalSeconds[currentMapKey] =
    getMapLifetimeSeconds(currentMapKey) + dt;

  }

  const questModeNow = questActiveGameMode();
  if (questModeNow === "classic") addDailyQuestProgress("survive", dt, false);
  else if (questModeNow === "survival") addDailyQuestProgress("survivalTime", dt, false);
  else if (questModeNow === "coopSurvival") addDailyQuestProgress("coopSurvivalTime", dt, false);
  else if (questModeNow === "boss") addDailyQuestProgress("bossTime", dt, false);
  else if (questModeNow === "coopBoss") addDailyQuestProgress("coopBossTime", dt, false);
  else if (questModeNow === "duel" && duelBetweenRounds <= 0 && !duelMatchWinner) addDailyQuestProgress("duelTime", dt, false);

  /*
   * MERCILESS QUEST:
   * This timer advances only while all five teachers are spawned and active.
   */
  if (questModeNow === "classic" && teachers.length >= 5) {
    addDailyQuestProgress("surviveFive", dt, false);
  }

  if (expansionMode !== "lab") {
    questSaveClock += dt;
    if (questSaveClock >= 1) {
      questSaveClock = 0;
      saveDailyQuests();
    }
  }

  if (expansionMode !== "lab") {
    // The timer still uses exact gameTime; only its text repaint is limited.
    // This avoids dozens of synchronous localStorage reads each second.
    if (time >= nextScoreboardPaintAt || time < nextScoreboardPaintAt - 1000) {
      nextScoreboardPaintAt = time + 50;
      const elapsedLabel = formatSurvivalTime(gameTime);
      if (scoreValue.textContent !== elapsedLabel) scoreValue.textContent = elapsedLabel;
      const best = getBestSurvivalTime();
      const bestLabel = formatSurvivalTime(Math.max(best,gameTime));
      if (bestSurvivalValue.textContent !== bestLabel) bestSurvivalValue.textContent = bestLabel;
    }
  }

  if((student.lightningParalysis||0)>0){student.lightningParalysis=Math.max(0,student.lightningParalysis-dt);student.vx=0;student.vy=0;}
  updateStudent(dt);
  updateMultiplayer(dt);
  updateSurvivalArenaGadgets(dt);
  updateSurvivalSupplyCrates(dt);
  updateStarlight(dt);
  updateDashHud();

  updateTeacherSpawnCount();
  if (bossModeActive()) { updateBossFight(dt); updateBossHelperSpawns(dt); }
  balanceCoopTeacherTargets();
  updateSurvivalCombat(dt);
  clearDuelCollisionTargets();
  if (bossModeActive() && bossFightStarted && !teachers.some(t => t.bossType && t.hp > 0)) {
    finishBossFight();
    draw();
    return;
  }
  survivalDamageOwner=1;
  // Resolve after all bullets, beams and explosion hits in this frame.
  resolveDuelRoundAfterCombat();

  if (expansionMode !== "lab") {
    if (teachers.length > playerStats.maxTeachersAtOnce) {
      playerStats.maxTeachersAtOnce = teachers.length;
    }
    playerStatsSaveClock += dt;
    if (playerStatsSaveClock >= 1) {
      playerStatsSaveClock = 0;
      savePlayerStats();
    }
  }

  for (const currentTeacher of teachers) {
    teacher = currentTeacher;
    const target = getCoopTeacherTarget(currentTeacher);
    // The pathfinder uses `student` as its target. Supply the chosen
    // teleport entrance as a temporary navigation pose ONLY if the route
    // beats walking directly to the actual player. Restore the real player
    // before collision checks, damage, or drawing.
    const route = arenaRouteToPlayer(currentTeacher, target, dt);
    const navigationTarget = route ? arenaPortalNavigationPose(route, target) : target;
    const substitutePose = navigationTarget !== student;
    const savedPose = substitutePose ? {
      x:student.x,y:student.y,w:student.w,h:student.h,
      vx:student.vx,vy:student.vy,grounded:student.grounded,
      platform:student.platform,platformLastLanded:student.platformLastLanded
    } : null;
    try {
      currentTeacher._arenaActualChaseTarget = target;
      if (substitutePose) {
        for (const key of Object.keys(savedPose)) student[key] = navigationTarget[key];
      }
      updateTeacher(dt);
    } finally {
      if (savedPose) Object.assign(student, savedPose);
      currentTeacher._arenaActualChaseTarget = null;
    }
    // Teachers use the very same entrance/exit triggers as players.
    updateSurvivalTeacherPortals(currentTeacher, dt);
    updateSurvivalTeacherVoid(currentTeacher, dt);
  }

  checkGameState();
  checkMultiplayerDamage();

  draw();


  if (running) {

    scheduleGameFrame();

  }

}


/* ============================================================
   BUTTONS
============================================================ */

document.getElementById("openQuests").onclick = function() {
  playButtonSound();
  openQuests();
};

document.querySelector(".questClose").onclick = function() {
  playButtonSound();
  closeQuests();
};

document.getElementById("openBestScores").onclick = function() {
  playButtonSound();
  openBestScores();
};

document.querySelector(".bestScoresClose").onclick = function() {
  playButtonSound();
  closeBestScores();
};

document.getElementById("openPlayerStats").onclick = function() {
  playButtonSound();
  openPlayerStats();
};

document.querySelector(".playerStatsClose").onclick = function() {
  playButtonSound();
  closePlayerStats();
};

document.getElementById("openSettings").onclick = function() {
  playButtonSound();
  openSettings();
};

document.getElementById("settingsTutorial").onclick = function() {
  playButtonSound();
  closeSettings();
  showControlsTutorial();
};

document.querySelector(".settingsClose").onclick = function() {
  playButtonSound();
  closeSettings();
};

performanceToggle.onclick = function() {
  playButtonSound();
  setPerformanceMode(!performanceMode);
};

lessIntrusiveAnklebreakToggle.onclick = function() {
  playButtonSound();
  setLessIntrusiveAnklebreakEffects(
    !lessIntrusiveAnklebreakEffects
  );
};

allSoundToggle.onclick = function() {
  const enabling = !allSoundEnabled;
  if (!enabling) playButtonSound();
  setAllSoundEnabled(enabling);
  if (enabling) playButtonSound();
};

updatePerformanceModeUI();
updateLessIntrusiveAnklebreakUI();
updateAllSoundUI();


/* Three-screen game setup. Each game mode uses its own difficulty setting. */

// Isolated playable onboarding. It never changes the real game state or player stats.
const tutorialPanel = document.getElementById('tutorialPanel');
const tutorialArena = document.getElementById('tutorialArena');
const tutorialCtx = tutorialArena.getContext('2d');
const tutorialMissionTitle = document.getElementById('tutorialMissionTitle');
const tutorialMissionHint = document.getElementById('tutorialMissionHint');
const tutorialNext = document.getElementById('tutorialNext');
const tutorialFinish = document.getElementById('tutorialFinish');
const TUTORIAL_SEEN_KEY = 'tuffInteractiveTrainingSeenV1';
// New players must finish every mode's practice missions before onboarding is saved.
const TUTORIAL_ONBOARDING_MODES = ['classic', 'survival', 'boss', 'coop'];
// A first-time player cannot switch to optional/replay mode while training is pending.
function tutorialMustFinishAll() {
  try {
    return localStorage.getItem(TUFF_FIRST_RUN_PENDING_KEY) === '1' &&
      localStorage.getItem(TUTORIAL_SEEN_KEY) !== 'true';
  } catch(e) { return TUFF_IS_NEW_PLAYER; }
}
const tutorialMissions = {
  classic: [
    ['RUN TO THE CHECKPOINT', 'Hold A / D or ← / → and reach the glowing flag.'],
    ['CLIMB TO SAFETY', 'Press W or ↑ to jump onto the raised practice platform.'],
    ['DASH AWAY!', 'Press S or ↓ to dash past the teacher. Dash cooldown: 6 seconds.'],
    ['ESCAPE THE TEACHER', 'Reach the EXIT on the far right to complete Classic training.']
  ],
  survival: [
    ['MOVE INTO POSITION', 'Use A / D or ← / → to reach the glowing checkpoint.'],
    ['JUMP!', 'Press W or ↑ to jump. Space fires; it does not jump.'],
    ['SHOOT THE TARGET', 'Face right and press Space, F, J, S or ↓ to hit the dummy 3 times.'],
    ['RELOAD YOUR WEAPON', 'Press R to refill your practice magazine.'],
    ['DASH TO SAFETY', 'Press either Shift key to dash. Dashing briefly protects you.']
  ],
  boss: [
    ['DODGE A GROUND SLAM', 'Jump with W or ↑ when the red shockwave arrives. Stay in the air to avoid it.'],
    ['WAIT FOR THE SHIELD TO DROP', 'Watch the boss use its attacks. Shots cannot damage an active shield.'],
    ['FIRE DURING VULNERABILITY', 'When the shield drops, shoot the boss! Volt has a 2-second opening; others have 3.'],
    ['DASH TO ESCAPE', 'Press Shift to dash away. Boss Fight dash cooldown: 6 seconds.']
  ],
  coop: [
    ['MOVE PLAYER 1', 'Player 1: use A / D to move. W jumps.'],
    ['MOVE PLAYER 2', 'Player 2: use ← / → to move. ↑ jumps.'],
    ['PLAYER 1 SHOOTS', 'Press S to fire as Player 1. R reloads.'],
    ['PLAYER 2 SHOOTS', 'Press ↓ to fire as Player 2. Enter reloads.'],
    ['PLAYER 1 DASHES', 'Press Left Shift or F to dash as Player 1.'],
    ['PLAYER 2 DASHES', 'Press Right Shift to dash as Player 2.']
  ]
};
const tutorialHeld = new Set();
const tutorial = {
  active:false, onboarding:false, mode:'classic', step:0, done:false, clock:0, last:0,
  p1:null,p2:null,bullets:[],hitCount:0,shieldTime:0,shieldDown:false,
  dashReady:0, p2DashReady:0, pendingDashMission:0, pulseX:720, pulseTriggered:false,
  progressStart:0, nextFrame:0, announce:'', announceUntil:0, completeUnlockAt:0, completedModes:new Set()
};
function tutorialPlayer(x,color) {
  return {x:x,y:271,w:30,h:50,vx:0,vy:0,grounded:true,facing:1,color:color, dashDuration:0,dashFlash:0};
}
function tutorialResetStage() {
  tutorialHeld.clear(); tutorial.done=false; tutorial.clock=0; tutorial.last=0; tutorial.completeUnlockAt=0;
  tutorial.p1=tutorialPlayer(94,'#7deaff');
  tutorial.p2=tutorialPlayer(170,'#ffa7e6');
  tutorial.bullets=[];tutorial.hitCount=0; tutorial.shieldTime=0;
  tutorial.shieldDown=false; tutorial.dashReady=0; tutorial.p2DashReady=0; tutorial.pendingDashMission=0;
  tutorial.pulseX=720;tutorial.pulseTriggered=false;
  tutorial.progressStart=tutorial.p1.x; tutorial.announce='';
  tutorialNext.hidden=true; tutorialFinish.hidden=true;
  tutorialRenderMission();
}
function tutorialRenderMission() {
  const missions=tutorialMissions[tutorial.mode];
  const m=missions[tutorial.step];
  document.getElementById('tutorialStepLabel').textContent='MISSION '+(tutorial.step+1)+' · '+tutorial.mode.toUpperCase();
  document.getElementById('tutorialStepProgress').textContent=(tutorial.step+1)+' / '+missions.length;
  document.getElementById('tutorialProgressFill').style.width=(100*tutorial.step/missions.length)+'%';
  tutorialMissionTitle.textContent=m[0]; tutorialMissionHint.textContent=m[1];
  document.getElementById('tutorialKeyHints').textContent = {
    classic:'A / D or ← / → MOVE · W / ↑ JUMP · S / ↓ DASH',
    survival:'A / D MOVE · W JUMP · SPACE FIRE · R RELOAD · SHIFT DASH',
    boss:'A / D MOVE · W JUMP · SPACE FIRE · SHIFT DASH',
    coop:'P1: A D W S R LEFT SHIFT / F · P2: ← → ↑ ↓ ENTER RIGHT SHIFT'
  }[tutorial.mode];
  document.querySelectorAll('[data-tutorial-mode]').forEach(function(b){b.classList.toggle('selected',b.dataset.tutorialMode===tutorial.mode);});
  tutorialRenderTouchKeys();
}
function tutorialCompleteMission() {
  if(tutorial.done)return;
  tutorial.done=true;
  tutorialHeld.clear();
  tutorial.completeUnlockAt=gameplayNow()+500;
  tutorialMissionTitle.textContent='✓ '+tutorialMissions[tutorial.mode][tutorial.step][0]+' — COMPLETE!';
  tutorialMissionHint.textContent='Nice work! '+(tutorial.step+1===tutorialMissions[tutorial.mode].length ? 'You are ready for the real game.' : 'Continue to your next challenge.');
  document.getElementById('tutorialProgressFill').style.width=(100*(tutorial.step+1)/tutorialMissions[tutorial.mode].length)+'%';
  // Keep the practice scene frozen for half a second before advancing.
  tutorialNext.hidden=true; tutorialFinish.hidden=true;
}
function tutorialStartMode(mode) {
  if(!tutorialMissions[mode])return;
  tutorial.mode=mode;tutorial.step=0;tutorialResetStage();
  tutorialUpdateOnboardingUI();
}
function tutorialUpdateOnboardingUI() {
  const exit=document.getElementById('tutorialClose');
  exit.hidden=tutorial.onboarding;
  document.querySelectorAll('[data-tutorial-mode]').forEach(function(b){
    b.disabled=tutorial.onboarding;
    b.title=tutorial.onboarding?'Complete each training mode in order':'Choose training mode';
  });
  document.getElementById('tutorialTitle').textContent=tutorial.onboarding?'NEW PLAYER TRAINING':'LEARN BY PLAYING';
  tutorialPanel.querySelector('.tutorialLead').textContent=tutorial.onboarding?
    'Complete all four tutorials to begin playing: Classic, Survival, Boss Fight, and 2 Player.':
    'Complete mini-challenges with the real controls. No lives or progress at risk!';
}
function showControlsTutorial(onboarding=false) {
  if(tutorial.active)return;
  tutorial.active=true;
  tutorial.onboarding=Boolean(onboarding || tutorialMustFinishAll());
  tutorial.completedModes.clear();
  tutorialPanel.classList.add('show');tutorialPanel.setAttribute('aria-hidden','false');
  tutorialStartMode('classic');
  tutorialUpdateOnboardingUI();
  (tutorial.onboarding?document.getElementById('tutorialRetry'):document.getElementById('tutorialClose')).focus();
  tutorial.last=gameplayNow();
  tutorial.nextFrame=requestAnimationFrame(tutorialFrame);
}
function hideControlsTutorial(completedAll=false) {
  // Do not mark the tutorials as seen when a new player has not finished them all.
  // Only the final 2-player tutorial may dismiss mandatory new-player training.
  if(tutorial.onboarding && (!completedAll ||
      tutorial.mode !== TUTORIAL_ONBOARDING_MODES[TUTORIAL_ONBOARDING_MODES.length-1] ||
      tutorial.step !== tutorialMissions[tutorial.mode].length-1 ||
      !tutorial.done || gameplayNow()<tutorial.completeUnlockAt ||
      !TUTORIAL_ONBOARDING_MODES.every(mode=>tutorial.completedModes.has(mode)))) return;
  const completedOnboarding=tutorial.onboarding && completedAll;
  tutorial.active=false; tutorial.onboarding=false; tutorialHeld.clear();
  cancelAnimationFrame(tutorial.nextFrame);
  tutorialPanel.classList.remove('show');tutorialPanel.setAttribute('aria-hidden','true');
  tutorialUpdateOnboardingUI();
  if(completedOnboarding){
    try{localStorage.setItem(TUTORIAL_SEEN_KEY,'true');localStorage.removeItem(TUFF_FIRST_RUN_PENDING_KEY);}catch(e){}
    if(typeof window.showControlSchemeChoice==='function') window.showControlSchemeChoice();
  }
}
document.getElementById('tutorialClose').addEventListener('click',function(){hideControlsTutorial(false);});
document.getElementById('tutorialRetry').addEventListener('click',tutorialResetStage);
tutorialNext.addEventListener('click',function(){if(tutorial.done&&gameplayNow()>=tutorial.completeUnlockAt){tutorial.step++;tutorialResetStage();}});
tutorialFinish.addEventListener('click',function(){
  if(!tutorial.done || gameplayNow()<tutorial.completeUnlockAt ||
      tutorial.step!==tutorialMissions[tutorial.mode].length-1)return;
  // Enforce the full sequence, even if a player entered via Settings.
  if(tutorialMustFinishAll() && !tutorial.onboarding){
    tutorial.onboarding=true;
    tutorial.completedModes.clear();
    tutorialStartMode('classic');
    return;
  }
  if(tutorial.onboarding){
    const index=TUTORIAL_ONBOARDING_MODES.indexOf(tutorial.mode);
    if(index<0 || TUTORIAL_ONBOARDING_MODES.slice(0,index).some(m=>!tutorial.completedModes.has(m))){
      tutorial.completedModes.clear();
      tutorialStartMode('classic');
      return;
    }
    tutorial.completedModes.add(tutorial.mode);
    if(index+1<TUTORIAL_ONBOARDING_MODES.length){
      tutorialStartMode(TUTORIAL_ONBOARDING_MODES[index+1]);
      return;
    }
    hideControlsTutorial(true);
  }else hideControlsTutorial(false);
});
document.querySelectorAll('[data-tutorial-mode]').forEach(function(b){b.addEventListener('click',function(){
  if(!tutorial.onboarding)tutorialStartMode(b.dataset.tutorialMode);
});});
// Capture keyboard input before gameplay listeners, so practice cannot trigger cheats or menu actions.
window.addEventListener('keydown',function(e){
  if(!tutorial.active)return;
  if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(!tutorial.onboarding)hideControlsTutorial(false);return;}
  if(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Enter'].includes(e.code))e.preventDefault();
  e.stopImmediatePropagation();
  if(!e.repeat)tutorialPress(e.code);
  tutorialHeld.add(e.code);
},true);
window.addEventListener('keyup',function(e){
  if(!tutorial.active)return;
  e.stopImmediatePropagation();tutorialHeld.delete(e.code);
},true);
window.addEventListener('blur',function(){tutorialHeld.clear();});
function tutorialFire(p,owner){
  if(tutorial.done)return;
  tutorial.bullets.push({x:p.x+p.w/2,y:p.y+15,vx:600*p.facing,owner:owner,life:1.5});
  if(tutorial.mode==='coop'&&((tutorial.step===2&&owner===1)||(tutorial.step===3&&owner===2)))tutorialCompleteMission();
}
function tutorialPress(code) {
  if(tutorial.done)return;
  const p=tutorial.p1, p2=tutorial.p2, mode=tutorial.mode, step=tutorial.step;
  const p1Jump=code==='KeyW'||(mode!=='coop'&&code==='ArrowUp');
  const p2Jump=code==='ArrowUp'&&mode==='coop';
  if(p1Jump&&p.grounded){p.vy=-(mode==='boss'?820:600);p.grounded=false;if(mode==='survival'&&step===1)tutorialCompleteMission();}
  if(p2Jump&&p2.grounded){p2.vy=-600;p2.grounded=false;}
  const soloDash=mode==='classic'?(code==='KeyS'||code==='ArrowDown'):(code==='ShiftLeft'||code==='ShiftRight');
  const coopDash1=mode==='coop'&&(code==='ShiftLeft'||code==='KeyF');
  const coopDash2=mode==='coop'&&code==='ShiftRight';
  if((mode!=='coop'&&soloDash)||coopDash1){
    if(tutorial.clock>=tutorial.dashReady){
      // Real-game dash: a 1050 px/s velocity impulse lasting 0.32 seconds,
      // not an instant teleport. Preserve gravity, facing and wall collision.
      tutorial.dashReady=tutorial.clock+6;
      p.vx=p.facing*1050;p.dashDuration=.32;p.dashFlash=.25;p.grounded=false;
      tutorial.announce='DASH! 6-SECOND COOLDOWN';tutorial.announceUntil=tutorial.clock+1;
      if((mode==='classic'&&step===2)||(mode==='survival'&&step===4)||(mode==='boss'&&step===3)||(mode==='coop'&&step===4))tutorial.pendingDashMission=1;
    }
  }
  if(coopDash2&&tutorial.clock>=tutorial.p2DashReady){
    tutorial.p2DashReady=tutorial.clock+6;
    p2.vx=p2.facing*1050;p2.dashDuration=.32;p2.dashFlash=.25;p2.grounded=false;
    if(step===5)tutorial.pendingDashMission=2;
  }
  if(mode==='survival'||mode==='boss'){
    if(['Space','KeyF','KeyJ','KeyS','ArrowDown'].includes(code))tutorialFire(p,1);
    if(code==='KeyR'&&mode==='survival'&&step===3)tutorialCompleteMission();
  }
  if(mode==='coop'){
    if(code==='KeyS')tutorialFire(p,1);
    if(code==='ArrowDown')tutorialFire(p2,2);
  }
}
function tutorialRenderTouchKeys() {
  const wrap=document.getElementById('tutorialTouchKeys');wrap.textContent='';
  const entries=tutorial.mode==='coop'?
    [['P1 ◀','KeyA'],['P1 ▶','KeyD'],['P1 ↑','KeyW'],['P1 FIRE','KeyS'],['P1 DASH','ShiftLeft'],['P2 ◀','ArrowLeft'],['P2 ▶','ArrowRight'],['P2 ↑','ArrowUp'],['P2 FIRE','ArrowDown'],['P2 DASH','ShiftRight']]:
    [['◀','KeyA'],['▶','KeyD'],['JUMP','KeyW'],['DASH',tutorial.mode==='classic'?'KeyS':'ShiftLeft'],...(tutorial.mode==='classic'?[]:[['FIRE','Space'],['RELOAD','KeyR']])];
  entries.forEach(function(entry){
    const btn=document.createElement('button');btn.type='button';btn.textContent=entry[0];
    const code=entry[1];
    btn.addEventListener('pointerdown',function(e){e.preventDefault();btn.setPointerCapture(e.pointerId);tutorialPress(code);tutorialHeld.add(code);});
    for(const name of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(name,function(){tutorialHeld.delete(code);});
    wrap.appendChild(btn);
  });
}
function tutorialMovePlayer(p,dt,left,right) {
  const direction=Number(tutorialHeld.has(right))-Number(tutorialHeld.has(left));
  // Same acceleration, top speed, friction, gravity, and dash impulse as Tuff.
  // A dash keeps its momentum until its short duration expires.
  if(direction){
    p.facing=direction;
    if(p.dashDuration<=0)p.vx+=direction*1800*dt;
  }else if(p.dashDuration<=0){
    p.vx*=Math.pow(.001,dt);
  }
  if(p.dashDuration>0)p.dashDuration=Math.max(0,p.dashDuration-dt);
  else p.vx=Math.max(-300,Math.min(300,p.vx));
  p.dashFlash=Math.max(0,p.dashFlash-dt);
  const prevBottom=p.y+p.h;
  p.vy+=1450*dt;
  p.x=Math.max(0,Math.min(780-p.w,p.x+p.vx*dt));
  if(p.x===0||p.x===780-p.w)p.vx=0;
  p.y+=p.vy*dt;
  let landed=false;
  if(tutorial.mode==='classic'&&p.vy>=0&&p.x+p.w>285&&p.x<495&&prevBottom<=236&&p.y+p.h>=236){p.y=236-p.h;p.vy=0;landed=true;}
  if(p.y+p.h>=321){p.y=321-p.h;p.vy=0;landed=true;}
  p.grounded=landed;
}
function tutorialFrame(now) {
  if(!tutorial.active)return;
  const dt=Math.min(.04,Math.max(0,(now-tutorial.last)/1000));tutorial.last=now;
  if(!tutorial.done){
    tutorial.clock+=dt;
    const mode=tutorial.mode,step=tutorial.step;
    // Both keyboard layouts use the same acceleration-based movement.
    tutorialMovePlayer(tutorial.p1,dt,
      mode==='coop'?'KeyA':(tutorialHeld.has('KeyA')?'KeyA':'ArrowLeft'),
      mode==='coop'?'KeyD':(tutorialHeld.has('KeyD')?'KeyD':'ArrowRight'));
    if(mode==='coop')tutorialMovePlayer(tutorial.p2,dt,'ArrowLeft','ArrowRight');
    if(tutorial.pendingDashMission===1&&tutorial.p1.dashDuration===0){tutorial.pendingDashMission=0;tutorialCompleteMission();}
    if(tutorial.pendingDashMission===2&&tutorial.p2.dashDuration===0){tutorial.pendingDashMission=0;tutorialCompleteMission();}
    if((mode==='classic'||mode==='survival')&&step===0&&tutorial.p1.x>270)tutorialCompleteMission();
    if(mode==='classic'&&step===1&&tutorial.p1.grounded&&tutorial.p1.y<250)tutorialCompleteMission();
    if(mode==='classic'&&step===3&&tutorial.p1.x>685)tutorialCompleteMission();
    if(mode==='coop'&&step===0&&Math.abs(tutorial.p1.x-tutorial.progressStart)>110)tutorialCompleteMission();
    if(mode==='coop'&&step===1&&Math.abs(tutorial.p2.x-170)>110)tutorialCompleteMission();
    if(mode==='boss'&&step===0){
      tutorial.pulseX=720-((tutorial.clock*165)%660);
      if(tutorial.pulseX<tutorial.p1.x+20&&tutorial.pulseX>tutorial.p1.x-10&&tutorial.p1.y<260)tutorialCompleteMission();
    }
    if(mode==='boss'&&step>=1&&step<=2){
      tutorial.shieldTime+=dt;
      const wasDown=tutorial.shieldDown;
      // Four demo attacks followed by a short Volt-style opening.
      tutorial.shieldDown=(tutorial.shieldTime%8)>=6;
      if(step===1&&tutorial.shieldDown&&!wasDown)tutorialCompleteMission();
    }
    tutorial.bullets=tutorial.bullets.filter(function(b){
      b.x+=b.vx*dt;b.life-=dt;
      if(b.x>595&&b.x<635&&b.y>160&&b.y<330){
        if(mode==='survival'&&step===2){tutorial.hitCount++;if(tutorial.hitCount>=3)tutorialCompleteMission();}
        if(mode==='boss'&&step===2&&tutorial.shieldDown)tutorialCompleteMission();
        return false;
      }
      return b.life>0&&b.x>-20&&b.x<800;
    });
  }
  if(tutorial.done && gameplayNow()>=tutorial.completeUnlockAt){
    if(tutorial.step+1===tutorialMissions[tutorial.mode].length){
      if(tutorial.onboarding){
        const nextIndex=TUTORIAL_ONBOARDING_MODES.indexOf(tutorial.mode)+1;
        tutorialFinish.textContent=nextIndex<TUTORIAL_ONBOARDING_MODES.length?
          'NEXT TRAINING: '+TUTORIAL_ONBOARDING_MODES[nextIndex].toUpperCase()+' →':
          '✓ FINISH ALL FOUR TUTORIALS';
      }else tutorialFinish.textContent='✓ FINISH TRAINING';
      tutorialFinish.hidden=false;
    }else tutorialNext.hidden=false;
  }
  tutorialDraw();
  tutorial.nextFrame=requestAnimationFrame(tutorialFrame);
}
function tutorialDraw() {
  const c=tutorialCtx,w=780,h=340,mode=tutorial.mode,step=tutorial.step,t=tutorial.clock;
  c.clearRect(0,0,w,h);
  c.save();
  // Reproduce the actual game's themed skies, silhouettes, moon, stars and
  // platform treatment, scaled for the training arena.
  const palette=mode==='boss'?['#070d2b','#152857','#273865']:
    mode==='classic'?['#070a18','#151c36','#28142d']:
    mode==='survival'?['#071a18','#123d31','#1d5134']:
    ['#090018','#23002f','#08000f'];
  const sky=c.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,palette[0]);sky.addColorStop(.55,palette[1]);sky.addColorStop(1,palette[2]);
  c.fillStyle=sky;c.fillRect(0,0,w,h);
  for(let i=0;i<57;i++){
    const sx=(i*131+47)%w,sy=12+(i*71)%230;
    c.globalAlpha=.22+(i%6)*.095;
    c.fillStyle=mode==='boss'?'#ffe9a9':'#b5d4ff';
    c.fillRect(sx,sy,i%8===0?3:2,i%8===0?3:2);
  }
  c.globalAlpha=1;
  if(mode==='classic'||mode==='coop'){
    c.fillStyle=mode==='coop'?'#ff77dd':'#e7f6ff';
    c.beginPath();c.arc(617,64,mode==='coop'?38:33,0,Math.PI*2);c.fill();
    if(mode==='coop'){
      c.fillStyle='#16001f';for(let y=43;y<86;y+=9)c.fillRect(578,y,78,4);
      c.strokeStyle='rgba(255,70,215,.26)';c.lineWidth=1;
      for(let x=-100;x<880;x+=70){c.beginPath();c.moveTo(390,180);c.lineTo(x,340);c.stroke();}
    }
  }
  if(mode==='boss'){
    // Volt's academy backdrop and animated distant lightning.
    c.fillStyle='#0c1534';
    for(let i=0;i<10;i++){
      const x=i*96-25,y=48+(i%3)*15;
      for(let j=0;j<3;j++){c.beginPath();c.ellipse(x+j*25,y+(j%2)*5,38,17,0,0,Math.PI*2);c.fill();}
    }
    c.strokeStyle='rgba(190,226,255,.45)';c.lineWidth=3;
    for(let i=0;i<3;i++){
      const x=125+i*255;c.beginPath();c.moveTo(x,60);c.lineTo(x-15,110);c.lineTo(x+7,102);c.lineTo(x-18,151);c.stroke();
    }
  }
  c.fillStyle=mode==='survival'?'#0b2a24':'#0c1124';
  for(let i=0;i<17;i++){
    const x=i*51,height=47+(i*29)%86;
    c.fillRect(x,318-height,36+(i%3)*7,height);
    if(mode==='boss'){
      c.fillStyle='rgba(255,227,104,.32)';
      for(let wy=326-height;wy<308;wy+=16)for(let j=0;j<2;j++)c.fillRect(x+7+j*15,wy,4,6);
      c.fillStyle='#0c1124';
    }
  }
  // In-game-style floor and platform with bright edges.
  c.fillStyle='#16253c';c.fillRect(0,321,w,19);
  c.fillStyle=mode==='boss'?'#f6c84b':'#6de9e7';c.fillRect(0,318,w,4);
  c.fillStyle='rgba(140,220,255,.11)';for(let x=0;x<w;x+=35)c.fillRect(x,324,22,3);
  if(mode==='classic'){
    c.fillStyle='#192f4e';c.fillRect(285,236,210,13);
    c.fillStyle='#72e4ff';c.fillRect(285,233,210,4);
    c.fillStyle='rgba(89,237,255,.20)';c.fillRect(285,237,210,8);
    const flagX=step===0?275:715;
    c.fillStyle='#ffdf81';c.fillRect(flagX,251,5,67);
    c.beginPath();c.moveTo(flagX+5,252);c.lineTo(flagX+41,263);c.lineTo(flagX+5,275);c.fill();
    // The teacher is drawn with the same 64x62 pixel anatomy as Classic.
    tutorialDrawTeacherSprite(c,552,256,'#49254b');
    c.fillStyle='#ffd4e3';c.font='bold 11px monospace';c.fillText('TEACHER',548,243);
  }
  if(mode==='survival'||mode==='boss'){
    const shield=mode==='boss'&&!tutorial.shieldDown;
    if(mode==='boss')tutorialDrawBossSprite(c,571,166,91,152,shield,t);
    else tutorialDrawTeacherSprite(c,584,256,'#ff9fba');
    c.font='bold 12px monospace';c.fillStyle=shield?'#a9edff':'#ffecab';
    c.fillText(mode==='boss'?(shield?'SHIELDED':'VULNERABLE'):'TARGET',570,152);
    if(mode==='survival'){
      c.fillStyle='#f1dca4';c.fillText('HITS '+tutorial.hitCount+'/3',585,232);
      // Practice gun pickup and glowing supply crate resemble Survival props.
      c.fillStyle='#172b41';c.fillRect(397,287,31,31);
      c.strokeStyle='#82f5e2';c.lineWidth=3;c.strokeRect(397,287,31,31);
      c.fillStyle='#9effd5';c.fillRect(409,293,7,19);c.fillRect(403,299,19,7);
    }
    if(mode==='boss'&&step===0){
      c.strokeStyle='#ff8c8c';c.lineWidth=6;c.shadowColor='#ff3e60';c.shadowBlur=12;
      c.beginPath();c.moveTo(tutorial.pulseX,315);c.lineTo(tutorial.pulseX+17,315);c.stroke();c.shadowBlur=0;
      c.fillStyle='#ffc7b1';c.fillText('JUMP THE WAVE!',280,286);
    }
    if(mode==='boss'&&step>=1&&step<=2){
      const phase=tutorial.shieldTime%8;
      c.fillStyle='#fff';c.font='bold 12px monospace';
      c.fillText(tutorial.shieldDown?'SHOOT NOW!':('ATTACK ROTATION '+Math.min(4,Math.floor(phase/1.5)+1)+'/4'),265,54);
      c.fillStyle='#4e6289';c.fillRect(265,63,236,7);
      c.fillStyle=tutorial.shieldDown?'#9dffca':'#91e5ff';c.fillRect(265,63,236*(phase/8),7);
    }
  }
  if(mode==='coop'){
    c.fillStyle='#b4f6ff';c.font='bold 14px monospace';c.fillText('P1: WASD + LEFT SHIFT',24,45);
    c.fillStyle='#ffc4eb';c.fillText('P2: ARROWS + RIGHT SHIFT',395,45);
  }
  tutorialDrawStudentSprite(c,tutorial.p1,mode==='coop'?'P1':'YOU');
  if(mode==='coop')tutorialDrawStudentSprite(c,tutorial.p2,'P2');
  for(const b of tutorial.bullets){
    c.save();c.shadowColor='#76faff';c.shadowBlur=8;c.fillStyle='#f8ff9c';c.fillRect(b.x,b.y-2,12,4);c.restore();
  }
  // Real cooldown HUD; the dash continues moving across frames before a
  // mission completes, rather than teleporting and immediately freezing.
  const cooldown=Math.max(0,tutorial.dashReady-tutorial.clock);
  const cooldown2=Math.max(0,tutorial.p2DashReady-tutorial.clock);
  c.fillStyle='rgba(6,14,32,.80)';c.fillRect(12,10,180,25);
  c.fillStyle=cooldown>0?'#ffc57a':'#9cffd9';c.font='bold 12px monospace';
  c.fillText(cooldown>0?'DASH  '+formatGameStat(cooldown)+'s':'DASH  READY',21,27);
  if(mode==='coop'){
    c.fillStyle='rgba(6,14,32,.80)';c.fillRect(585,10,180,25);
    c.fillStyle=cooldown2>0?'#ffc57a':'#9cffd9';
    c.fillText(cooldown2>0?'P2 DASH '+formatGameStat(cooldown2)+'s':'P2 DASH READY',592,27);
  }
  if(tutorial.clock<tutorial.announceUntil){
    c.save();c.shadowColor='#45ffe1';c.shadowBlur=10;
    c.fillStyle='#8fffe3';c.font='bold 17px monospace';
    c.textAlign='center';c.fillText(tutorial.announce,390,115);c.restore();
  }
  if(tutorial.done){
    c.fillStyle='rgba(4,15,35,.76)';c.fillRect(0,0,w,h);
    c.textAlign='center';c.fillStyle='#a6ffdf';c.shadowColor='#51ffbf';c.shadowBlur=16;
    c.font='bold 30px monospace';c.fillText('MISSION COMPLETE!',w/2,154);
    c.shadowBlur=0;c.font='bold 14px monospace';
    c.fillText('Press NEXT MISSION to continue',w/2,188);
  }
  c.restore();
}
// These practice sprites use the same pixel geometry and palette as the
// real game, but render into the isolated tutorial canvas without mutating
// the real player, teacher, selected map, or boss fight state.
function tutorialDrawStudentSprite(c,p,label){
  const x=p.x,y=p.y;
  c.save();
  if(p.dashDuration>0||p.dashFlash>0){
    c.globalAlpha=.24;c.fillStyle='#55f7ff';
    for(let i=1;i<=5;i++){
      c.fillRect(x-p.facing*i*13,y+8,p.w,p.h-12);
      c.globalAlpha*=.74;
    }
    c.globalAlpha=1;
  }
  c.fillStyle='rgba(0,0,0,.35)';c.fillRect(x+2,y+p.h+2,p.w-4,5);
  if(p.facing<0){c.translate(x*2+p.w,0);c.scale(-1,1);}
  c.fillStyle='#1a2244';c.fillRect(x+4,y+35,8,13);c.fillRect(x+17,y+35,8,13);
  c.fillStyle='#ffdf64';c.fillRect(x+2,y+45,11,4);c.fillRect(x+17,y+45,11,4);
  c.fillStyle=p.color;c.fillRect(x+3,y+15,23,22);
  c.fillStyle=label==='P2'?'#c64a99':'#ff9d3f';c.fillRect(x,y+18,7,17);
  c.fillStyle='#ffd1b3';c.fillRect(x+6,y,17,17);
  c.fillStyle='#502f2b';c.fillRect(x+5,y,19,6);c.fillRect(x+5,y+5,5,7);
  c.fillStyle='#111';c.fillRect(x+11,y+8,3,3);c.fillRect(x+18,y+8,3,3);
  c.restore();
  c.fillStyle='#f4fcff';c.font='bold 11px monospace';c.fillText(label,x-1,y-9);
}
function tutorialDrawTeacherSprite(c,x,y,coat){
  c.save();
  c.fillStyle='rgba(255,47,102,.12)';c.fillRect(x-15,y-15,94,92);
  c.fillStyle=coat;c.fillRect(x+8,y+28,45,27);
  c.fillStyle='#ffd0b2';c.fillRect(x,y+30,10,23);c.fillRect(x+52,y+30,10,23);
  c.fillStyle='#22203b';c.fillRect(x-2,y+48,11,8);c.fillRect(x+53,y+48,11,8);
  c.fillStyle='#ffd0b2';c.fillRect(x+12,y+4,38,28);
  c.fillStyle='#17121e';c.fillRect(x+7,y,48,13);c.fillRect(x+3,y+8,12,32);c.fillRect(x+47,y+8,12,32);
  c.fillStyle='#fff';c.fillRect(x+17,y+14,8,6);c.fillRect(x+36,y+14,8,6);
  c.fillStyle='#ff174f';c.fillRect(x+19,y+15,4,4);c.fillRect(x+38,y+15,4,4);
  c.fillStyle='#111';c.fillRect(x+15,y+10,12,4);c.fillRect(x+35,y+10,12,4);
  c.fillStyle='#3b1022';c.fillRect(x+24,y+23,16,5);
  c.fillStyle='#ffdf64';c.fillRect(x+58,y+28,6,34);
  c.fillStyle='#7d5720';c.fillRect(x+58,y+29,2,32);
  c.restore();
}
function tutorialDrawBossSprite(c,x,y,w,h,shield,t){
  const coat='#f6c84b',accent='#fff5a2';
  c.save();c.shadowColor=coat;c.shadowBlur=13+4*Math.sin(t*5);
  c.fillStyle='rgba(0,0,0,.33)';c.beginPath();c.ellipse(x+w/2,y+h+3,w*.64,10,0,0,Math.PI*2);c.fill();
  c.fillStyle='#242032';c.fillRect(x+10,y+h-28,24,28);c.fillRect(x+w-34,y+h-28,24,28);
  c.fillStyle=coat;c.fillRect(x+9,y+42,w-18,h-64);
  c.fillStyle='#1d2037';c.fillRect(x+w*.38,y+46,w*.24,h-70);
  c.fillStyle=accent;c.fillRect(x+w*.46,y+50,w*.08,h-75);
  c.fillStyle=coat;c.fillRect(x-8,y+49,19,57);c.fillRect(x+w-11,y+49,19,57);
  c.fillStyle='#f2c3a6';c.fillRect(x+20,y+5,w-40,48);
  c.fillStyle='#22203b';c.fillRect(x+14,y-6,w-28,21);
  c.fillStyle='#fff';c.fillRect(x+28,y+24,12,7);c.fillRect(x+w-40,y+24,12,7);
  c.fillStyle=coat;c.fillRect(x+31,y+25,6,6);c.fillRect(x+w-37,y+25,6,6);
  c.strokeStyle=accent;c.lineWidth=4;c.beginPath();
  c.moveTo(x+w/2,y-11);c.lineTo(x+w/2-12,y-30);c.lineTo(x+w/2+6,y-25);c.lineTo(x+w/2+19,y-43);c.stroke();
  c.shadowBlur=0;
  if(shield){
    c.save();c.fillStyle='rgba(128,220,255,.15)';c.strokeStyle='#82e8ff';c.lineWidth=9;
    c.shadowColor='#62f4ff';c.shadowBlur=18;
    c.beginPath();c.ellipse(x+w/2,y+h/2,w*.67,h*.61,0,0,Math.PI*2);c.fill();c.stroke();
    c.shadowBlur=0;c.strokeStyle='#fff';c.lineWidth=2.5;c.stroke();c.restore();
  }
  c.restore();
}
// Do not launch a blocking tutorial on a timer while the player is browsing
// the main menu. The existing startGame() gate opens onboarding when needed.
// Timed tutorial overlays previously covered every button and intercepted clicks.

const gameSetup = document.getElementById("gameSetup");
const setupSteps = ["players", "mode", "boss", "difficulty", "modifiers", "map"];
let setupStep = "players";
document.querySelectorAll('[data-survival-modifier]').forEach(input=>{
 input.checked=!!survivalModifiers[input.dataset.survivalModifier];
 input.addEventListener('change',()=>{survivalModifiers[input.dataset.survivalModifier]=input.checked;});
});

let setupRandomMap = false;
let setupMode = "classic";
let setupPlayerCount = 1;
function updateDuelAlterSummary() {
  const text = duelPlayerMaxHP.toLocaleString() + ' HP each · Best of ' + duelRoundLimit + ' rounds';
  document.getElementById('duelAlterSummary').textContent = text;
  document.getElementById('duelModeDescription').textContent = text;
}
function duelSetupSummary() {
  return duelPlayerMaxHP.toLocaleString() + ' HP · BEST OF ' + duelRoundLimit;
}
function applyDuelAlterSettings() {
  const hpInput = document.getElementById('duelAlterHP');
  const roundsInput = document.getElementById('duelAlterRounds');
  duelPlayerMaxHP = Math.max(1, Math.min(10000, Math.round(Number(hpInput.value) || 1500)));
  duelRoundLimit = Math.max(1, Math.min(15, Math.round(Number(roundsInput.value) || 3)));
  hpInput.value = duelPlayerMaxHP;
  roundsInput.value = duelRoundLimit;
  updateDuelAlterSummary();
}
function showGameSetupStep(step) {
  setupStep = step;
  if (step === 'players') window.__syncTwoPlayerOption?.();
  gameSetup.classList.remove("hidden");
  menu.classList.add("hidden");
  for (const name of setupSteps) {
    document.getElementById("setup" + name[0].toUpperCase() + name.slice(1) + "Step")
      .classList.toggle("hidden", name !== step);
  }
  document.querySelectorAll("[data-setup-step]").forEach(function(label) {
    label.classList.toggle("active", label.dataset.setupStep === step);
  });
  if (step === "mode") {
    document.getElementById('duelAlterPanel').classList.add('hidden');
    document.getElementById('duelAlterActions').classList.toggle('hidden', setupPlayerCount !== 2);
    updateDuelAlterSummary();
    document.querySelector('[data-setup-mode="classic"]').style.display = setupPlayerCount === 1 ? '' : 'none';
    document.querySelector('[data-setup-mode="duel"]').style.display = setupPlayerCount === 2 ? '' : 'none';
    document.querySelector('[data-setup-mode="boss"]').style.display = '';
    document.querySelector('[data-setup-mode="survival"] strong').lastChild.textContent =
      setupPlayerCount === 2 ? ' 2-PLAYER SURVIVAL' : ' SURVIVAL MODE';
  }
  if (step === "difficulty") {
    const classic = setupMode === "classic";
    const boss = setupMode === "boss";
    document.getElementById("setupDifficultyTitle").textContent =
      (classic ? "CLASSIC" : boss ? "BOSS FIGHT" : "SURVIVAL") + " DIFFICULTY";
    document.getElementById("setupDifficultyHint").textContent = classic
      ? "Difficulty changes how fast teachers chase you."
      : boss ? "Difficulty changes how long boss status effects last. Boss damage and HP stay the same."
      : "Difficulty changes the damage teachers deal to you, not their health.";
    document.getElementById("setupEasyDetail").textContent = classic
      ? "Teachers move at 80% speed." : boss ? "Status effects last 75% as long." : "Teachers deal 60% damage.";
    document.getElementById("setupNormalDetail").textContent = classic
      ? "Teachers move at 100% speed." : boss ? "Status effects last 100% as long." : "Teachers deal 100% damage.";
    document.getElementById("setupHardDetail").textContent = classic
      ? "Teachers move at 125% speed." : boss ? "Status effects last 150% as long." : "Teachers deal 140% damage.";
    document.getElementById("setupBossStart").classList.toggle("hidden", !boss);
    const selected = classic ? difficultyMode : boss ? bossDifficultyMode : survivalDifficultyMode;
    document.querySelectorAll("[data-setup-difficulty]").forEach(function(button) {
      button.classList.toggle("selected", button.dataset.setupDifficulty === selected);
    });
  }
  if(step==='modifiers'){
    const title=document.querySelector('#setupModifiersStep h2');
    if(title)title.textContent=(setupMode==='duel'?'1V1':setupMode.toUpperCase())+' MODIFIERS';
    document.querySelectorAll('[data-survival-modifier]').forEach(input=>{
      const allowed=MODE_MODIFIER_ALLOWED[setupMode]?.includes(input.dataset.survivalModifier);
      input.closest('.modifierChoice').style.display=allowed?'':'none';
      input.checked=allowed&&!!survivalModifiers[input.dataset.survivalModifier];
      if(input.dataset.survivalModifier==='regeneration'){
        input.closest('label').querySelector('small').textContent=setupMode==='duel'?'After 5 seconds without damage, heal 1% of maximum HP per second.': 'After 5 seconds without damage, heal 5 HP per second.';
      }
    });
  }
  if (step === "map") {
    document.querySelectorAll('.survivalExclusiveMap').forEach(button => {
      button.style.display = setupMode === 'survival' ? '' : 'none';
    });
    if (MAPS[currentMapKey]?.survivalOnly && setupMode !== 'survival') loadMap('pyramid');
    // Keep the last selected map; selecting one only previews it until PLAY.
    if (!MAPS[currentMapKey] || currentMapKey === "lab") loadMap("pyramid");
    document.getElementById("setupSummary").textContent =
      (setupMode === "duel" ? "1v1 DUEL" : setupMode === "classic" ? "CLASSIC" : "SURVIVAL") + " · " +
      (setupMode === "duel" ? duelSetupSummary() : (setupMode === "classic" ? difficultyMode : survivalDifficultyMode).toUpperCase()) +
      " · " + (setupRandomMap ? "? RANDOM MAP" : currentMapKey.toUpperCase());
    if (setupRandomMap) showRandomMapSelection();
    document.getElementById("setupPlay").textContent =
      "PLAY " + (setupMode === "boss" ? "BOSS FIGHT" : setupMode === "duel" ? "1v1" : setupMode === "classic" ? "CLASSIC" : setupPlayerCount === 2 ? "CO-OP SURVIVAL" : "SURVIVAL");
  }
}

function closeGameSetup() {
  gameSetup.classList.add("hidden");
  menu.classList.remove("hidden");
  startCalmMenuMusic();
}

document.getElementById("start").onclick = function() {
  playButtonSound();
  showGameSetupStep("players");
};

document.querySelectorAll("[data-player-count]").forEach(function(button) {
  button.onclick = function() {
    playButtonSound();
    if (button.dataset.playerCount === '2' && window.__twoPlayerInputBlocked?.()) {
      window.__syncTwoPlayerOption?.();
      return;
    }
    setupPlayerCount = Number(button.dataset.playerCount);
    showGameSetupStep("mode");
  };
});

document.getElementById('duelAlterButton').onclick = function() {
  playButtonSound();
  const panel = document.getElementById('duelAlterPanel');
  panel.classList.toggle('hidden');
  if (!panel.classList.contains('hidden')) {
    document.getElementById('duelAlterHP').value = duelPlayerMaxHP;
    document.getElementById('duelAlterRounds').value = duelRoundLimit;
    document.getElementById('duelAlterHP').focus();
  }
};
document.getElementById('duelAlterDone').onclick = function() {
  playButtonSound();
  applyDuelAlterSettings();
  document.getElementById('duelAlterPanel').classList.add('hidden');
};
for (const id of ['duelAlterHP', 'duelAlterRounds']) {
  document.getElementById(id).addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('duelAlterDone').click();
    }
  });
}

document.querySelectorAll("[data-setup-mode]").forEach(function(button) {
  button.onclick = function() {
    playButtonSound();
    setupMode = button.dataset.setupMode;
    if (setupMode === 'duel' && !document.getElementById('duelAlterPanel').classList.contains('hidden')) {
      applyDuelAlterSettings();
    }
    showGameSetupStep(setupMode === "boss" ? "boss" : setupMode === "duel" ? "modifiers" : "difficulty");
  };
});

document.querySelectorAll("[data-setup-difficulty]").forEach(function(button) {
  button.onclick = function() {
    playButtonSound();
    const selected = button.dataset.setupDifficulty;
    if (setupMode === "classic") setDifficultyMode(selected);
    else if (setupMode === "boss") setBossDifficultyMode(selected);
    else setSurvivalDifficultyMode(selected);
    showGameSetupStep("modifiers");
  };
});

document.getElementById("setupModifiersContinue").onclick = function(){playButtonSound();showGameSetupStep(setupMode==="boss"?"map":"map");};
document.getElementById("setupBack").onclick = function() {
  playButtonSound();
  if (setupStep === "boss") showGameSetupStep("mode");
  else if (setupStep === "map") showGameSetupStep("modifiers");
  else if (setupStep === "modifiers") showGameSetupStep(setupMode==="duel"?"mode":"difficulty");
  else if (setupStep === "difficulty") showGameSetupStep(setupMode === "boss" ? "boss" : "mode");
  else if (setupStep === "mode") showGameSetupStep("players");
  else closeGameSetup();
};

document.querySelectorAll('[data-boss-pick]').forEach(function(button) {
  button.onclick = function() {
    playButtonSound();
    selectedBossType = button.dataset.bossPick;
    document.querySelectorAll('[data-boss-pick]').forEach(b =>
      b.classList.toggle('selected', b === button));
  };
});
document.getElementById('bossFightPlay').onclick = function() {
  playButtonSound();
  showGameSetupStep('difficulty');
};
document.getElementById('setupBossStart').onclick = function() {
  playButtonSound();showGameSetupStep("modifiers");
};

document.getElementById("setupPlay").onclick = function() {
  if (setupPlayerCount === 2 && window.__twoPlayerInputBlocked?.()) {
    setupPlayerCount = 1;
    showGameSetupStep('players');
    return;
  }
  playButtonSound();
  if (setupRandomMap) {
    const eligible = Array.from(document.querySelectorAll("#setupMapStep .mapButton"))
      .map(button => button.dataset.map)
      .filter(key => MAPS[key] && key !== "lab" && (setupMode === "survival" || !MAPS[key].survivalOnly));
    if (eligible.length) loadMap(eligible[Math.floor(Math.random() * eligible.length)]);
  }
  gameSetup.classList.add("hidden");
  if (setupMode === "boss") {currentGameMode="boss";startGame();}
  else if (setupMode === "duel") {
    currentGameMode = "duel";
    startGame();
  } else if (setupMode === "classic") startClassicGame();
  else startSurvivalGame();
};

window.addEventListener("keydown", function(event) {
  if (event.key !== "Escape" || gameSetup.classList.contains("hidden")) return;
  event.preventDefault();
  document.getElementById("setupBack").click();
});

document.querySelectorAll(".restart").forEach(
  function(button) {

    button.onclick =
      startGame;

  }
);


/* ============================================================
   MAP SELECTOR
============================================================ */

function showRandomMapSelection() {
  document.querySelectorAll(".mapButton").forEach(button => button.classList.toggle("selected", button.dataset.map === "random"));
  document.getElementById("mapDescription").textContent = "Mystery map — revealed when you play.";
}

document.querySelectorAll(".mapButton").forEach(function(button) {
  button.addEventListener("click", function() {
    playButtonSound();
    setupRandomMap = button.dataset.map === "random";
    if (setupRandomMap) showRandomMapSelection();
    else loadMap(button.dataset.map);
    document.getElementById("setupSummary").textContent =
      (setupMode === "duel" ? "1v1 DUEL" : setupMode === "classic" ? "CLASSIC" : "SURVIVAL") + " · " +
      (setupMode === "duel" ? duelSetupSummary() : (setupMode === "classic" ? difficultyMode : survivalDifficultyMode).toUpperCase()) +
      " · " + (setupRandomMap ? "? RANDOM MAP" : currentMapKey.toUpperCase());
  });
});


/* ============================================================
   ANKLE CHESTS + COLLECTION
============================================================ */
function openShop() {
  shopPanel.classList.add("show");
  updateAnkleDisplays();
}

function closeShop() {
  shopPanel.classList.remove("show");
}

document.getElementById("openShop").onclick = function() {
  playButtonSound();
  openShop();
};

document.querySelector(".shopClose").onclick = function() {
  playButtonSound();
  closeShop();
};

document.getElementById("openChest").onclick = function() {
  playButtonSound();
  openAnkleChest();
};
document.querySelectorAll("[data-chest-amount]").forEach(btn => {
  btn.addEventListener("click", function() {
    const input = document.getElementById("chestBatchCount");
    if (input) input.value = btn.dataset.chestAmount;
    playButtonSound();
    updateChestBatchControls();
  });
});
const chestBatchCountInput = document.getElementById("chestBatchCount");
if (chestBatchCountInput) {
  chestBatchCountInput.addEventListener("input", updateChestBatchControls);
  chestBatchCountInput.addEventListener("change", function() {
    chestBatchCountInput.value = selectedChestAmount();
    updateChestBatchControls();
  });
}

document.querySelectorAll("[data-equip-type]").forEach(function(btn) {
  btn.onclick = function() {
    playButtonSound();

    const type = btn.dataset.equipType;
    const item = btn.dataset.equipItem;
    const list = ownedListForType(type);

    if (!list.includes(item))
      return;

    // Starlight is a complete Celestial loadout. While active, its own
    // sound/effect/music package cannot be mixed with other equipment.
    if (
      equippedEffect === "starlight" &&
      type !== "skin" &&
      !(type === "effect" && item === "starlight")
    ) {
      return;
    }

    if (type === "skin") {
      expansionSkin = expansionSkin === item ? "" : item;
      expansionSave();
    } else if (type === "sound") {
      equippedSound = equippedSound === item ? "" : item;
    } else if (type === "effect") {
      const equippingCelestial =
        item === "starlight" && equippedEffect !== "starlight";

      equippedEffect = equippedEffect === item ? "" : item;

      // Celestial is a complete exclusive loadout. When Starlight is
      // equipped, remove anything that was already equipped in the
      // separate sound and music slots so nothing remains mixed with it.
      if (equippingCelestial) {
        equippedSound = "";
        equippedMusic = "";
      }

      if (running) startSelectedMusic();
    } else {
      equippedMusic = equippedMusic === item ? "" : item;
      if (running) startSelectedMusic();
    }

    saveShop();
    updateAnkleDisplays();
  };
});

document.querySelectorAll("button").forEach(function(btn) {
  if (
    btn.id === "start" ||
    btn.id === "setupBack" ||
    btn.id === "setupPlay" ||
    btn.dataset.setupMode ||
    btn.dataset.setupDifficulty ||
    btn.id === "openShop" ||
    btn.id === "openChest" ||
    btn.id === "openSettings" ||
    btn.id === "openQuests" ||
    btn.id === "openBestScores" ||
    btn.id === "openPlayerStats" ||
    btn.id === "performanceToggle" ||
    btn.id === "lessIntrusiveAnklebreakToggle" ||
    btn.id === "allSoundToggle" ||
    btn.classList.contains("questClose") ||
    btn.classList.contains("bestScoresClose") ||
    btn.classList.contains("playerStatsClose") ||
    btn.classList.contains("shopClose") ||
    btn.classList.contains("settingsClose") ||
    btn.dataset.equipType ||
    btn.classList.contains("mapButton")
  ) return;
  btn.addEventListener("click", playButtonSound);
});


