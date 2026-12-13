"use strict";
/* ============================================================
   LOCAL TWO-PLAYER MODES
   P1: WASD, S shoot, Left Shift/F dash, R reload.
   P2: arrows, Down shoot, Right Shift dash, Enter reload.
============================================================ */
const playerTwo = { x:0,y:0,w:30,h:50,vx:0,vy:0,facing:-1,
  grounded:false,platform:-1,platformLastLanded:0,
  health:100,damageCooldown:0,dashCooldown:0,dashDuration:0,
  respawnTimer:0 };

// P2 co-op runs the ORIGINAL Survival firing, magazine, reload, charge,
// beam and projectile functions with an independent set of weapon variables.
// Bullets stay in the original Survival projectile array, so their collisions,
// piercing, shield interactions and special effects use the exact same engine.
let p2SurvivalState = {
    survivalWeaponKey: 'pulse',
    survivalAmmo: SURVIVAL_WEAPONS.pulse.mag,
    survivalReserveAmmo: Math.max(0, chestAmmoSupply('pulse') - SURVIVAL_WEAPONS.pulse.mag),
    survivalReloadTimer: 0,
    survivalFireHeld: false,
    survivalFireCooldown: 0,
    fanWindupRemaining: 0,
    fanWindupFacing: 1,
    survivalBurstRemaining: 0,
    survivalBurstTimer: 0,
    survivalBurstShotIndex: 0,
    survivalBurstAimX: null,
    survivalBurstAimY: null,
    berserkerShotsInStreak: 0,
    berserkerLastShotAt: -Infinity,
    survivalOverdriveSpreadHeat: 0,
    expansionOverdriveCharge: 0,
    bowChargeStartedAt: -1,
    railgunChargeRemaining: 0,
    railgunPendingFacing: 1,
    survivalShotFacingOverride: 0,
    weaponShotKick: 0,
    weaponMechanicTime: 0,
    weaponMechanicDuration: .2,
    weaponMechanicKey: 'pulse',
    weaponRotaryPhase: 0,
    weaponMuzzleFlash: 0,
    weaponMuzzleFacing: 1,
    weaponMuzzleKey: 'pulse',
    survivalPixelBeamSoundTimer: 0
  };
let survivalP2Context = false;
let survivalDamageOwner = 1;
function resetP2SurvivalState() {
  p2SurvivalState = {
    survivalWeaponKey: 'pulse',
    survivalAmmo: SURVIVAL_WEAPONS.pulse.mag,
    survivalReloadTimer: 0,
    survivalFireHeld: false,
    survivalFireCooldown: 0,
    fanWindupRemaining: 0,
    fanWindupFacing: 1,
    survivalBurstRemaining: 0,
    survivalBurstTimer: 0,
    survivalBurstShotIndex: 0,
    survivalBurstAimX: null,
    survivalBurstAimY: null,
    berserkerShotsInStreak: 0,
    berserkerLastShotAt: -Infinity,
    survivalOverdriveSpreadHeat: 0,
    expansionOverdriveCharge: 0,
    bowChargeStartedAt: -1,
    railgunChargeRemaining: 0,
    railgunPendingFacing: 1,
    survivalShotFacingOverride: 0,
    weaponShotKick: 0,
    weaponMechanicTime: 0,
    weaponMechanicDuration: .2,
    weaponMechanicKey: 'pulse',
    weaponRotaryPhase: 0,
    weaponMuzzleFlash: 0,
    weaponMuzzleFacing: 1,
    weaponMuzzleKey: 'pulse',
    survivalPixelBeamSoundTimer: 0
  };
}
function withP2Survival(action) {
  if (!multiplayerActive() || !running || (coopActive() && playerTwo.respawnTimer>0)) return;
  const savedGlobals={ fanWindupRemaining, fanWindupFacing, survivalWeaponKey, survivalAmmo, survivalReserveAmmo, survivalReloadTimer, survivalFireHeld, survivalFireCooldown, survivalBurstRemaining, survivalBurstTimer, survivalBurstShotIndex, survivalBurstAimX, survivalBurstAimY, berserkerShotsInStreak, berserkerLastShotAt, survivalOverdriveSpreadHeat, expansionOverdriveCharge, bowChargeStartedAt, railgunChargeRemaining, railgunPendingFacing, survivalShotFacingOverride, weaponShotKick, weaponMechanicTime, weaponMechanicDuration, weaponMechanicKey, weaponRotaryPhase, weaponMuzzleFlash, weaponMuzzleFacing, weaponMuzzleKey, survivalPixelBeamSoundTimer };
  const savedStudent={...student};
  p1SnapshotDuringP2=savedStudent;
  survivalP2Context=true;
  survivalDamageOwner=2;
  Object.assign(student,playerTwo);
  try {
    survivalWeaponKey=p2SurvivalState.survivalWeaponKey;
    survivalAmmo=p2SurvivalState.survivalAmmo;
    survivalReserveAmmo=p2SurvivalState.survivalReserveAmmo;
    survivalReloadTimer=p2SurvivalState.survivalReloadTimer;
    survivalFireHeld=p2SurvivalState.survivalFireHeld;
    survivalFireCooldown=p2SurvivalState.survivalFireCooldown;
    fanWindupRemaining=p2SurvivalState.fanWindupRemaining;
    fanWindupFacing=p2SurvivalState.fanWindupFacing;
    survivalBurstRemaining=p2SurvivalState.survivalBurstRemaining;
    survivalBurstTimer=p2SurvivalState.survivalBurstTimer;
    survivalBurstShotIndex=p2SurvivalState.survivalBurstShotIndex;
    survivalBurstAimX=p2SurvivalState.survivalBurstAimX;
    survivalBurstAimY=p2SurvivalState.survivalBurstAimY;
    berserkerShotsInStreak=p2SurvivalState.berserkerShotsInStreak;
    berserkerLastShotAt=p2SurvivalState.berserkerLastShotAt;
    survivalOverdriveSpreadHeat=p2SurvivalState.survivalOverdriveSpreadHeat;
    expansionOverdriveCharge=p2SurvivalState.expansionOverdriveCharge;
    bowChargeStartedAt=p2SurvivalState.bowChargeStartedAt;
    railgunChargeRemaining=p2SurvivalState.railgunChargeRemaining;
    railgunPendingFacing=p2SurvivalState.railgunPendingFacing;
    survivalShotFacingOverride=p2SurvivalState.survivalShotFacingOverride;
    weaponShotKick=p2SurvivalState.weaponShotKick;
    weaponMechanicTime=p2SurvivalState.weaponMechanicTime;
    weaponMechanicDuration=p2SurvivalState.weaponMechanicDuration;
    weaponMechanicKey=p2SurvivalState.weaponMechanicKey;
    weaponRotaryPhase=p2SurvivalState.weaponRotaryPhase;
    weaponMuzzleFlash=p2SurvivalState.weaponMuzzleFlash;
    weaponMuzzleFacing=p2SurvivalState.weaponMuzzleFacing;
    weaponMuzzleKey=p2SurvivalState.weaponMuzzleKey;
    survivalPixelBeamSoundTimer=p2SurvivalState.survivalPixelBeamSoundTimer;
    survivalFireHeld=mpKeys.p2Fire;
    return action();
  } finally {
    p2SurvivalState.survivalWeaponKey=survivalWeaponKey;
    p2SurvivalState.survivalAmmo=survivalAmmo;
    p2SurvivalState.survivalReserveAmmo=survivalReserveAmmo;
    p2SurvivalState.survivalReloadTimer=survivalReloadTimer;
    p2SurvivalState.survivalFireHeld=survivalFireHeld;
    p2SurvivalState.survivalFireCooldown=survivalFireCooldown;
    p2SurvivalState.fanWindupRemaining=fanWindupRemaining;
    p2SurvivalState.fanWindupFacing=fanWindupFacing;
    p2SurvivalState.survivalBurstRemaining=survivalBurstRemaining;
    p2SurvivalState.survivalBurstTimer=survivalBurstTimer;
    p2SurvivalState.survivalBurstShotIndex=survivalBurstShotIndex;
    p2SurvivalState.survivalBurstAimX=survivalBurstAimX;
    p2SurvivalState.survivalBurstAimY=survivalBurstAimY;
    p2SurvivalState.berserkerShotsInStreak=berserkerShotsInStreak;
    p2SurvivalState.berserkerLastShotAt=berserkerLastShotAt;
    p2SurvivalState.survivalOverdriveSpreadHeat=survivalOverdriveSpreadHeat;
    p2SurvivalState.expansionOverdriveCharge=expansionOverdriveCharge;
    p2SurvivalState.bowChargeStartedAt=bowChargeStartedAt;
    p2SurvivalState.railgunChargeRemaining=railgunChargeRemaining;
    p2SurvivalState.railgunPendingFacing=railgunPendingFacing;
    p2SurvivalState.survivalShotFacingOverride=survivalShotFacingOverride;
    p2SurvivalState.weaponShotKick=weaponShotKick;
    p2SurvivalState.weaponMechanicTime=weaponMechanicTime;
    p2SurvivalState.weaponMechanicDuration=weaponMechanicDuration;
    p2SurvivalState.weaponMechanicKey=weaponMechanicKey;
    p2SurvivalState.weaponRotaryPhase=weaponRotaryPhase;
    p2SurvivalState.weaponMuzzleFlash=weaponMuzzleFlash;
    p2SurvivalState.weaponMuzzleFacing=weaponMuzzleFacing;
    p2SurvivalState.weaponMuzzleKey=weaponMuzzleKey;
    p2SurvivalState.survivalPixelBeamSoundTimer=survivalPixelBeamSoundTimer;
    Object.assign(playerTwo,student);
    Object.assign(student,savedStudent);
    survivalWeaponKey=savedGlobals.survivalWeaponKey;
    survivalAmmo=savedGlobals.survivalAmmo;
    survivalReserveAmmo=savedGlobals.survivalReserveAmmo;
    survivalReloadTimer=savedGlobals.survivalReloadTimer;
    survivalFireHeld=savedGlobals.survivalFireHeld;
    survivalFireCooldown=savedGlobals.survivalFireCooldown;
    fanWindupRemaining=savedGlobals.fanWindupRemaining;
    fanWindupFacing=savedGlobals.fanWindupFacing;
    survivalBurstRemaining=savedGlobals.survivalBurstRemaining;
    survivalBurstTimer=savedGlobals.survivalBurstTimer;
    survivalBurstShotIndex=savedGlobals.survivalBurstShotIndex;
    survivalBurstAimX=savedGlobals.survivalBurstAimX;
    survivalBurstAimY=savedGlobals.survivalBurstAimY;
    berserkerShotsInStreak=savedGlobals.berserkerShotsInStreak;
    berserkerLastShotAt=savedGlobals.berserkerLastShotAt;
    survivalOverdriveSpreadHeat=savedGlobals.survivalOverdriveSpreadHeat;
    expansionOverdriveCharge=savedGlobals.expansionOverdriveCharge;
    bowChargeStartedAt=savedGlobals.bowChargeStartedAt;
    railgunChargeRemaining=savedGlobals.railgunChargeRemaining;
    railgunPendingFacing=savedGlobals.railgunPendingFacing;
    survivalShotFacingOverride=savedGlobals.survivalShotFacingOverride;
    weaponShotKick=savedGlobals.weaponShotKick;
    weaponMechanicTime=savedGlobals.weaponMechanicTime;
    weaponMechanicDuration=savedGlobals.weaponMechanicDuration;
    weaponMechanicKey=savedGlobals.weaponMechanicKey;
    weaponRotaryPhase=savedGlobals.weaponRotaryPhase;
    weaponMuzzleFlash=savedGlobals.weaponMuzzleFlash;
    weaponMuzzleFacing=savedGlobals.weaponMuzzleFacing;
    weaponMuzzleKey=savedGlobals.weaponMuzzleKey;
    survivalPixelBeamSoundTimer=savedGlobals.survivalPixelBeamSoundTimer;
    survivalP2Context=false;
    p1SnapshotDuringP2=null;
    survivalDamageOwner=1;
  }
}
function updateP2SurvivalWeapon(dt) {
  if (!multiplayerActive() || (coopActive() && playerTwo.respawnTimer>0)) return;
  withP2Survival(()=>{
    survivalFireCooldown=Math.max(0,survivalFireCooldown-dt);
    survivalReloadTimer=Math.max(0,survivalReloadTimer-dt);
    if (survivalReloadTimer===0 && p2SurvivalState.survivalReloadTimer>0) {
      const refill=Math.min(currentSurvivalWeapon().mag-survivalAmmo, survivalModifier("infiniteAmmo")?Infinity:survivalReserveAmmo);
      survivalAmmo+=Math.max(0,refill);
      if(!survivalModifier("infiniteAmmo"))survivalReserveAmmo-=Math.max(0,refill);
      playSurvivalReloadSound(survivalWeaponKey,'complete');
    }
    switchToFistsIfOutOfAmmo();
    weaponShotKick*=Math.exp(-18*dt);
    weaponMechanicTime=Math.max(0,weaponMechanicTime-dt);
    updateFanWindup(dt);
    weaponMuzzleFlash=Math.max(0,weaponMuzzleFlash-dt);
    weaponRotaryPhase+=dt*(survivalWeaponKey==='overdrive'?
      (survivalFireHeld?25:3.5):survivalWeaponKey==='disc'?5.5:1.8);
    if (railgunChargeRemaining>0) {
      railgunChargeRemaining=Math.max(0,railgunChargeRemaining-dt);
      if(railgunChargeRemaining===0 && survivalWeaponKey==='railgun' &&
         survivalReloadTimer<=0 && survivalAmmo>0) {
        survivalShotFacingOverride=railgunPendingFacing;
        try {
          if(fireSurvivalProjectileShot(currentSurvivalWeapon())) {
            survivalFireCooldown=currentSurvivalWeapon().cooldown;
            finishSurvivalMagazineIfEmpty();
          }
        }finally{survivalShotFacingOverride=0;}
      }
    }
    if (survivalBurstRemaining>0) {
      survivalBurstTimer=Math.max(0,survivalBurstTimer-dt);
      if(survivalBurstTimer<=0)fireSurvivalBurstShot();
    }
    recoverBerserkerCrit(dt);
    if (survivalWeaponKey==='pixelBeam')updatePixelBeamDamage(dt);
    else if(survivalFireHeld && currentSurvivalWeapon().automatic &&
            survivalFireCooldown<=0 && survivalReloadTimer<=0)
      fireSurvivalBlaster();
    if(survivalWeaponKey!=='overdrive' || !survivalFireHeld ||
       survivalReloadTimer>0)
      survivalOverdriveSpreadHeat=Math.max(0,survivalOverdriveSpreadHeat-dt*.8);
    if(survivalWeaponKey==='overdrive' && survivalFireHeld)
      expansionOverdriveCharge=Math.min(1,expansionOverdriveCharge+dt/2.8);
  });
}
// One authoritative held-weapon pass per visible player, after the sprites.
// This is deliberately separate from projectile and muzzle-effect drawing.
function drawHeldPlayerWeapons() {
  if (!survivalModeActive()) return;
  // Do not draw an orphan gun where a defeated player used to stand.
  if (!(coopActive() && p1RespawnTimer > 0) && !bossPlayerInvisible(1)) {
    ctx.save();
    try {
      survivalP2Context = false;
      drawEquippedSurvivalWeapon();
    } finally {
      ctx.restore();
    }
  }
  if (multiplayerActive() && !(coopActive() && playerTwo.respawnTimer > 0) && !bossPlayerInvisible(2)) {
    ctx.save();
    try {
      drawP2SurvivalWeapon();
    } finally { ctx.restore(); }
  }
}

function drawP2SurvivalWeapon() {
  if(!multiplayerActive() || (coopActive() && playerTwo.respawnTimer>0))return;
  // The actual Survival gun artist is reused for P2, not a duplicate.
  const old={x:student.x,y:student.y,w:student.w,h:student.h,
    facing:student.facing};
  const saved={ fanWindupRemaining, fanWindupFacing, survivalWeaponKey, survivalFireHeld, survivalP2Context, weaponShotKick, weaponMechanicTime, weaponMechanicDuration, weaponMechanicKey, weaponRotaryPhase, weaponMuzzleFlash, weaponMuzzleFacing, weaponMuzzleKey, bowChargeStartedAt, railgunChargeRemaining };
  try {
    Object.assign(student,{x:playerTwo.x,y:playerTwo.y,w:playerTwo.w,
      h:playerTwo.h,facing:playerTwo.facing});
    for(const key of Object.keys(saved)) {
      // Bind only the weapon animation globals used by the original renderer.
      switch(key) {
        case 'fanWindupRemaining':fanWindupRemaining=p2SurvivalState[key];break;
        case 'fanWindupFacing':fanWindupFacing=p2SurvivalState[key];break;
        case 'survivalWeaponKey':survivalWeaponKey=p2SurvivalState[key];break;
        case 'weaponShotKick':weaponShotKick=p2SurvivalState[key];break;
        case 'weaponMechanicTime':weaponMechanicTime=p2SurvivalState[key];break;
        case 'weaponMechanicDuration':weaponMechanicDuration=p2SurvivalState[key];break;
        case 'weaponMechanicKey':weaponMechanicKey=p2SurvivalState[key];break;
        case 'weaponRotaryPhase':weaponRotaryPhase=p2SurvivalState[key];break;
        case 'weaponMuzzleFlash':weaponMuzzleFlash=p2SurvivalState[key];break;
        case 'weaponMuzzleFacing':weaponMuzzleFacing=p2SurvivalState[key];break;
        case 'weaponMuzzleKey':weaponMuzzleKey=p2SurvivalState[key];break;
        case 'bowChargeStartedAt':bowChargeStartedAt=p2SurvivalState[key];break;
        case 'railgunChargeRemaining':railgunChargeRemaining=p2SurvivalState[key];break;
      }
    }
    survivalP2Context=true;
    if (SURVIVAL_WEAPONS[survivalWeaponKey]) drawEquippedSurvivalWeapon();
    survivalFireHeld=mpKeys.p2Fire;
    drawPixelBeamVisual();
  } finally {
    Object.assign(student,old);
    survivalFireHeld=saved.survivalFireHeld;
    survivalP2Context=saved.survivalP2Context;
    survivalWeaponKey=saved.survivalWeaponKey;
    fanWindupRemaining=saved.fanWindupRemaining;
    fanWindupFacing=saved.fanWindupFacing;
    weaponShotKick=saved.weaponShotKick;
    weaponMechanicTime=saved.weaponMechanicTime;
    weaponMechanicDuration=saved.weaponMechanicDuration;
    weaponMechanicKey=saved.weaponMechanicKey;
    weaponRotaryPhase=saved.weaponRotaryPhase;
    weaponMuzzleFlash=saved.weaponMuzzleFlash;
    weaponMuzzleFacing=saved.weaponMuzzleFacing;
    weaponMuzzleKey=saved.weaponMuzzleKey;
    bowChargeStartedAt=saved.bowChargeStartedAt;
    railgunChargeRemaining=saved.railgunChargeRemaining;
  }
}

const mpKeys = {p1Left:false,p1Right:false,p1Jump:false,p1Fire:false,
  p2Left:false,p2Right:false,p2Jump:false,p2Fire:false};
let p1RespawnTimer = 0;
let mpHudLast = '';
function resetMultiplayerPlayers() {

  for (const key of Object.keys(mpKeys)) mpKeys[key]=false;
  keys.left=keys.right=keys.jump=false;
  survivalFireHeld=false;
  p1RespawnTimer=0;
  const p=platforms[1]||platforms[0];
  playerTwo.x=duelActive()?W-playerTwo.w-110:Math.min(W-playerTwo.w,p.x+p.w-55);
  playerTwo.y=(duelActive()?platforms[0]:p).y-playerTwo.h;
  playerTwo.vx=0;playerTwo.vy=0;playerTwo.facing=-1;
  playerTwo.grounded=true;playerTwo.dashCooldown=0;
  playerTwo.dashDuration=0;playerTwo.dashFlash=0;
  playerTwo.weaponRecoilTimer=0;playerTwo.damageCooldown=0;
  playerTwo.commanderShieldTimer=0;
  playerTwo.bossSlowRemaining=0;
  playerTwo.bossDashLockRemaining=0;
  playerTwo.respawnTimer=0;
  playerTwo.health=duelActive()?duelPlayerMaxHP:100;
  if (duelActive()) student.health=duelPlayerMaxHP;
  resetP2SurvivalState();
  mpHudLast='';
}
function handleMultiplayerInput(e,pressed) {
  // Between duel rounds, no player can move, fire, reload or dash.
  // Ignore keydown and keyup so held buttons cannot buffer actions.
  if (pendingWeaponChestChoice) {
    // The single frame loop already renders the frozen modal background.
    return;
  }

  if (duelActive() && duelBetweenRounds > 0) {
    if (['KeyA','KeyD','KeyW','KeyS','KeyF','KeyR','ShiftLeft',
         'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftRight',
         'Enter','NumpadEnter'].includes(e.code)) e.preventDefault();
    return;
  }
  // Multiplayer-specific bindings. Single-player controls are unchanged.
  const map={
    KeyA:'p1Left', KeyD:'p1Right', KeyW:'p1Jump', KeyS:'p1Fire',
    // Player 2 uses the arrow keys throughout every two-player mode.
    ArrowLeft:'p2Left', ArrowRight:'p2Right', ArrowUp:'p2Jump', ArrowDown:'p2Fire'
  };
  if (map[e.code]) {
    e.preventDefault();
    mpKeys[map[e.code]]=pressed;
  }
  if (['KeyF','ShiftLeft','ShiftRight','KeyR','Enter','NumpadEnter'].includes(e.code))
    e.preventDefault();

  if (e.code==='KeyA' || e.code==='KeyD') {
    keys.left=mpKeys.p1Left; keys.right=mpKeys.p1Right;
    if (pressed) student.facing=e.code==='KeyA'?-1:1;
  }
  if (e.code==='KeyW') keys.jump=pressed;

  // Player 1 holds S to fire in Co-op Survival, and uses S in 1v1.
  if (e.code==='KeyS' && multiplayerActive()) {
    survivalFireHeld=pressed;
    if (pressed && !e.repeat) fireSurvivalBlaster();
  }

  // Dash no longer shares a button with shooting.
  if (pressed && !e.repeat && (e.code==='ShiftLeft' || e.code==='KeyF')) {
    dashRequested=true;
  }
  if (pressed && !e.repeat && e.code==='ShiftRight') requestP2Dash();

  if (pressed && !e.repeat && e.code==='KeyR' && multiplayerActive())
    beginSurvivalReload();
  if (pressed && !e.repeat && (e.code==='Enter' || e.code==='NumpadEnter') && multiplayerActive())
    withP2Survival(()=>beginSurvivalReload());
  if (pressed && !e.repeat && e.code==='ArrowDown' && multiplayerActive())
    withP2Survival(()=>fireSurvivalBlaster());
}
function requestP2Dash() {
  if (playerTwo.respawnTimer>0 || playerTwo.dashCooldown>0 ||
      bossFrozen(2) || bossPlayerDashLocked(2)) return;
  playerTwo.dashCooldown=playerDashCooldown(survivalModeActive() ? p2SurvivalState.survivalWeaponKey : null);
  playerTwo.dashDuration=DASH_DURATION;
  playerTwo.dashFlash=.25;
  playerTwo.vx=playerTwo.facing*1050;
  playerTwo.grounded=false;
  playSynthSound('zap',.12);
}
function knockOutPlayerOne() {
  if (!coopActive() || p1RespawnTimer>0) return;
  student.health=0;
  p1RespawnTimer=15;
  survivalFireHeld=false;
  // Do not end the run until both teammates are down.
  if (playerTwo.respawnTimer>0) loseGame();
}
function knockOutPlayerTwo() {
  if (!coopActive() || playerTwo.respawnTimer>0) return;
  playerTwo.health=0;
  playerTwo.respawnTimer=15;
  mpKeys.p2Fire=false;
  if (p1RespawnTimer>0) loseGame();
}
// The warning and actual respawn share the same live location beside the
// surviving teammate. Keep the existing 15-second co-op revival rules.
function getCoopRespawnPosition(id) {
  const actor=id===1?student:playerTwo;
  const teammate=id===1?playerTwo:student;
  return {x:Math.min(W-actor.w,teammate.x+35),y:teammate.y};
}
function drawCoopRespawnWarning() {
  if (!running || !coopActive()) return;
  for (const id of [1,2]) {
    const actor=id===1?student:playerTwo;
    const remaining=id===1?p1RespawnTimer:playerTwo.respawnTimer;
    const otherRemaining=id===1?playerTwo.respawnTimer:p1RespawnTimer;
    if (remaining<=0 || remaining>TEACHER_SPAWN_WARNING || otherRemaining>0) continue;
    const {x,y}=getCoopRespawnPosition(id);
    const cx=x+actor.w/2, foot=y+actor.h;
    const pulse=.5+.5*Math.sin(gameplayNow()/90);
    const progress=1-remaining/TEACHER_SPAWN_WARNING;
    const color=id===1?'#62efc7':'#ff9ed8';
    ctx.save();
    ctx.globalAlpha=.12+.08*pulse;ctx.fillStyle=color;
    ctx.fillRect(x-8,y-5,actor.w+16,actor.h+10);
    // Expanding ground rings, ghost silhouette, and down arrows echo
    // the Classic teacher warning without any extra particles or timers.
    for(let r=0;r<3;r++) {
      const ring=(progress*70+r*25)%75;
      ctx.globalAlpha=Math.max(0,.55-ring/150);
      ctx.strokeStyle=color;ctx.lineWidth=2.5;
      ctx.beginPath();ctx.ellipse(cx,foot,actor.w*.5+ring,5+ring*.16,0,0,Math.PI*2);ctx.stroke();
    }
    ctx.globalAlpha=.22+.14*pulse;ctx.fillStyle=color;
    ctx.fillRect(x+actor.w*.23,y,actor.w*.54,actor.h*.29);
    ctx.fillRect(x+actor.w*.16,y+actor.h*.29,actor.w*.68,actor.h*.40);
    ctx.fillRect(x+actor.w*.19,y+actor.h*.69,actor.w*.23,actor.h*.31);
    ctx.fillRect(x+actor.w*.58,y+actor.h*.69,actor.w*.23,actor.h*.31);
    ctx.globalAlpha=.65+.3*pulse;ctx.strokeStyle=color;ctx.lineWidth=3;
    ctx.beginPath();
    for(const dx of [-actor.w*.65,actor.w*.65]) {
      const ax=cx+dx, ay=y-6;
      ctx.moveTo(ax,ay-20);ctx.lineTo(ax,ay);
      ctx.moveTo(ax-6,ay-7);ctx.lineTo(ax,ay);ctx.lineTo(ax+6,ay-7);
    }
    ctx.stroke();
    // Keep the label readable near map edges and the top HUD.
    const tx=Math.max(82,Math.min(W-82,cx));
    const ty=y>=94?y-58:Math.min(H-40,foot+23);
    ctx.globalAlpha=.92;ctx.fillStyle='#071324';
    ctx.fillRect(tx-76,ty-4,152,38);
    ctx.strokeStyle=color;ctx.lineWidth=1;ctx.strokeRect(tx-76,ty-4,152,38);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;
    ctx.font='bold 12px monospace';ctx.fillText('P'+id+' RESPAWNING',tx,ty+6);
    ctx.font='bold 19px monospace';ctx.fillText(Math.ceil(remaining)+'s',tx,ty+23);
    ctx.restore();
  }
}
function updateMultiplayer(dt) {
  if (!multiplayerActive()) return;
  addDuelCollisionTargets();
  playerTwo.dashCooldown=Math.max(0,playerTwo.dashCooldown-dt);
  playerTwo.dashDuration=Math.max(0,playerTwo.dashDuration-dt);
  playerTwo.dashFlash=Math.max(0,(playerTwo.dashFlash||0)-dt);
  playerTwo.damageCooldown=Math.max(0,playerTwo.damageCooldown-dt);
  playerTwo.commanderShieldTimer=Math.max(0,(playerTwo.commanderShieldTimer||0)-dt);
  playerTwo.weaponRecoilTimer=Math.max(0,(playerTwo.weaponRecoilTimer||0)-dt);
  if (p1RespawnTimer>0) {
    p1RespawnTimer=Math.max(0,p1RespawnTimer-dt);
    // Enemies continue pursuing the surviving teammate while P1 is down.
    student.x=playerTwo.x;student.y=playerTwo.y;
    if (p1RespawnTimer===0 && playerTwo.respawnTimer===0) {
      const spawn=getCoopRespawnPosition(1);
      student.x=spawn.x;student.y=spawn.y;student.vx=student.vy=0;
      student.health=SURVIVAL_MAX_HEALTH;student.damageCooldown=2;
      student.lightningParalysis=0;student._modifierQuiet=0;student._modifierLastHP=student.health;
      student.commanderShieldTimer=0;
      bossFreezeP1=0;
      bossSilenceP1=0;
      bossDashLockP1=0;
      bossJumpLockP1=0;
      bossPlayerVanishP1=0;
    }
  }
  if (playerTwo.respawnTimer>0) {
    playerTwo.respawnTimer=Math.max(0,playerTwo.respawnTimer-dt);
    if (playerTwo.respawnTimer===0 && p1RespawnTimer===0) {
      const spawn=getCoopRespawnPosition(2);
      playerTwo.x=spawn.x;playerTwo.y=spawn.y;playerTwo.vx=playerTwo.vy=0;
      playerTwo.health=SURVIVAL_MAX_HEALTH;playerTwo.damageCooldown=2;
      playerTwo.lightningParalysis=0;playerTwo._modifierQuiet=0;playerTwo._modifierLastHP=playerTwo.health;
      playerTwo.commanderShieldTimer=0;
      playerTwo.bossFreezeRemaining=0;
      playerTwo.bossSilenceRemaining=0;
      playerTwo.bossDashLockRemaining=0;
      playerTwo.bossJumpLockRemaining=0;
      playerTwo.bossVanishRemaining=0;
    }
  } else {
    const p=playerTwo;
    const p2Paralyzed=(p.lightningParalysis||0)>0;
    let dir=(bossFrozen(2)||p2Paralyzed)?0:Number(mpKeys.p2Right)-Number(mpKeys.p2Left);
    if(dir) p.facing=dir;
    if (duelActive() && p.duelChill>0) dir*=.25;
    if(bossFrozen(2)||p2Paralyzed){p.vx=0;p.vy=0;p.dashDuration=0;}
    else if((p.fanKnockbackTimer||0)>0){
      p.vx=p.fanKnockbackVX||0;
      p.fanKnockbackVX*=Math.exp(-7*dt);
      p.fanKnockbackTimer=Math.max(0,p.fanKnockbackTimer-dt);
    } else if(p.dashDuration<=0){
      const p2CosmicBoost=mpKeys.p2Fire &&
        p2SurvivalState.survivalWeaponKey==='comet' &&
        p2SurvivalState.survivalReloadTimer<=0 && p2SurvivalState.survivalAmmo>0;
      const p2HellfireBoost=survivalModeActive() && mpKeys.p2Fire &&
        p2SurvivalState.survivalWeaponKey==='heatwaveCannon' &&
        p2SurvivalState.survivalReloadTimer<=0 && p2SurvivalState.survivalAmmo>0;
      const frostFactor=bossModeActive() && (p.bossSlowRemaining||0)>0 ? .45 : 1;
      const p2QuantumBoost=survivalModeActive() &&
        conceptDeployables.some(d=>(d.key==='quantumDuplicator'||d.key==='paradoxWeaver')&&d.owner===2&&d.life>0);
      const p2KnotBoost=survivalModeActive() &&
        conceptDeployables.some(d=>d.key==='knotTie'&&d.owner===2&&d.life>0);
      const p2HourglassMeleeBoost=survivalModeActive() && p2SurvivalState.survivalWeaponKey==='hourglassAges' &&
        conceptDeployables.some(d=>d.key==='hourglassAges'&&d.owner===2&&d.life>0);
      const quantumFactor=p2HourglassMeleeBoost?2:p2QuantumBoost?2:p2KnotBoost?1.5:1;
      const modifierSpeed=survivalModifier("hyperspeed")?1.25:1;
      const rpgSpeed=p2SurvivalState.survivalWeaponKey==='rpg'&&survivalModeActive()?1.25:1;
      const hellfireFactor=p2HellfireBoost?1.5:1;
      const maxSpeed=(p2CosmicBoost?450:300)*frostFactor*quantumFactor*modifierSpeed*rpgSpeed*hellfireFactor,
        acceleration=(p2CosmicBoost?2700:1800)*frostFactor*quantumFactor*modifierSpeed*rpgSpeed*hellfireFactor;
      if(dir) p.vx=Math.max(-maxSpeed,Math.min(maxSpeed,p.vx+dir*acceleration*(bossIceUnder(p)?.32:1)*dt));
      else p.vx*=bossIceUnder(p)?Math.exp(-.7*dt):Math.pow(.001,dt);
    }
    if(mpKeys.p2Jump && p.grounded && !bossFrozen(2) && !p2Paralyzed && !bossJumpLocked(2)){p.vy=-(duelActive()?DUEL_JUMP_POWER:bossModeActive()?BOSS_JUMP_POWER:survivalModeActive()?SURVIVAL_JUMP_POWER:CLASSIC_JUMP_POWER);p.grounded=false;}
    if(!p2Paralyzed)p.vy+=survivalGravity()*dt;
    const oldBottom=p.y+p.h;
    p.x+=p.vx*dt;
    trySurvivalEdgeWrap(p, dt);
    p.x=Math.max(0,Math.min(W-p.w,p.x));
    p.y+=p.vy*dt;
    p.grounded=false;
    if(p.vy>=0){
      let landing=null;
      for(const plat of platforms){
        if(p.x+p.w>plat.x && p.x<plat.x+plat.w && oldBottom<=plat.y && p.y+p.h>=plat.y &&
           (!landing || plat.y<landing.y)) landing=plat;
      }
      if(landing){
        p.y=landing.y-p.h;p.vy=0;p.grounded=true;
        p.platform=platforms.indexOf(landing);
        p.platformLastLanded=p.platform;
      } else {
        p.platform=-1;
      }
    }
    for(const pad of jumpPads){
      const feet=p.y+p.h, surface=pad.y+pad.h;
      if(p.x+p.w>pad.x && p.x<pad.x+pad.w &&
         feet>=surface-12 && feet<=surface+10 && (p.grounded||p.vy>=0)){
        p.y=surface-p.h;p.vy=-pad.power;p.grounded=false;
        // A jump pad is part of the supporting platform for navigation.
        let nearest=-1,bestGap=Infinity;
        for(let i=0;i<platforms.length;i++){
          const plat=platforms[i];
          if(pad.x+pad.w<=plat.x||pad.x>=plat.x+plat.w)continue;
          const gap=Math.abs(plat.y-surface);
          if(gap<bestGap){bestGap=gap;nearest=i;}
        }
        if(nearest>=0)p.platformLastLanded=nearest;
        p.platform=-1;
        break;
      }
    }
    if(p.y>H+50){
      p.y=platforms[0].y-p.h;p.vy=0;p.grounded=true;
      p.platform=0;p.platformLastLanded=0;
    }
    // P2 uses the same Survival weapon update and projectile engine as P1.
    // No old Pulse-only shot loop or fixed 12-ammo magazine.
    if(multiplayerActive()) updateP2SurvivalWeapon(dt);
  }
  updateMultiplayerHud();
}
function checkMultiplayerDamage() {
  if (!coopActive() || playerTwo.respawnTimer>0 || !running) return;
  const p=playerTwo;
  if(p.damageCooldown>0 || p.dashDuration>0 || survivalInvincibleMode || p.commanderShieldTimer>0) return;
  for(const t of teachers){
    if((t.retroGlitchDisarmedUntil||0)>gameplayNow()/1000 || t.shield || (t.bossType && t.bossWindowState === 'attack') ||
       (t.bossHelper && bossHelpersPaused()) ||
       p.x+p.w<t.x || p.x>t.x+t.w || p.y+p.h<t.y || p.y>t.y+t.h) continue;
    p.health-=getSurvivalTeacherContactDamage()*(t.phantomTeacher?.70:t.protector?.5:1)*pulseWeakenMultiplier(t)*(t.bossType?0.25:t.bossHelper?0.45:1)*(t.commander?3:t.tank?1.25:t.scout?.5:1); // Match P1's reduced boss body-contact damage.
    p.damageCooldown=SURVIVAL_DAMAGE_COOLDOWN;
    if(p.health<=0) knockOutPlayerTwo();
    break;
  }
}
function updateMultiplayerHud() {
  if(!multiplayerActive()) return;
  const left=duelActive()?'P1: '+Math.ceil(student.health)+' / '+duelPlayerMaxHP+' HP':
    p1RespawnTimer>0?'P1 RESPAWN '+Math.ceil(p1RespawnTimer)+'s':'P1: '+Math.ceil(student.health)+' HP';
  const right=duelActive()?'P2: '+Math.ceil(playerTwo.health)+' / '+duelPlayerMaxHP+' HP':
    playerTwo.respawnTimer>0?'P2 RESPAWN '+Math.ceil(playerTwo.respawnTimer)+'s':
    'P2: '+Math.ceil(playerTwo.health)+' HP · '+
      SURVIVAL_WEAPONS[p2SurvivalState.survivalWeaponKey].name+' · '+
      p2SurvivalState.survivalAmmo+'/'+SURVIVAL_WEAPONS[p2SurvivalState.survivalWeaponKey].mag;
  const duelInfo = duelActive() ?
    survivalWeaponKey+'|'+survivalAmmo+'|'+p2SurvivalState.survivalWeaponKey+'|'+p2SurvivalState.survivalAmmo : '';
  const value=left+'|'+right+'|'+duelInfo;
  if(value!==mpHudLast){
    document.getElementById('multiplayerP1').textContent=left;
    document.getElementById('multiplayerP2').textContent=right;
    const panel=document.getElementById('multiplayerHud');
    panel.classList.toggle('duelArsenal',false);
    const line1=document.getElementById('duelWeaponP1');
    const line2=document.getElementById('duelWeaponP2');
    line1.hidden=line2.hidden=!duelActive();
    document.getElementById('duelControlHint').hidden=!duelActive();
    if(duelActive()){
      // The duel shows ammunition visually beneath each character.
      // Do not duplicate numeric ammo counts in the duel HUD.
      line1.textContent='P1: '+currentSurvivalWeapon().name;
      line2.textContent='P2: '+SURVIVAL_WEAPONS[p2SurvivalState.survivalWeaponKey].name;
    }
    mpHudLast=value;
  }
}
let renderingPlayerTwo=false;
function drawMultiplayerPlayer() {
  if (!multiplayerActive() || (coopActive() && playerTwo.respawnTimer>0) || bossPlayerInvisible(2)) return;
  const savedStudent={...student};
  const savedSkin=expansionSkin;
  ctx.save();
  try {
    Object.assign(student,playerTwo);
    student.color='#ff9bd8';
    renderingPlayerTwo=true;
    drawStudent();
  } finally {
    renderingPlayerTwo=false;
    Object.assign(student,savedStudent);
    ctx.restore();
  }
}
// Minimal in-world HUD: both players can see health, weapon and ammo
// without a large bar covering the top of the arena.
function drawCompactMultiplayerStatus() {
  if (!multiplayerActive()) return;
  ctx.save();
  const duel=duelActive();
  const maxHP=duel?duelPlayerMaxHP:SURVIVAL_MAX_HEALTH;
  for(let id=1;id<=2;id++) {
    const p=id===1?student:playerTwo;
    const respawn=coopActive()?(id===1?p1RespawnTimer:playerTwo.respawnTimer):0;
    // Hide all overhead status text and bars while the character is veiled.
    if(respawn>0 || bossPlayerInvisible(id))continue;
    const cx=p.x+p.w/2;
    const bowStart=id===1?bowChargeStartedAt:p2SurvivalState.bowChargeStartedAt;
    const key=id===1?survivalWeaponKey:p2SurvivalState.survivalWeaponKey;
    const reloadRemaining=id===1?survivalReloadTimer:p2SurvivalState.survivalReloadTimer;
    const chargingBow=key==='bow' && bowStart>=0 && reloadRemaining<=0;
    const top=p.y>=(chargingBow?84:66)?p.y-57:p.y+p.h+12+(chargingBow?17:0);
    const w=88;
    const hp=Math.max(0,Math.min(1,(p.health||0)/maxHP));
    const weapon=id===1?currentSurvivalWeapon():
      SURVIVAL_WEAPONS[p2SurvivalState.survivalWeaponKey];
    const ammo=key==='pixelBeam' ? Math.ceil(id===1?survivalReserveAmmo:p2SurvivalState.survivalReserveAmmo)+'s' : id===1?(weapon.noReload?'∞':survivalAmmo+'/'+weapon.mag):
      (weapon.noReload?'∞':p2SurvivalState.survivalAmmo+'/'+weapon.mag);
    const ammoCount=id===1?survivalAmmo:p2SurvivalState.survivalAmmo;
    const ammoFraction=weapon.noReload?1:Math.max(0,Math.min(1,
      (Number(ammoCount)||0)/Math.max(1,Number(weapon.mag)||1)));
    const reloadFraction=reloadRemaining>0?Math.max(0,Math.min(1,
      1-reloadRemaining/Math.max(.01,Number(weapon.reload)||1))):0;
    const weaponName=weapon?weapon.name:'PULSE BLASTER';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font='bold 11px monospace';
    ctx.shadowColor='#000';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (3);
    ctx.fillStyle=id===1?'#62efc7':'#ff9ed8';
    ctx.fillText('P'+id+'  '+Math.ceil(Math.max(0,p.health||0))+' HP',cx,top+5);
    ctx.shadowBlur=0;
    ctx.fillStyle='rgba(6,10,25,.85)';
    ctx.fillRect(cx-w/2-1,top+14,w+2,8);
    const silkyHP=silkyHealthBar('multiplayer-p'+id, hp);
    ctx.fillStyle=silkyHP.color;
    ctx.fillRect(cx-w/2,top+15,w*silkyHP.ratio,6);
    ctx.font='bold 9px monospace';
    ctx.fillStyle='#fff';
    const shortName=weaponName.length>16?weaponName.slice(0,15)+'…':weaponName;
    // The charge percentage lives in its own row, not over ammo or reserve.
    if(chargingBow)drawBowChargeStatusRow(cx,top-17,w,bowStart);
    if(!chargingBow)ctx.fillText(duel?shortName:shortName+'  '+ammo,cx,top+32);
    // Matching magazine and reserve bars for both players in co-op and duel.
    const barY=top+40;
    const fillFraction=reloadRemaining>0?reloadFraction:ammoFraction;
    ctx.fillStyle='rgba(6,10,25,.9)';
    ctx.fillRect(cx-w/2-1,barY-1,w+2,9);
    ctx.fillStyle=reloadRemaining>0?'#ffd84d':
      ammoFraction<=.2&&!weapon.noReload?'#ff687d':'#66d9ff';
    ctx.fillRect(cx-w/2,barY,w*fillFraction,7);
    ctx.strokeStyle=id===1?'rgba(255,96,116,.7)':'rgba(89,157,255,.7)';
    ctx.lineWidth=1;
    ctx.strokeRect(cx-w/2-.5,barY-.5,w+1,8);

    const reserveY=barY+11;
    const reserve=id===1?survivalReserveAmmo:p2SurvivalState.survivalReserveAmmo;
    const reserveCapacity=Math.max(0,chestAmmoSupply(key)-(Number(weapon.mag)||0));
    const infiniteReserve=survivalModifier('infiniteAmmo');
    const reserveRatio=infiniteReserve||weapon.noReload?1:
      reserveCapacity>0?Math.max(0,Math.min(1,(Number(reserve)||0)/reserveCapacity)):0;
    ctx.fillStyle='rgba(6,10,25,.9)';
    ctx.fillRect(cx-w/2-1,reserveY-1,w+2,9);
    ctx.fillStyle=reserveRatio<=.2&&!infiniteReserve&&!weapon.noReload?'#a27698':'#bb8cff';
    ctx.fillRect(cx-w/2,reserveY,w*reserveRatio,7);
    ctx.strokeStyle=id===1?'rgba(255,96,116,.7)':'rgba(89,157,255,.7)';
    ctx.strokeRect(cx-w/2-.5,reserveY-.5,w+1,8);
  }
  if(coopActive()) {
    const baseY=22;
    const timers=[];
    if(p1RespawnTimer>0)timers.push('P1 RESPAWN '+Math.ceil(p1RespawnTimer)+'s');
    if(playerTwo.respawnTimer>0)timers.push('P2 RESPAWN '+Math.ceil(playerTwo.respawnTimer)+'s');
    if(timers.length) {
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold 12px monospace';
      ctx.fillStyle='#ffe79a';ctx.shadowColor='#000';ctx.shadowBlur = (multiplayerActive() && performanceMode) ? 0 : (4);
      for(let i=0;i<timers.length;i++)ctx.fillText(timers[i],W/2,baseY+i*16);
    }
  }
  ctx.restore();
}
function drawMultiplayerShots() {
  // Original Survival projectile renderer draws shots for both players.
}
