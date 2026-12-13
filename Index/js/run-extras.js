"use strict";
/* Default-on Survival weapon evolutions and optional periodic perks. */
const runExtras = {
  active:false, lastTime:0, nextPerk:60,
  perks:[],
  choice:null
};
const runPerkPool=[
  {id:'power',name:'Power Surge',desc:'+15% damage with every weapon'},
  {id:'rapid',name:'Quick Trigger',desc:'+15% weapon fire rate (maximum +30%)',maxStacks:2},
  {id:'vitality',name:'Second Wind',desc:'Restore full HP and gain a 5-second damage-blocking shield',unlimited:true},
  {id:'armor',name:'Reinforced Uniform',desc:'Take 15% less enemy contact damage'},
  {id:'fortune',name:'Ankle Jackpot',desc:'Earn 20 ankles immediately',unlimited:true},
  {id:'maxHealth',name:'Titan Vitality',desc:'+25 maximum HP and restore 25 HP'},
  {id:'regen',name:'Renewal',desc:'Regenerate 2 HP/sec after 3 seconds without taking damage'},
  {id:'reserve',name:'Deep Pockets',desc:'+30% base reserve ammo now and for future weapons'},
  {id:'reload',name:'Quick Hands',desc:'15% shorter reload duration'}
];
const RUN_PERK_STACK_CAP=3;
const RUN_PERK_SHIELD_SECONDS=5;
function extrasPerkStackCap(perk){return perk.maxStacks??RUN_PERK_STACK_CAP;}
const RUN_PERK_MAX_STACKS=runPerkPool.filter(p=>!p.unlimited).reduce((total,p)=>total+extrasPerkStackCap(p),0);
function extrasOwnedPerkCount(key){return runExtras.perks.filter(x=>x===key).length;}
function extrasPerkAvailable(perk){return perk.unlimited||extrasOwnedPerkCount(perk.id)<extrasPerkStackCap(perk);}
function extrasPerkOptions(){
  const options=runPerkPool.filter(extrasPerkAvailable);
  // Uniform sampling without replacement, even with fewer than three eligible perks.
  for(let i=options.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [options[i],options[j]]=[options[j],options[i]];
  }
  return options.slice(0,3);
}
function extrasEnabled(){return running && currentGameMode==='survival' && expansionMode!=='lab' && !duelActive() && !multiplayerActive();}
function extrasModifier(key){return extrasEnabled() && survivalModifier(key);}
function extrasHideUI(){
  runExtras.active=false;runExtras.choice=null;runExtras.toastUntil=0;
  for(const id of ['extrasStatus','extrasToast','extrasChoice']){
    const el=document.getElementById(id);if(el)el.style.display='none';
  }
}
function extrasReset(){
  extrasHideUI();
  runExtras.active=extrasEnabled();runExtras.lastTime=0;runExtras.nextPerk=60;
  runExtras.perks=[];
  runExtras.choice=null;runExtras.regenQuiet=0;runExtras.lastHP=100;runExtras.toastUntil=0;
  extrasDrawUI();
}
// Each weapon evolves through its own native mechanics; no generic cross-weapon status effects.
// Stages 1–5 require 1, 2, 3, 4, 5 completed waves; stage 5 is the cap.
const EVOLUTION_EFFECTS={
  "fireworkLauncher": {
    "name": "Festival Bloom",
    "kind": "signature",
    "description": "125px base explosion radius; +10px per stage (175px at Stage 5)"
  },
  "pinballPopper": {
    "name": "Arcade Rally",
    "kind": "bounce",
    "description": "+2 ricochets per stage; projectile lifetime increases"
  },
  "blockDropper": {
    "name": "Brick Burst",
    "kind": "signature",
    "description": "70 impact damage; 35 damage per bouncing tile; +1 tile per stage; 3-bounce cap; full auto from Stage 3"
  },
  "crystalBloom": {
    "name": "Gem Garden",
    "kind": "signature",
    "description": "5 spikes per chain burst; +2 spike damage and +18px/s spike speed per stage"
  },
  "hologramProjector": {
    "name": "Mirror Array",
    "kind": "signature",
    "description": "Creates an extra hologram at higher stages"
  },
  "circuitBreaker": {
    "name": "Overclock Surge",
    "kind": "signature",
    "description": "Conductive link collision width +1px per stage; five targets maximum"
  },
  "cometCascade": {
    "name": "Meteor Shower",
    "kind": "signature",
    "description": "3 mini-comets, +1 per stage; 25 damage each"
  },
  "orbitalSymphony": {
    "name": "Grand Orbit",
    "kind": "signature",
    "description": "Orbit speed +0.18 rad/s per stage; 75 damage per note; radius 146.25px; 6s per note"
  },
  "deckOfFate": {
    "name": "Stacked Odds",
    "kind": "signature",
    "description": "Three unique cards from 13; timed card effects last 10% longer per stage"
  },
  "fists": {
    "name": "Momentum Gloves",
    "kind": "signature",
    "description": "Jab reach +12px"
  },
  "glitchRemote": {
    "name": "Time Glitch",
    "kind": "rewind",
    "description": "Up to 2.4s rewind; 1.2s disarm"
  },
  "grenadeLauncher": {
    "name": "Gravity Forge",
    "kind": "signature",
    "description": "+1 bounces; lifetime +0.45s"
  },
  "polarityDriver": {
    "name": "Magnetic Surge",
    "kind": "signature",
    "description": "Repel damage 57; repel force ×1.32; repel radius 455px; attraction speed ×1.15"
  },
  "scalesJudgment": {
    "name": "Verdict Engine",
    "kind": "signature",
    "description": "Mark explosion radius 121px"
  },
  "thousandfoldScroll": {
    "name": "Crane Storm",
    "kind": "signature",
    "description": "Crane cap 9; folding interval 1.25s"
  },
  "hourglassAges": {
    "name": "Time Lock",
    "kind": "signature",
    "description": "Melee arc reach 235.5px; orb duration 20s"
  },
  "bounty": {
    "name": "Contract Broker",
    "kind": "signature",
    "description": "Mark duration 11s; vulnerability window 4.5s"
  },
  "cursedMarionette": {
    "name": "Puppet Court",
    "kind": "signature",
    "description": "Puppet command radius +12%; recall speed +15%"
  },
  "quantumDuplicator": {
    "name": "Quantum Flux",
    "kind": "signature",
    "description": "Clone lifetime 14s; swap corridor +10px"
  },
  "knotTie": {
    "name": "Binding Knot",
    "kind": "signature",
    "description": "Loop lifetime 14s; rope edge reach +4px"
  },
  "paradoxWeaver": {
    "name": "Starlight Loom",
    "kind": "signature",
    "description": "Trail retention 4.8s; trail collision reach +4px"
  },
  "stardustBlaster": {
    "name": "Cosmic Constellation",
    "kind": "mark",
    "description": "Cosmos mark duration 4.8s"
  },
  "magmaEruptor": {
    "name": "Volcanic Rebound",
    "kind": "signature",
    "description": "Gravity ×1.12; bounce cap 5; lifetime +0.35s"
  },
  "lightningSpear": {
    "name": "Storm Conduction",
    "kind": "electric",
    "description": "Electrical spread radius 85px; area paralysis 0.6s"
  },
  "yinYangCaster": {
    "name": "Perfect Harmony",
    "kind": "damage",
    "description": "Damage +10%; paired explosion reach 165px"
  },
  "waterJet": {
    "name": "Riptide",
    "kind": "signature",
    "description": "Water recoil ×1.25; sustained 0.18s"
  },
  "bigBang": {
    "name": "Cosmic Expansion",
    "kind": "damage",
    "description": "Damage +10%; travel growth rate +15%"
  },
  "airBurst": {
    "name": "Jetstream",
    "kind": "signature",
    "description": "Gust duration 0.62s; full-power hits 6"
  },
  "earthCannon": {
    "name": "Rockslide",
    "kind": "signature",
    "description": "Random rock count 7–11 per shot"
  },
  "iceShard": {
    "name": "Absolute Zero",
    "kind": "signature",
    "description": "Native chill duration 3.4s"
  },
  "phantomSplitter": {
    "name": "Phantom Swarm",
    "kind": "signature",
    "description": "Fragment damage 50; fragment lifetime 1.27s; max generations 3"
  },
  "heatwaveCannon": {
    "name": "Blazing Wake",
    "kind": "burn",
    "description": "Burn duration +0.4s; spread radius 107px"
  },
  "pulse": {
    "name": "Disruption Field",
    "kind": "weaken",
    "description": "Weakening duration 1.35s"
  },
  "auto": {
    "name": "Plasma Accelerator",
    "kind": "signature",
    "description": "Full-power pierce threshold 4; later-hit multiplier 0.55"
  },
  "scatter": {
    "name": "Scatterstorm",
    "kind": "signature",
    "description": "Fan of 7 projectiles"
  },
  "rapid": {
    "name": "Neon Aperture",
    "kind": "signature",
    "description": "Bolt collision radius 9.5px"
  },
  "ion": {
    "name": "Ion Resonance",
    "kind": "signature",
    "description": "Opening pulse damage 21; opening pulse pierces 2"
  },
  "comet": {
    "name": "Comet Focus",
    "kind": "signature",
    "description": "Random bloom reduced 10%"
  },
  "prism": {
    "name": "Prismatic Focus",
    "kind": "signature",
    "description": "Spiral spread reduced 9%; piercing limit 6"
  },
  "nova": {
    "name": "Nova Reactor",
    "kind": "signature",
    "description": "Burst size 6 (uses one ammo per pulse)"
  },
  "rocket": {
    "name": "Fireball Expansion",
    "kind": "signature",
    "description": "Explosion radius +10%"
  },
  "rpg": {
    "name": "Extended Reach",
    "kind": "signature",
    "description": "Travel range 175.8px (+25%); unchanged velocity and cooldown"
  },
  "pixelBeam": {
    "name": "Pixel Convergence",
    "kind": "signature",
    "description": "Beam alignment tolerance ±8px; visible beam height 20px"
  },
  "graphicSniper": {
    "name": "Precision Matrix",
    "kind": "signature",
    "description": "Piercing damage retention 58% per extra hit"
  },
  "blackholeLauncher": {
    "name": "Event Horizon",
    "kind": "signature",
    "description": "Gravity field radius 140px"
  },
  "bow": {
    "name": "Arrowstorm",
    "kind": "signature",
    "description": "Charge rate +15% (damage and full-power pierce charge)"
  },
  "controlRocket": {
    "name": "Remote Endurance",
    "kind": "signature",
    "description": "Remote projectile lifetime 7.3s"
  },
  "railgun": {
    "name": "railgun Overcharge",
    "kind": "damage",
    "description": "Damage +10%; instant beam collision radius +2px"
  },
  "ricochet": {
    "name": "Pinball Engine",
    "kind": "bounce",
    "description": "+2 ricochets; flight lifetime +0.5s"
  },
  "tesla": {
    "name": "Storm Conductor",
    "kind": "chain",
    "description": "Chain travel speed +12%; damage retention 76% per hop"
  },
  "disc": {
    "name": "Orbit Engine",
    "kind": "return",
    "description": "Return range +12%"
  },
  "overdrive": {
    "name": "Rotary Stabilizer",
    "kind": "signature",
    "description": "Continuous-fire spread buildup reduced 12%"
  },
  "berserker": {
    "name": "Frenzy Core",
    "kind": "signature",
    "description": "Critical decay streak length 12 shots"
  },
  "echo": {
    "name": "Resonance Chamber",
    "kind": "echo",
    "description": "Vertical echo interval ×0.880; vertical reach +8%"
  },
  "fan": {
    "name": "Cyclone Fan",
    "kind": "signature",
    "description": "Gust arc 42°; push radius 375px"
  }
};
let evolutionTestStage = null;
function extrasStage(key){
  if (evolutionTestStage !== null && running && survivalModeActive() && key && SURVIVAL_WEAPONS[key]) return evolutionTestStage;
  return extrasModifier('weaponEvolutions') && key && SURVIVAL_WEAPONS[key]
    ? Math.min(5,Math.max(0,survivalWaveNumber-1)) : 0;
}
function extrasRpgRange(){return 140.625*(1+.25*extrasStage('rpg'));}
function extrasPolarityStats(){
  const stage=extrasStage('polarityDriver');
  return {repelDamage:45+12*stage,repelRadius:420+35*stage,repelForce:4400*(1+.32*stage),attractSpeed:1500*(1+.15*stage),attractRadius:950+30*stage};
}
function extrasEvolved(key){return extrasStage(key)>0;}
function extrasWaveCompleted(){
  if(evolutionTestStage !== null || !extrasModifier('weaponEvolutions'))return;
  const stage=survivalWaveNumber-1;
  if(stage>=1 && stage<=5)extrasToast('ALL WEAPONS: STAGE '+stage+(stage===5?' (MAX)':'')+' — WAVE COMPLETED');
}
function extrasDamage(amount,weaponKey,target){
  if(!weaponKey || !target)return amount;
  const testing = evolutionTestStage !== null && running && survivalModeActive();
  if(!testing && (!extrasEnabled() || target.labDpsDummy || target.duelPlayerId))return amount;
  const stage=extrasStage(weaponKey),kind=EVOLUTION_EFFECTS[weaponKey]?.kind;
  // Lightning Spear: new wider electrical conduction radius at milestones.
  if(weaponKey==='lightningSpear' && stage>=1 && typeof teachers!=='undefined'){
    const radius=stage>=5?240:stage>=3?155:85;
    const tx=target.x+target.w/2,ty=target.y+target.h/2;
    for(const nearby of teachers){
      if(nearby===target||!nearby||nearby.hp<=0)continue;
      const dx=nearby.x+nearby.w/2-tx,dy=nearby.y+nearby.h/2-ty;
      if(dx*dx+dy*dy>radius*radius)continue;
      nearby.lightningParalysis=Math.max(nearby.lightningParalysis||0,stage>=5?1.6:stage>=3?1.1:0.6);

    }
  }
  if(stage && kind==='weaken'){
    target.pulseWeakenedUntil=Math.max(target.pulseWeakenedUntil||0,gameplayNow()/1000+1+stage*.35);

  }
  const damageMult=kind==='damage' ? 1+Math.min(2,stage*.1) : 1;
  const power=extrasEnabled()?runExtras.perks.filter(x=>x==='power').length:0;
  return amount*damageMult*(1+.15*power);
}
function extrasProjectileTraits(bullet,key){
  const stage=extrasStage(key),kind=EVOLUTION_EFFECTS[key]?.kind;
  if(!stage||!bullet)return;
  if(kind==='bounce'){
    bullet.ricochetsRemaining=(bullet.ricochetsRemaining||0)+stage*2+(stage>=3?2:0)+(stage>=5?3:0);
    bullet.life+=stage*.5;
  }
  if(kind==='return' && bullet.returnRange>0)bullet.returnRange*=1+stage*.12;
  switch(key){
    case 'grenadeLauncher': bullet.life+=stage*.45;break;
    case 'magmaEruptor': bullet.life+=stage*.35;break;
    case 'auto': bullet.pierceDamageFalloffAfter+=stage;bullet.pierceDamageMultiplier+=stage*.05;break;
    case 'rapid': bullet.r+=stage*1.5;break;
    case 'prism': bullet.pierceLimit+=stage;break;
    case 'rocket': bullet.splash*=1+stage*.10;break;
    case 'fireworkLauncher': bullet.splash+=stage*10;break;
    case 'graphicSniper': bullet.pierceDamageMultiplier+=stage*.08;break;
    case 'blackholeLauncher': bullet.auraRadius+=stage*15;break;
    case 'controlRocket': bullet.life+=stage*.8;break;
    case 'blockDropper': bullet.life+=stage*.12;break;
    case 'crystalBloom': bullet.r+=stage*.35;break;
    case 'circuitBreaker': bullet.life+=stage*.08;break;
    case 'cometCascade': bullet.life+=stage*.08;break;
    case 'pinballPopper': bullet.r+=stage*.15;break;
  }
}
// Stage five: a pearlescent, vertically flowing energy mantle, not a ring.
function extrasDrawPearlescentAura(t){
 const w=student.w*.5+9,h=student.h*.5+7;
 const low=performanceMode;
 const pearl=(phase,light=72,alpha=1)=>{
  const hue=224+48*Math.sin(t*1.4+phase)+11*Math.sin(t*.65+phase*2);
  return `hsla(${hue}, 95%, ${light}%, ${alpha})`;
 };
 ctx.save();
 ctx.translate(student.x+student.w/2,student.y+student.h/2);
 ctx.scale(w,h);
 ctx.lineJoin='round';ctx.lineCap='round';
 // Every strand has a separate curved silhouette and tapered flame tip.
 const flame=(side,base,tip,height,width,phase,inner=false)=>{
  const wave=Math.sin(t*6+phase)*.13+Math.sin(t*3.1+phase*2)*.09;
  const top=-height*(1+.085*Math.sin(t*4.1+phase));
  const x=side*base,tx=side*(tip+wave),y=1.18;
  const s=side,ww=width;
  const grad=ctx.createLinearGradient(x,y,tx,top);
  grad.addColorStop(0,pearl(phase+.8,72,inner?.35:.14));
  grad.addColorStop(.20,pearl(phase,inner?94:58,inner?.98:.68));
  grad.addColorStop(.55,pearl(phase+1.6,inner?88:72,inner?.95:.72));
  grad.addColorStop(.79,pearl(phase+2.7,inner?97:80,inner?.88:.60));
  grad.addColorStop(1,pearl(phase+3,92,.04));
  ctx.fillStyle=grad;
  ctx.beginPath();ctx.moveTo(x-s*ww*.45,y);
  ctx.bezierCurveTo(x-s*ww*.9,.58,tx-s*ww*.9,-.18,tx-s*ww*.38,top*.64);
  ctx.quadraticCurveTo(tx-s*ww*.7,top*.85,tx,top);
  ctx.quadraticCurveTo(tx+s*ww*.24,top*.68,tx+s*ww*.64,top*.55);
  ctx.bezierCurveTo(tx+s*ww*.98,top*.27,x+s*ww*.64,.18,x+s*ww*.52,y);
  ctx.quadraticCurveTo(x,y+.19,x-s*ww*.45,y);ctx.closePath();ctx.fill();
 };
 // Diffuse pearly light; the soft field has no circular boundary.
 if(!low){
  const glow=ctx.createRadialGradient(0,-.42,.12,0,-.42,2.25);
  glow.addColorStop(0,'rgba(240,252,255,.44)');
  glow.addColorStop(.35,pearl(.4,75,.24));
  glow.addColorStop(.78,pearl(2,56,.10));
  glow.addColorStop(1,'rgba(92,134,255,0)');
  ctx.fillStyle=glow;ctx.fillRect(-2.25,-2.67,4.5,4.5);
 }
 // Tall outer tongues create a ragged, upward-streaming silhouette.
 for(const side of [-1,1]){
  const phase=side===1?2.1:.35;
  flame(side,.67,1.16,2.45,.84,phase);
  flame(side,1.05,1.93,1.60,.66,phase+1.6);
  flame(side,.31,.59,2.83,.67,phase+2.7);
  if(!low){
   flame(side,1.25,1.51,1.12,.47,phase+3.2);
   flame(side,.43,1.22,2.05,.38,phase+4.1);
  }
 }
 // Bright white-blue inner streamers layer over the violet/cyan edges.
 for(const side of [-1,1]){
  const p=side===1?3.4:1.1;
  flame(side,.62,1.01,1.91,.40,p,true);
  flame(side,.29,.44,2.28,.36,p+1.6,true);
  flame(side,1.03,1.53,1.14,.29,p+2.8,true);
 }
 // Detached, tapered energy shards drift upward without hard flashes.
 const n=low?9:23;
 for(let i=0;i<n;i++){
  const q=i*2.399963,side=i%2?1:-1;
  const progress=(t*(.53+(i%5)*.083)+i*.618034)%1;
  const x=side*(.63+(i%6)*.235+Math.sin(progress*4+q)*.17);
  const y=1.32-progress*(3.1+(i%4)*.23);
  const fade=Math.sin(progress*Math.PI),r=.038+(i%4)*.015;
  ctx.fillStyle=i%3===0?`rgba(255,255,255,${fade*.93})`:pearl(q,85,fade*.86);
  ctx.beginPath();ctx.moveTo(x,y-r*3.5);ctx.lineTo(x+r,y);ctx.lineTo(x-r*.2,y+r*1.5);ctx.lineTo(x-r,y+.02);ctx.closePath();ctx.fill();
 }
 // A few fine, bright streaks follow the vertical energy flow.
 const count=low?3:7;
 for(let i=0;i<count;i++){
  const side=i%2?1:-1,p=(t*.77+i*.314159)%1;
  const x=side*(.92+(i%3)*.31+.12*Math.sin(t*3+i));
  const y=.85-p*2.9;
  ctx.strokeStyle=pearl(i*1.7,96,Math.sin(p*Math.PI)*.85);
  ctx.lineWidth=.055;
  ctx.beginPath();ctx.moveTo(x,y+.22);ctx.quadraticCurveTo(x+side*.12,y-.02,x+side*.04,y-.32);ctx.stroke();
 }
 ctx.restore();
}

// A body-sized aura, drawn behind the sprite. Each tier adds a new silhouette.
function extrasDrawPlayerAura(){
 const stage=extrasStage(survivalWeaponKey);if(!stage||student.health<=0)return;
 if(stage>=5){extrasDrawPearlescentAura(gameTime);return;}
 const t=gameTime, color=SURVIVAL_WEAPONS[survivalWeaponKey]?.color||'#9dfaff';
 const rx=student.w*.5+9+stage*3,ry=student.h*.5+7+stage*4;
 const parseColor=(value,alpha=1)=>{
  if(typeof value!=='string')return `rgba(157,250,255,${alpha})`;
  if(value.startsWith('#')){
   let hex=value.slice(1);
   if(hex.length===3)hex=hex.split('').map(ch=>ch+ch).join('');
   if(hex.length===6){
    const r=parseInt(hex.slice(0,2),16),g=parseInt(hex.slice(2,4),16),b=parseInt(hex.slice(4,6),16);
    return `rgba(${r},${g},${b},${alpha})`;
   }
  }
  const rgb=value.match(/\d+(?:\.\d+)?/g);
  if(rgb&&rgb.length>=3)return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
  return value;
 };
 const plume=(radiusX,radiusY,spikes,stretch,jitter,phase=0,close=true,bottomLift=0)=>{
  ctx.beginPath();
  for(let i=0;i<spikes;i++){
   const pct=i/spikes;
   const angle=-Math.PI*.95+pct*Math.PI*1.9;
   const crest=Math.max(0,Math.sin((pct-.5)*Math.PI));
   const pulse=.84+Math.sin(t*4.2+pct*8+phase)*jitter;
   const flare=1+crest*stretch*pulse;
   const wobble=Math.sin(t*2.4+pct*7+phase)*radiusX*.03;
   const x=Math.cos(angle)*radiusX*flare+wobble;
   const y=Math.sin(angle)*radiusY*flare-Math.abs(Math.cos(angle))*radiusY*bottomLift*stretch;
   if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
  if(close)ctx.closePath();
 };
 const spark=(x,y,r,alpha)=>{ctx.fillStyle=parseColor(color,alpha);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
 ctx.save();ctx.translate(student.x+student.w/2,student.y+student.h/2);
 ctx.lineJoin='round';ctx.lineCap='round';
 ctx.shadowColor=color;ctx.shadowBlur=performanceMode?0:8+stage*5;
 
 const glowScale=1.38+stage*.16;
 const outerGlow=ctx.createRadialGradient(0,0,Math.max(10,rx*.24),0,0,rx*glowScale);
 outerGlow.addColorStop(0,parseColor('#ffffff',.13+stage*.035));
 outerGlow.addColorStop(.18,parseColor(color,.14+stage*.045));
 outerGlow.addColorStop(.58,parseColor(color,.06+stage*.026));
 outerGlow.addColorStop(1,parseColor(color,0));
 ctx.fillStyle=outerGlow;ctx.beginPath();ctx.ellipse(0,0,rx*(1.14+stage*.12),ry*(1.18+stage*.13),0,0,Math.PI*2);ctx.fill();
 
 ctx.fillStyle=parseColor(color,.10+stage*.045);
 plume(rx*(.96+stage*.03),ry*(1.02+stage*.04),performanceMode?10+stage*2:14+stage*3,.38+stage*.18,.045+stage*.014,.18*stage,true,.10);
 ctx.fill();
 
 ctx.strokeStyle=parseColor(color,.76+.03*stage);ctx.lineWidth=1.5+stage*.35;
 plume(rx*(.98+stage*.04),ry*(1.03+stage*.05),performanceMode?10+stage*2:14+stage*3,.45+stage*.22,.05+stage*.015,.3*stage,false,.12);
 ctx.stroke();
 
 ctx.strokeStyle='rgba(255,255,255,'+(.36+stage*.07)+')';ctx.lineWidth=1.1+stage*.18;
 plume(rx*(.72+stage*.03),ry*(.84+stage*.05),performanceMode?8+stage:10+stage*2,.18+stage*.11,.03+stage*.01,.9+stage*.27,false,.06);
 ctx.stroke();
 
 if(stage>=2){
  ctx.strokeStyle=parseColor(color,.56+.06*stage);ctx.lineWidth=1.3+stage*.16;
  for(const side of [-1,1]){
   ctx.beginPath();
   ctx.moveTo(side*rx*.42,ry*.54);
   ctx.lineTo(side*rx*(.78+stage*.08),ry*.08);
   ctx.lineTo(side*rx*(.96+stage*.1),-ry*(.3+stage*.06));
   ctx.lineTo(side*rx*(.72+stage*.07),-ry*(.62+stage*.08));
   ctx.stroke();
  }
 }
 if(stage>=3){
  ctx.strokeStyle='rgba(233,230,255,.82)';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.ellipse(0,0,rx*(1.06+stage*.045),ry*(1.1+stage*.05),0,t*1.55,t*1.55+Math.PI*(1.12+stage*.1));ctx.stroke();
 }
 if(stage>=4){
  ctx.strokeStyle='rgba(255,255,255,.88)';ctx.lineWidth=1.9;
  ctx.beginPath();
  ctx.moveTo(-rx*.46,-ry*(.78+stage*.04));ctx.lineTo(-rx*.34,-ry*(1.04+stage*.08));ctx.lineTo(-rx*.08,-ry*(1.26+stage*.1));
  ctx.lineTo(0,-ry*(1.04+stage*.08));ctx.lineTo(rx*.12,-ry*(1.34+stage*.11));ctx.lineTo(rx*.28,-ry*(1.05+stage*.08));ctx.lineTo(rx*.5,-ry*(.78+stage*.05));
  ctx.stroke();
 }
 
 const sparkCount=performanceMode?Math.min(5,stage+1):3+stage*2;
 for(let i=0;i<sparkCount;i++){
  const progress=((t*(1.1+stage*.18))+(i/sparkCount))%1;
  const side=i%2?-1:1;
  const sx=side*(rx*(.16+stage*.06)+Math.sin(progress*6+i*1.2)*rx*(.06+stage*.025));
  const sy=ry*(.82-stage*.02)-progress*ry*(1.05+stage*.3);
  const sr=(stage>=4?1.8:1.3)+(1-progress)*(.8+stage*.18);
  spark(sx,sy,sr,i%3===0?.92:.6+stage*.06-progress*.18);
 }
 

 ctx.restore();
}
function extrasDrawWeaponEvolution(key){
  const stage=extrasStage(key);if(!stage)return;
  // Additional armor plating, illuminated rails, orbiting energy cores and
  // a stage badge, drawn on top of the existing weapon without replacing it.
  const facing=student.facing<0?-1:1;
  const x=student.x+student.w/2+facing*9,y=student.y+25;
  const t=gameplayNow()/1000;
  ctx.save();ctx.translate(x,y);ctx.scale(facing,1);
  const tier=Math.min(5,stage), glow=(SURVIVAL_WEAPONS[key]?.color||'#8afaff');
  ctx.shadowColor=glow;ctx.shadowBlur=performanceMode?0:8+tier*3;
  ctx.strokeStyle=glow;ctx.lineWidth=1.6+Math.min(2,stage*.3);
  // Progressive layered upper/lower rails and modular plating.
  for(let i=0;i<tier;i++){
    const xx=2+i*6;
    ctx.beginPath();ctx.moveTo(xx,-13-i*1.4);ctx.lineTo(xx+7,-17-i*1.4);
    ctx.lineTo(xx+13,-13-i*1.4);ctx.stroke();
    ctx.beginPath();ctx.moveTo(xx,12+i*1.2);ctx.lineTo(xx+7,15+i*1.2);
    ctx.lineTo(xx+13,12+i*1.2);ctx.stroke();
  }
  // Pulsating reactor and orbiting stage-dependent energy satellites.
  ctx.fillStyle=glow;
  ctx.beginPath();ctx.arc(12,-1,3+Math.min(4,stage*.4),0,Math.PI*2);ctx.fill();
  for(let i=0;i<Math.min(5,Math.ceil(stage/2));i++){
    const angle=t*1.6+i*Math.PI*2/Math.min(5,Math.ceil(stage/2));
    ctx.beginPath();ctx.arc(15+Math.cos(angle)*(17+tier*2),Math.sin(angle)*(14+tier*2),2.3,0,Math.PI*2);ctx.fill();
  }
  ctx.shadowBlur=0;
  ctx.font='bold 9px sans-serif';ctx.textAlign='center';
  ctx.fillStyle='#ffffff';ctx.strokeStyle='#16243c';ctx.lineWidth=3;
  ctx.strokeText('STAGE '+stage,18,-25-tier*2);
  ctx.fillText('STAGE '+stage,18,-25-tier*2);
  ctx.restore();
}
// These eight arcade attacks gain held-input repeat only at the final evolution.
const STAGE5_AUTO_KEYS = new Set(['pulse','phantomSplitter','earthCannon','grenadeLauncher','fists','polarityDriver','scalesJudgment','echo']);
function extrasAutoFire(key){return key==='blockDropper' ? extrasStage(key)>=3 : STAGE5_AUTO_KEYS.has(key) && extrasStage(key)===5;}
function extrasEvolutionCooldown(seconds,key=survivalWeaponKey){
  // 25% higher frequency means dividing the interval by 1.25, not subtracting 25%.
  if(!extrasAutoFire(key))return seconds;
  if(key==='fists')return .20;
  return (key==='pulse'||key==='echo'||key==='blockDropper') ? seconds : seconds/1.25;
}
function extrasFireCooldown(seconds){
  const evolved=extrasEvolutionCooldown(seconds);
  if(!extrasModifier('survivalPerks'))return evolved;
  // Each Quick Trigger stack adds 15% to firing frequency, capped at +30%.
  return evolved/(1+.15*Math.min(extrasOwnedPerkCount('rapid'),2));
}
function extrasPerkCount(key){return extrasModifier('survivalPerks')?extrasOwnedPerkCount(key):0;}
function extrasBaseReserve(key){return key==='fists'?0:Math.max(0,chestAmmoSupply(key)-SURVIVAL_WEAPONS[key].mag);}
function extrasReserveBonus(key){return Math.ceil(extrasBaseReserve(key)*.30);}
function extrasReserveSupply(key){return extrasBaseReserve(key)+extrasReserveBonus(key)*extrasPerkCount('reserve');}
function extrasReloadTime(key,seconds){return seconds*Math.pow(.85,extrasPerkCount('reload'));}
function extrasIncomingDamage(amount){
  if(!extrasModifier('survivalPerks'))return amount;
  return amount*Math.pow(.85,runExtras.perks.filter(x=>x==='armor').length);
}
function extrasToast(message){
  const el=document.getElementById('extrasToast');if(!el)return;
  el.textContent=message;el.style.display='block';
  runExtras.toastUntil=gameTime+3;
}
function extrasChoice(type){
  if(runExtras.choice || !extrasEnabled())return;
  const options=extrasPerkOptions();
  runExtras.choice={type,options};
  const panel=document.getElementById('extrasChoice');
  panel.querySelector('h2').textContent=runExtras.perks.length>=RUN_PERK_MAX_STACKS?'ALL PERMANENT PERKS MAXED':'CHOOSE A SURVIVAL PERK';
  panel.querySelector('p').textContent='Choose with '+options.map((_,i)=>i+1).join(', ')+' or click a button';
  const holder=panel.querySelector('.extrasOptions');holder.replaceChildren();
  options.forEach((perk,i)=>{
    const b=document.createElement('button');b.type='button';
    b.textContent=(i+1)+'. '+perk.name+' ['+(perk.unlimited?'Unlimited':extrasOwnedPerkCount(perk.id)+'/'+extrasPerkStackCap(perk)+' → '+(extrasOwnedPerkCount(perk.id)+1)+'/'+extrasPerkStackCap(perk))+'] — '+perk.desc;
    b.addEventListener('click',()=>extrasPick(i));holder.appendChild(b);
  });
  panel.style.display='flex';
  // The normal simulation stays paused while a choice is visible.
}
function extrasPick(i){
  const choice=runExtras.choice;if(!choice||!choice.options[i])return;
  const perk=choice.options[i];
  if(!extrasPerkAvailable(perk))return;
  if(!perk.unlimited)runExtras.perks.push(perk.id);
  if(perk.id==='vitality'){
    student.health=survivalMaxHealth();
    student.commanderShieldTimer=Math.max(student.commanderShieldTimer||0,RUN_PERK_SHIELD_SECONDS);
  }
  if(perk.id==='maxHealth')student.health=Math.min(survivalMaxHealth(),student.health+25);
  if(perk.id==='reserve'&&!survivalModifier('infiniteAmmo'))survivalReserveAmmo+=extrasReserveBonus(survivalWeaponKey);
  if(perk.id==='fortune'){
    ankles+=20;try{saveAnkles()}catch(e){}
  }
  runExtras.choice=null;
  document.getElementById('extrasChoice').style.display='none';
  extrasToast('PERK: '+perk.name+(perk.unlimited?(perk.id==='vitality'?' — FULL HP + 5s SHIELD':' — +20 ANKLES'):' — '+extrasOwnedPerkCount(perk.id)+'/'+extrasPerkStackCap(perk)));
  updateSurvivalHud();
}
function extrasUpdate(dt){
  if(!extrasEnabled()){
    if(evolutionTestStage !== null && running && survivalModeActive()) extrasDrawUI();
    else extrasHideUI();
    return;
  }
  if(!runExtras.active || gameTime<runExtras.lastTime-1)extrasReset();
  runExtras.lastTime=gameTime;
  if(runExtras.choice){extrasDrawUI();return;}
  if(student.health<runExtras.lastHP-.001)runExtras.regenQuiet=0;
  else runExtras.regenQuiet+=dt;
  if(student.health>0 && runExtras.regenQuiet>=3 && extrasPerkCount('regen')){
    student.health=Math.min(survivalMaxHealth(),student.health+2*extrasPerkCount('regen')*dt);
  }
  runExtras.lastHP=student.health;
  if(extrasModifier('survivalPerks') && gameTime>=runExtras.nextPerk){runExtras.nextPerk+=60;extrasChoice('perk');}
  extrasDrawUI();
}
function extrasDrawUI(){
  const el=document.getElementById('extrasStatus');if(!el)return;
  if(evolutionTestStage !== null && running && survivalModeActive()){el.textContent='EVOLUTION TEST — STAGE '+evolutionTestStage+' (~~~ TO CHANGE)';el.style.display='block';return;}
  if(!runExtras.active || !extrasEnabled()){extrasHideUI();return;}
  el.style.display='block';
  const parts=[];
  if(extrasModifier('survivalPerks')){
    parts.push('NEXT PERK: '+Math.max(0,Math.ceil(runExtras.nextPerk-gameTime))+'s — '+runExtras.perks.length+'/'+RUN_PERK_MAX_STACKS+' STACKS'+(runExtras.perks.length>=RUN_PERK_MAX_STACKS?' (MAXED)':''));
    if(student.commanderShieldTimer>0)parts.push('SHIELD: '+student.commanderShieldTimer.toFixed(1)+'s');
  }
  if(extrasModifier('weaponEvolutions'))parts.push('ALL WEAPONS STAGE '+extrasStage(survivalWeaponKey)+' — '+(extrasStage(survivalWeaponKey)>=5?'MAX STAGE':'COMPLETE WAVE '+survivalWaveNumber+' TO EVOLVE'));
  el.textContent=parts.join('  |  ');
  el.style.display=parts.length?'block':'none';
  const toast=document.getElementById('extrasToast');
  if(toast && gameTime>runExtras.toastUntil)toast.style.display='none';
}
document.addEventListener('keydown',e=>{
  if(!e.isTrusted||!extrasEnabled())return;
  if(runExtras.choice && /^[123]$/.test(e.key)){e.preventDefault();e.stopImmediatePropagation();extrasPick(Number(e.key)-1);return;}

},true);
