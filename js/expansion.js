"use strict";
/* =================== MEGA EXPANSION SYSTEM =================== */
const EXPANSION_SAVE_KEY="teacherExpansion_v2";
const expansionTeacherTemplate = {...teachers[0]};
let expansionSaved={};
try{expansionSaved=JSON.parse(localStorage.getItem(EXPANSION_SAVE_KEY)||"{}")||{}}catch(e){}
const EXPANSION_SKINS={
 absoluteZero:{name:"Absolute Zero",tier:"Grand",color:"#a5eaff",trail:"#d5ffff",form:"Translucent ice crystal armor"},
 solarMonarch:{name:"Solar Monarch",tier:"Grand",color:"#ffd36c",trail:"#fff1a5",form:"Radiant solar crown"},
 glitchwalker2:{name:"Glitchwalker",tier:"Grand",color:"#42ffa1",trail:"#70ffcb",form:"Digital neon green distortion"},

 glitchwalker:{name:"Glitch Cyborg",tier:"Grand",color:"#a45cff",trail:"#d6b0ff",form:"Half-human, half-digital cyborg"},
 golden:{name:"Golden Mech",tier:"Grand",color:"#ffd65c",trail:"#fff0ac",form:"Heavy gold battle robot"},
 frostbyte:{name:"Frost Guardian",tier:"Special",color:"#9aeaff",trail:"#e5ffff",form:"Crystal-armored ice knight"},
 magma:{name:"Magma Golem",tier:"Grand",color:"#ff693b",trail:"#ffc16a",form:"Living volcanic stone creature"},
 vaporwave:{name:"Neon Skater",tier:"Special",color:"#ff80df",trail:"#7df9ff",form:"New human character in neon streetwear"},
 matrix:{name:"Void Black Hole",tier:"Special",color:"#4cff9b",trail:"#c1ff8a",form:"Floating black hole with orbiting debris"},
 hologram:{name:"Living Star",tier:"Grand",color:"#f1dcff",trail:"#e5faff",form:"Iridescent pearlescent five-pointed star"},
 retrotv:{name:"Retro TV Robot",tier:"Special",color:"#f5c47d",trail:"#ffecb8",form:"CRT television-headed robot"}
};
let expansionOwned=Array.isArray(expansionSaved.owned)?expansionSaved.owned:[];
let expansionSkin=expansionSaved.skin||"";
let expansionBestiary=expansionSaved.bestiary||{};
// Keep historical defeats when the role is renamed.
if(Object.prototype.hasOwnProperty.call(expansionBestiary,'Protector')){
 expansionBestiary.Holodome=(Number(expansionBestiary.Holodome)||0)+(Number(expansionBestiary.Protector)||0);
 delete expansionBestiary.Protector;
}
let expansionSoundtrack=expansionSaved.soundtrack||"spectrum";
// Independent background-music volume, persisted across game sessions.
let backgroundMusicVolume=(()=>{try{const n=Number(localStorage.getItem('teacherGameBackgroundMusicVolume'));return Number.isFinite(n)&&localStorage.getItem('teacherGameBackgroundMusicVolume')!==null?Math.max(0,Math.min(1,n)):1;}catch(e){return 1;}})();
function applyBackgroundMusicVolume(){
  if(typeof calmMenuAudio!=='undefined' && calmMenuAudio)calmMenuAudio.volume=backgroundMusicVolume;
  if(typeof musicGain!=='undefined' && musicGain)musicGain.gain.value=0.11*backgroundMusicVolume;
  if(typeof starlightMusicMaster!=='undefined' && starlightMusicMaster)starlightMusicMaster.gain.value=20*backgroundMusicVolume;
  const slider=document.getElementById('backgroundMusicVolumeSlider');
  const label=document.getElementById('backgroundMusicVolumeValue');
  if(slider)slider.value=String(Math.round(backgroundMusicVolume*100));
  if(label)label.textContent=Math.round(backgroundMusicVolume*100)+'%';
}
function setBackgroundMusicVolume(value){
  backgroundMusicVolume=Math.max(0,Math.min(1,Number(value)/100||0));
  try{localStorage.setItem('teacherGameBackgroundMusicVolume',String(backgroundMusicVolume));}catch(e){}
  applyBackgroundMusicVolume();
}

let expansionMode="";
let expansionOverdriveCharge=0;
let expansionSniperShots=[];
let expansionTargets=[];
let expansionReturnMapKey='pyramid';
let expansionLabSpawnSerial=0;
const EXPANSION_LAB_MAX_TEACHERS=20;
const EXPANSION_LAB_NATURAL_DUMMIES=7;
let expansionLabNaturalSpawnTimer=0;
let expansionLabAutoSpawnEnabled=true;
let expansionLabDummySpawnSerial=0;
const EXPANSION_DPS_PLATFORM=0; // Middle of the bottom Pyramid floor.
const EXPANSION_DPS_SECONDS=2;
let expansionDpsTest={events:[],total:0,best:0};

// Weapon menu categories. Repeated selections intentionally appear in each chosen category.
const WEAPON_MENU_NAMES = [
 'TIDAL BLASTER','BIG BANG','TEMPEST CANNON','TERRA LAUNCHER','GLACIER RIFLE',
 'PHANTOM SPLITTER','HELLFIRE','PULSE BLASTER',
 'PLASMA CANNON','STAR SCATTER','NEON REPEATER','ION RIFLE','COSMIC SPRAY',
 'SPIRAL SHOTGUN','NOVA CANNON','FIREBALL LAUNCHER','RPG','PIXEL BEAM',
 'GRAPHIC SNIPER','BLACKHOLE LAUNCHER','ARTEMIS','CONTROL ROCKET',
 'RAILGUN','RICOCHET BLASTER','TESLA COIL','THE WHEEL',
 'OVERDRIVE MINIGUN','BERSERKER','ECHO BLASTER','SENSU FAN',
 'HOURGLASS OF AGES',
 "BOUNTY",'THE CURSED MARIONETTE','QUANTUM CLONER','PARADOX WEAVER','KNOT TIE',
 'POLARIOUS CANNON','SCALES OF JUDGMENT','THOUSANDFOLD SCROLL',
 'EXPLODING STAR','LIGHTNING SPEAR','YIN YANG CASTER','GLITCH REMOTE','GRENADE LAUNCHER','MAGMA ERUPTOR','FIREWORK LAUNCHER',
 'PINBALL POPPER','BLOCK DROPPER','CRYSTAL BLOOM','HOLOGRAM PROJECTOR','CIRCUIT BREAKER','COMET CASCADE','ORBITAL SYMPHONY','DECK OF FATE'
];
const WEAPON_MENU_CATEGORIES = [
 ['The Elementals',[1,3,4,5,7,40,41,42,45,49]],
 ['The Sci-fi',[25,18,12,9,6,23,16,34,37,50,51]],
 ['Interstellar',[29,22,20,15,13,10,6,2,35,52]],
 ['The Retro',[28,27,24,19,17,14,8,11,43,44,46,47,48]],
 ['Relics',[30,26,21,31,32,33,36,38,39,54,53]]
];
function groupedVisibleSurvivalWeaponEntries(){
 const entries=visibleSurvivalWeaponEntries();
 const groups=WEAPON_MENU_CATEGORIES.map(([title,numbers])=>[
   title,numbers.map(number=>entries.find(([,weapon])=>weapon.name.toUpperCase()===WEAPON_MENU_NAMES[number-1])).filter(Boolean)
 ]);
 const assigned=new Set(WEAPON_MENU_CATEGORIES.flatMap(([,numbers])=>numbers.map(n=>WEAPON_MENU_NAMES[n-1])));
 const extras=entries.filter(([,weapon])=>!assigned.has(weapon.name.toUpperCase()));
 if(extras.length)groups.push(['Other Weapons',extras]);
 return groups;
}
function weaponMenuCategoryHeader(title){
 return '<h3 class="weaponCategoryHeading">'+expansionEscape(title)+'</h3>';
}
function expansionChangeLabWeaponMenu(){
 if(!running||expansionMode!=="lab")return;
 let h="<p>Switch weapons without restarting the range. Dummies keep spawning naturally.</p>";
 for(const [category,weapons] of groupedVisibleSurvivalWeaponEntries()){
   if(!weapons.length)continue;
   h+=weaponMenuCategoryHeader(category)+"<div class='expGrid'>";
   for(const [key,weapon] of weapons){
     h+="<div class='expTile'><b>"+expansionEscape(weapon.name)+"</b><br><button onclick=\"expansionSelectLabWeapon('"+key+"')\">EQUIP</button></div>";
   }
   h+="</div>";
 }
 expansionOpenPanel("CHANGE WEAPON",h);
}
function expansionSelectLabWeapon(key){
 if(!running||expansionMode!=="lab"||!SURVIVAL_WEAPONS[key]||
    (SURVIVAL_WEAPONS[key].secret && !secretSpiralUnlocked))return;
 // Old projectiles are cleared to keep the DPS tests weapon-specific.
 survivalBullets.length=0;
 clearArcadeEffects();
 equipSurvivalWeapon(key);
 expansionResetDpsTest();
 expansionClosePanel();
}
function expansionUpdateLabControls(){
 const bar=document.getElementById('weaponLabControls');
 if(!bar)return;
 const visible=running&&expansionMode==='lab';
 bar.classList.toggle('active',visible);
 const count=document.getElementById('weaponLabTeacherCount');
 if(count){const dummies=teachers.filter(t=>t.labDummy).length;
 const label='TEACHERS: '+(teachers.length-dummies)+' | DUMMIES: '+(dummies-teachers.filter(t=>t.labDpsDummy).length)+' + DPS TARGET';
 if(count.textContent!==label)count.textContent=label;}
 const spawn=document.getElementById('weaponLabSpawn');
 if(spawn)spawn.disabled=teachers.length>=EXPANSION_LAB_MAX_TEACHERS;
 const dummy=document.getElementById('weaponLabDummy');
 // Manual dummies can share a platform: they spawn at the player's feet.
 if(dummy)dummy.disabled=teachers.length>=EXPANSION_LAB_MAX_TEACHERS;
}
function expansionClearLabTeachers(){
 if(!running||expansionMode!=='lab')return;
 // Stop natural practice-dummy respawns for the rest of this lab session.
 // Manual SPAWN TEACHER / SPAWN DUMMY still work.
 expansionLabAutoSpawnEnabled=false;
 // Preserve the permanent DPS target when clearing the other practice enemies.
 const dps=teachers.find(t=>t.labDpsDummy);
 teachers.length=0;
 if(dps)teachers.push(dps);
 hunterBullets.length=0;
 expansionUpdateLabControls();
}
// All practice dummies are harmless, stationary teachers with 100 HP.
function expansionCreateLabDummy(location, natural=false){
 if(!running||expansionMode!=="lab"||teachers.length>=EXPANSION_LAB_MAX_TEACHERS)return false;
 if(!createAdditionalTeacher(survivalTeacherSerial++,{spawn:{...location}}))return false;
 const t=teachers[teachers.length-1];
 clearTeacherClassTraits(t);
 t.labDummy=true;t.labNaturalDummy=natural;t.labSpawned=true;
 t.hp=100;t.maxHp=100;
 t.x=location.x;t.y=(MAPS.lab.platforms[location.platform]?.y ?? (location.y+60))-(t.h||60);
 t.vx=0;t.vy=0;t.grounded=true;
 t.platform=location.platform;t.physicalPlatform=location.platform;
 t.targetPlatform=location.platform;
 return true;
}
// The permanent DPS dummy never loses HP. It always stands at the
// bottom-center of Pyramid and displays rolling damage from the past 2 seconds.
function expansionSpawnDpsDummy(){
 if(!running||expansionMode!=='lab'||teachers.some(t=>t.labDpsDummy))return;
 const platform=EXPANSION_DPS_PLATFORM;
 const p=MAPS.lab.platforms[platform];
 if(!p || teachers.length>=EXPANSION_LAB_MAX_TEACHERS)return;
 const location={x:p.x+p.w/2-31,y:p.y-60,platform};
 if(!expansionCreateLabDummy(location,false))return;
 const t=teachers[teachers.length-1];
 t.labDpsDummy=true;
 t.hp=1000000000;t.maxHp=1000000000;
 t.dps=true;t.dpsValue=0;t.dpsPeak=0;
}
function expansionResetDpsTest(){
 expansionDpsTest={events:[],total:0,best:0};
 const t=teachers.find(t=>t.labDpsDummy);
 if(t){t.dpsValue=0;t.dpsPeak=0;}
}
// Sliding two-second window, not a one-off test or a popup.
function expansionUpdateRollingDps(){
 const test=expansionDpsTest;
 const cutoff=gameTime-EXPANSION_DPS_SECONDS;
 while(test.events.length && test.events[0].at<cutoff) test.events.shift();
 test.total=test.events.reduce((sum,hit)=>sum+hit.damage,0);
 test.best=Math.max(test.best,test.total);
 const t=teachers.find(t=>t.labDpsDummy);
 if(t){t.dpsValue=test.total;t.dpsPeak=test.best;}
}
// A stable, numbered target station is the exact center of each lab platform.
// The 62x60 dummy stands on the platform with its feet touching the top.
function expansionLabDummyLocations(){
 return MAPS.lab.platforms.map((p,platform)=>({
   x:p.x+p.w/2-31, y:p.y-60, platform
 }));
}
function expansionLabAvailableDummyLocation(){
 const locations=expansionLabDummyLocations();
 // Each raised Pyramid platform has exactly one central practice station.
 // Floor (platform 0) is exclusively reserved for the permanent DPS dummy.
 const order=locations.map((_,i)=>i).filter(i=>i!==EXPANSION_DPS_PLATFORM);
 const start=expansionLabDummySpawnSerial++%order.length;
 for(let i=0;i<order.length;i++){
   const location=locations[order[(start+i)%order.length]];
   if(!teachers.some(t=>t.labDummy&&t.platform===location.platform))
     return location;
 }
 return null;
}
function expansionSpawnLabDummy(){
 if(!running||expansionMode!=='lab'||teachers.length>=EXPANSION_LAB_MAX_TEACHERS)return;
 // SPAWN DUMMY uses the student's CURRENT position, not the next free
 // platform station. Match centers horizontally and align both feet.
 const centerX=student.x+student.w/2;
 const feetY=student.y+student.h;
 const platforms=MAPS.lab.platforms;
 let platform=(student.grounded&&student.platform>=0&&student.platform<platforms.length)
   ?student.platform:-1;
 if(platform<0){
   // If clicked while jumping, associate the dummy with the nearest platform
   // underneath the player, without changing the exact spawn coordinates.
   let bestDistance=Infinity;
   for(let i=0;i<platforms.length;i++){
     const p=platforms[i];
     if(centerX<p.x||centerX>p.x+p.w||p.y<feetY-2)continue;
     const distance=p.y-feetY;
     if(distance<bestDistance){bestDistance=distance;platform=i;}
   }
   if(platform<0)platform=Math.max(0,student.platformLastLanded||0);
 }
 expansionCreateLabDummy({x:centerX-31,y:feetY-60,platform},false);
 expansionUpdateLabControls();
}
function expansionSpawnNaturalLabDummy(){
 if(!expansionLabAutoSpawnEnabled||!running||expansionMode!=='lab'||teachers.length>=EXPANSION_LAB_MAX_TEACHERS)
   return false;
 const location=expansionLabAvailableDummyLocation();
 return location?expansionCreateLabDummy(location,true):false;
}
function expansionSpawnLabTeacher(){
 if(!running||expansionMode!=='lab'||teachers.length>=EXPANSION_LAB_MAX_TEACHERS)return;
 const locations=MAPS.lab.platforms.slice(1).map((p,i)=>({
   x:p.x+p.w/2-31,
   y:p.y-60,
   platform:i+1
 }));
 const location=locations[expansionLabSpawnSerial%locations.length];
 expansionLabSpawnSerial++;
 if(createAdditionalTeacher(survivalTeacherSerial++,{spawn:{...location}})){
   const t=teachers[teachers.length-1];
   // Standard 100 HP moving teacher, with no random Survival role.
   clearTeacherClassTraits(t);
   t.hp=100;t.maxHp=100;t.labSpawned=true;
   t.x=location.x;t.y=MAPS.lab.platforms[location.platform].y-(t.h||60);
   t.vy=0;t.grounded=true;
   t.platform=location.platform;t.physicalPlatform=location.platform;
   t.targetPlatform=location.platform;
 }
 expansionUpdateLabControls();
}

let expansionRun={shots:0,hits:0,damage:0,kills:0,combo:0,maxCombo:0,killsByType:{},weaponShots:{},weaponKills:{},start:0};
let expansionClassicStartStats={jumps:0,dashes:0,jumpPads:0,anklebreaks:0};
let expansionLastKillAt=-100;
let expansionSoundTimer=null;
let expansionSoundStep=0;
let expansionSoundContext=null;
let expansionSaveClock=0;
let expansionSkinParticles=[];
function expansionSave(){
 if(expansionMode==='lab')return;
 try{localStorage.setItem(EXPANSION_SAVE_KEY,JSON.stringify({owned:expansionOwned,skin:expansionSkin,
 bestiary:expansionBestiary,soundtrack:expansionSoundtrack}))}catch(e){}
}
function expansionEscape(t){return String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function expansionOpenPanel(title,body){
 document.getElementById("expPanelTitle").textContent=title;
 document.getElementById("expPanelBody").innerHTML=body;
 document.getElementById("expPanel").classList.add("open");
}
function expansionClosePanel(){document.getElementById("expPanel").classList.remove("open");}
function expansionDrawSkin(){
 // All eight skins are complete, animated 30x50 pixel-art characters.
 // The artwork faces right by default and mirrors with player movement.
 const key=expansionSkin;
 if(!key||!EXPANSION_SKINS[key])return;
 const x=student.x,y=student.y;
 const time=(starlightRenderNowMs||gameplayNow())*.001;
 const bob=Math.sin(time*4)*1.2;
 ctx.save();
 ctx.translate(x+(student.facing<0?student.w:0),y);
 if(student.facing<0)ctx.scale(-1,1);
  const shirtTint=(color,top,bottom)=>{
    if(!renderingPlayerTwo || top<17 || bottom>40 ||
       typeof color!=='string' || !/^#[0-9a-f]{6}$/i.test(color)) return color;
    const red=parseInt(color.slice(1,3),16),green=parseInt(color.slice(3,5),16),blue=parseInt(color.slice(5,7),16);
    const brightness=(red*.3+green*.59+blue*.11)/255;
    return `rgb(${Math.round(115+125*brightness)},${Math.round(35+75*brightness)},${Math.round(100+130*brightness)})`;
  };
 const R=(px,py,w,h,c)=>{ctx.fillStyle=shirtTint(c,py,py+h);ctx.fillRect(px,py,w,h);};
 const P=(pts,c)=>{ctx.fillStyle=shirtTint(c,Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[1])));ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();ctx.fill();};
 const C=(cx,cy,r,c)=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();};
 const L=(pts,c,w=2)=>{ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.stroke();};
 const S=(cx,cy,outer,inner,n,c,rot=-Math.PI/2)=>{const pts=[];for(let i=0;i<n*2;i++){const a=rot+i*Math.PI/n;const r=i%2?inner:outer;pts.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r]);}P(pts,c);};
 const glow=(c,blur=9)=>{ctx.shadowColor=c;ctx.shadowBlur=blur;};
 switch(key){

 case 'absoluteZero': {
   R(7,37,7,11,'#5598c3');R(19,37,7,11,'#76b7e2');
   P([[3,18],[15,13],[28,18],[27,39],[5,39]],'#73cce9');
   P([[2,18],[8,11],[12,22],[5,31]],'#d6ffff');
   P([[28,17],[24,10],[20,23],[28,31]],'#a7efff');
   P([[5,4],[16,-4],[27,4],[26,17],[6,17]],'#9be8ff');
   R(10,9,5,2,'#244a84');R(19,9,5,2,'#244a84');
   for(let i=0;i<4;i++){let a=time+i*1.57;C(16+Math.cos(a)*21,23+Math.sin(a)*19,2,'#eaffff');}
   break;
 }
 case 'solarMonarch': {
   glow('#ffce55',13);C(16,23,19,'#f5a825');ctx.shadowBlur=0;
   R(7,36,7,12,'#b77520');R(19,36,7,12,'#b77520');
   P([[3,17],[27,17],[28,38],[4,38]],'#f5cb69');
   R(10,21,12,13,'#fff2b6');C(16,26,5,'#ff9c23');
   R(7,4,19,13,'#ffe6a1');R(10,9,4,2,'#8d521d');R(20,9,4,2,'#8d521d');
   P([[5,5],[8,-7],[14,0],[17,-11],[21,0],[27,-7],[29,5]],'#ffcf3c');
   C(17,-5,2,'#fff8d3');
   break;
 }
 case 'glitchwalker2': {
   R(7,37,7,11,'#132a2a');R(19,37,7,11,'#13483b');
   P([[4,17],[27,17],[26,39],[5,39]],'#173a35');
   R(8,20,16,15,'#26bc76');R(13,21,6,13,'#092a29');
   P([[5,6],[11,-2],[24,1],[28,14],[23,19],[6,18]],'#12372e');
   R(8,9,6,3,'#72ffbe');R(18,9,6,3,'#72ffbe');
   let glitch=Math.floor(time*12)%3;
   glow('#45ff99',9);R(-2+glitch,24,11,2,'#7cffae');
   R(19-glitch,30,13,2,'#c7ffdf');ctx.shadowBlur=0;
   break;
 }
 case 'glitchwalker':{
  // Entirely different cyborg silhouette: mechanical leg, hood and half-mask.
  const glitch=Math.floor(time*9)%4===0?2:0;
  R(4,38,8,9,'#24213e');R(18,37,8,10,'#272b4e');
  R(2,45,12,4,'#7d50df');R(18,45,12,4,'#33eaff');
  P([[5,15],[23,14],[28,23],[25,38],[4,38],[1,26]],'#2d234d');
  R(3,18,6,18,'#7442c4');R(22,18,7,18,'#263a5a');
  R(7,18,17,18,'#563b93');R(16,19,7,16,'#153d5c');
  R(9,23,5,2,'#d69fff');R(18,24,4,3,'#30eaff');
  P([[3,5],[8,-1],[24,0],[29,8],[26,19],[5,19]],'#372452');
  R(6,5,18,12,'#ae8fba');R(16,5,8,12,'#25324e');
  R(9,10,4,2,'#1b1332');R(18,10,6,3,'#5ffbff');
  R(3,3,6,5,'#6135a7');R(21,0,5,6,'#8a54df');
  glow('#8f50ff',8);R(-4+glitch,23,9,2,'#e08cff');R(22-glitch,31,12,2,'#50f7ff');
  R(10,4+glitch,3,2,'#b35fff');ctx.shadowBlur=0;
  break;
 }
 case 'golden':{
  // Oversized mech shoulders, antenna, reinforced torso and hydraulic legs.
  R(7,35,7,11,'#66522a');R(18,35,7,11,'#66522a');
  R(4,44,12,5,'#ffe38a');R(17,44,12,5,'#ffe38a');
  R(0,17,8,17,'#b6852d');R(23,17,8,17,'#b6852d');
  R(-3,14,12,12,'#e8ad35');R(21,14,12,12,'#e8ad35');
  R(2,17,7,4,'#fff4b6');R(23,17,7,4,'#fff4b6');
  R(6,15,20,23,'#936b28');R(8,17,16,17,'#ffce56');
  R(11,20,10,9,'#493c3b');glow('#7dfaff',8);C(16,24,4,'#8bffff');ctx.shadowBlur=0;
  R(6,4,20,13,'#f7c64a');R(8,6,16,9,'#342d33');
  R(10,9,12,3,'#7df8ff');R(12,-3,7,8,'#a98030');C(15,-3,3,'#ffeeb5');
  R(2,27,5,8,'#e5b34c');R(25,27,5,8,'#e5b34c');
  R(9,34,14,3,'#fff0ac');
  break;
 }
 case 'frostbyte':{
  // Sharp crystalline guardian: pointed helmet, ice pauldrons and cloak.
  P([[9,37],[14,37],[12,49],[2,49]],'#a6eaff');
  P([[18,37],[24,37],[30,49],[19,49]],'#6fc9f5');
  P([[5,19],[16,13],[27,19],[24,42],[8,42]],'#256b98');
  P([[5,19],[0,12],[9,14],[14,22]],'#a4edff');
  P([[27,19],[32,12],[23,14],[19,22]],'#c6f9ff');
  P([[11,21],[16,17],[21,21],[25,35],[16,39],[7,35]],'#86d8fa');
  P([[16,23],[20,29],[16,35],[12,29]],'#ecffff');
  P([[7,4],[16,-4],[25,4],[24,16],[8,16]],'#d6fbff');
  P([[11,7],[16,1],[21,7],[20,14],[12,14]],'#3b88b9');
  glow('#a5f8ff',8);R(11,10,4,2,'#eaffff');R(18,10,4,2,'#eaffff');ctx.shadowBlur=0;
  P([[4,38],[0,47],[10,43]],'#6ebbe4');P([[28,38],[32,47],[21,43]],'#6ebbe4');
  break;
 }
 case 'magma':{
  // Massive stone golem with bright lava seams; not human-shaped clothing.
  R(5,36,11,12,'#352c32');R(19,36,10,12,'#302a30');
  R(2,44,14,5,'#4c3b37');R(17,44,15,5,'#4c3b37');
  P([[5,17],[12,12],[26,16],[30,29],[24,40],[8,40],[2,29]],'#3c3033');
  P([[-3,18],[5,14],[10,22],[7,34],[-1,32]],'#4c3530');
  P([[25,18],[32,15],[35,30],[27,35],[22,24]],'#4c3530');
  P([[7,5],[14,-2],[23,2],[29,11],[25,18],[8,17],[3,11]],'#51403b');
  glow('#ff632b',9);L([[6,9],[12,13],[16,8],[23,13]],'#ff7c35',2.6);
  L([[8,25],[14,21],[17,30],[23,26],[27,34]],'#ff8e35',3);
  L([[9,40],[13,44],[17,39]],'#ff672c',2);
  R(10,10,5,3,'#ffeb7c');R(20,10,5,3,'#ffeb7c');ctx.shadowBlur=0;
  P([[14,-2],[19,-7],[23,1]],'#ff8b3e');
  break;
 }
 case 'vaporwave':{
  // A genuinely different human: big hairstyle, shades, oversized hoodie.
  R(5,36,9,10,'#2b3b72');R(18,36,9,10,'#242a55');
  R(2,44,13,5,'#61ffff');R(17,44,13,5,'#ff80d9');
  R(2,16,27,22,'#e95bb6');R(6,20,19,15,'#743eaf');
  R(-2,19,8,17,'#ff83d5');R(26,19,7,17,'#ff83d5');
  R(10,31,12,3,'#54edff');
  R(6,4,21,16,'#d59b7c');
  P([[4,6],[6,0],[13,-4],[23,-2],[28,4],[25,9],[18,5],[12,9],[5,10]],'#36d9e7');
  R(6,9,21,6,'#392a63');R(8,10,8,4,'#ff9ddd');R(18,10,7,4,'#83ffff');
  R(14,17,6,2,'#80405e');
  R(0,24,6,6,'#6ff7fa');
  break;
 }
 case 'matrix':{
  // A floating black hole: accretion disk, singularity, orbiting fragments.
  ctx.translate(0,bob);
  glow('#63f5ad',13);
  C(16,23,17,'#24694f');C(16,23,14,'#4dffa9');ctx.shadowBlur=0;
  C(16,23,12,'#03080e');C(15,22,8,'#000208');
  ctx.save();ctx.translate(16,23);ctx.rotate(-.35+Math.sin(time)*.08);
  ctx.strokeStyle='#c8ff8e';ctx.lineWidth=3;
  ctx.beginPath();ctx.ellipse(0,0,21,7,0,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='#60ffc2';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.ellipse(0,0,23,9,0,.15,Math.PI*1.15);ctx.stroke();ctx.restore();
  const a=time*1.8;
  C(16+Math.cos(a)*21,23+Math.sin(a)*12,2.5,'#e7ff9b');
  C(16+Math.cos(a+2.5)*20,23+Math.sin(a+2.5)*11,2,'#9effe5');
  P([[5,42],[10,39],[12,45],[7,47]],'#75e6a8');
  P([[23,43],[28,40],[30,46],[24,47]],'#5cffa9');
  break;
 }
 case 'hologram':{
   // Living Star: a luminous iridescent pearl, with no mouth or smile.
   // The shifting rainbow reflections are clipped to the star silhouette.
   ctx.translate(0,bob);
   const shimmer=Math.sin(time*1.9)*.5+.5;
   // The entire Living Star slowly cycles through pastel pearl hues.
   // The color stops drift independently, so the rainbow moves across the
   // star instead of just changing its overall tint.
   const pearlPhase=time*.65;
   const pearlHue=(phase)=>((195+85*Math.sin(pearlPhase+phase)+360)%360);
   const pearlColor=(phase,light=85,saturation=69)=>
     `hsl(${pearlHue(phase).toFixed(1)},${saturation}%,${light}%)`;
   const hueDrift=Math.sin(time*.95)*15;
   const starPath=(cx,cy,outer,inner)=>{
     ctx.beginPath();
     for(let i=0;i<10;i++){
       const a=-Math.PI/2+i*Math.PI/5;
       const r=i%2?inner:outer;
       const px=cx+Math.cos(a)*r,py=cy+Math.sin(a)*r;
       if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
     }
     ctx.closePath();
   };
   // Outer pearl-blue halo and a delicate silvery rim.
   ctx.save();
   ctx.shadowColor=pearlColor(0,79,78);ctx.shadowBlur=16+shimmer*8;
   starPath(16,24,23,11);
   ctx.fillStyle=pearlColor(1.2,86,76);ctx.fill();
   ctx.shadowBlur=0;
   ctx.strokeStyle='rgba(255,255,255,.92)';ctx.lineWidth=1.5;ctx.stroke();
   ctx.restore();
   ctx.save();
   starPath(16,24,20.5,9.9);ctx.clip();
   const pearl=ctx.createLinearGradient(-8+hueDrift,4,41-hueDrift,48);
   pearl.addColorStop(0,pearlColor(0,84,78));
   pearl.addColorStop(.18,pearlColor(1.25,89,68));
   pearl.addColorStop(.37,'rgba(255,255,255,.97)');
   pearl.addColorStop(.54,pearlColor(2.65,81,76));
   pearl.addColorStop(.74,pearlColor(4.0,88,70));
   pearl.addColorStop(1,pearlColor(5.25,83,74));
   ctx.fillStyle=pearl;ctx.fillRect(-10,-8,54,65);
   // A soft drifting rainbow reflection makes the star look like polished pearl.
   const glintX=1+Math.sin(time*1.35)*12;
   const sheen=ctx.createLinearGradient(glintX-13,0,glintX+21,43);
   sheen.addColorStop(0,'rgba(255,255,255,0)');
   sheen.addColorStop(.45,'rgba(255,255,255,0)');
   sheen.addColorStop(.57,'rgba(255,255,255,.72)');
   sheen.addColorStop(.68,pearlColor(3.1,86,77));
   sheen.addColorStop(1,'rgba(255,255,255,0)');
   ctx.fillStyle=sheen;ctx.fillRect(-10,-8,54,65);
   const highlight=ctx.createRadialGradient(10,15,1,15,25,24);
   highlight.addColorStop(0,'rgba(255,255,255,.66)');
   highlight.addColorStop(.48,'rgba(255,255,255,.08)');
   highlight.addColorStop(1,'rgba(255,255,255,0)');
   ctx.fillStyle=highlight;ctx.fillRect(-10,-8,54,65);
   ctx.restore();
   // Simple solid-black eyes, with no mouth or smile.
   C(12,22,2.1,'#09080f');C(20,22,2.1,'#09080f');
   S(2,8,4,2,5,pearlColor(.3,82,82),time*.4);
   S(31,6,3.4,1.7,5,pearlColor(2,84,81),-time*.5);
   S(29,44,3,1.3,5,pearlColor(3.9,83,79),time*.6);
   S(-2,32,2.3,1.1,5,pearlColor(5.4,88,75),-time*.7);
   break;
  }
 case 'retrotv':{
  // CRT head replaces human head; robotic torso, arms and antenna.
  R(6,35,8,11,'#71615e');R(19,35,8,11,'#71615e');
  R(4,44,12,5,'#d9a772');R(18,44,12,5,'#d9a772');
  R(3,18,26,19,'#766d72');R(7,20,18,14,'#d1a974');
  R(-2,20,7,14,'#b39a7c');R(28,20,7,14,'#b39a7c');
  R(12,24,9,6,'#383b4a');C(16,27,2,'#7affc6');
  L([[13,4],[8,-4]],'#d6c3a2',2);L([[20,4],[26,-4]],'#d6c3a2',2);
  C(8,-4,2,'#ff96a9');C(26,-4,2,'#8ef7ff');
  R(1,2,31,19,'#655b66');R(4,5,25,13,'#b4eee4');
  R(6,7,21,9,'#2a5364');R(9,10,4,3,'#bafff1');R(20,10,4,3,'#bafff1');
  R(12,15,10,1,'#80c4ca');R(27,17,3,2,'#f5cc7e');
  R(3,20,27,2,'#dfc7a0');
  break;
 }
 }
 // Extra Grand-skin cosmetics are intentionally disabled in Performance Mode.
 // All visual-only effects stay inside the character drawing context.
 if (!performanceMode && ['absoluteZero','solarMonarch','glitchwalker2'].includes(key)) {
   const palettes={
     absoluteZero:['#c5ffff','#65caff','#dffaff'],
     solarMonarch:['#ffe58b','#ff8a2b','#fff8cf'],
     glitchwalker2:['#3dff9d','#bbffdf','#00b67a']
   };
   const colors=palettes[key];
   ctx.save();
   ctx.globalCompositeOperation='lighter';
   const pulse=.5+.5*Math.sin(time*3);
   ctx.strokeStyle=colors[0];ctx.lineWidth=1.2;
   ctx.shadowColor=colors[1];ctx.shadowBlur=9+8*pulse;
   // Pulsating energy ring, with a different movement pattern per skin.
   ctx.beginPath();ctx.ellipse(16,24,23+3*pulse,30+2*pulse,
      0,0,Math.PI*2);ctx.stroke();
   const count=key==='glitchwalker2'?8:12;
   for(let i=0;i<count;i++) {
     const phase=i*Math.PI*2/count;
     const speed=key==='absoluteZero'?-1.4:key==='solarMonarch'?2.2:1.65;
     const angle=phase+time*speed;
     const r=22+5*Math.sin(time*2+i);
     const px=16+Math.cos(angle)*r;
     const py=23+Math.sin(angle)*(27+3*Math.cos(time+i));
     const size=1.3+(i%3)*.55;
     ctx.fillStyle=colors[i%3];
     if(key==='absoluteZero') {
       // Jagged ice splinters.
       ctx.beginPath();ctx.moveTo(px,py-size*2.2);
       ctx.lineTo(px+size,py);ctx.lineTo(px,py+size*2.2);
       ctx.lineTo(px-size,py);ctx.closePath();ctx.fill();
     } else if(key==='glitchwalker2') {
       // Broken digital fragments and horizontal glitch scanlines.
       ctx.fillRect(Math.round(px),Math.round(py),size*2.5,1.6);
       if(i%2===0)ctx.fillRect(Math.round(px-3),Math.round(py+4),size*3,1);
     } else if(key==='solarMonarch') {
       // Rotating solar sparks with short comet streaks.
       ctx.beginPath();ctx.moveTo(px,py);
       ctx.lineTo(px-Math.cos(angle)*size*4,py-Math.sin(angle)*size*4);
       ctx.strokeStyle=colors[i%3];ctx.lineWidth=1.6;ctx.stroke();
     } else {
       // Violet stardust drifting around a black-hole halo.
       ctx.beginPath();ctx.arc(px,py,size,0,Math.PI*2);ctx.fill();
     }
   }
if(key==='solarMonarch') {
     for(let i=0;i<8;i++){
       let angle=time*.5+i*Math.PI/4;
       ctx.strokeStyle=i%2?'#ff9d28':'#fff1a5';ctx.lineWidth=2;
       ctx.beginPath();ctx.moveTo(16+Math.cos(angle)*29,24+Math.sin(angle)*31);
       ctx.lineTo(16+Math.cos(angle)*36,24+Math.sin(angle)*39);ctx.stroke();
     }
   } else if(key==='glitchwalker2') {
     const scan=Math.floor(time*13)%5;
     ctx.fillStyle='rgba(68,255,154,.5)';
     ctx.fillRect(-4+(scan%3)*3,8+scan*8,38,1.3);
   }
   ctx.restore();
 }
 ctx.restore();
}

function expansionDrawSkinTrail(){
 if(!expansionSkin||!running||bossPlayerInvisible(1))return;
 const skin=EXPANSION_SKINS[expansionSkin];if(!skin)return;
 if(Math.random()<.33 && expansionSkinParticles.length<28){
   // Each Living Star sparkle inherits the current pearlescent color.
   const color=expansionSkin==='hologram'
     ? `hsl(${(195+85*Math.sin(gameplayNow()*.00065+Math.random()*5)).toFixed(1)},82%,85%)`
     : skin.trail;
   expansionSkinParticles.push({x:student.x+student.w/2,y:student.y+student.h*.65,
     vx:(Math.random()-.5)*55-student.vx*.12,vy:(Math.random()-.5)*35,life:.6,color});
 }
}
function expansionOpenBestiary(){
 const types=[
  {name:'Normal',chance:'50%',desc:'Standard chaser; 100 HP'},
  {name:'Runner',chance:'4⅙%',desc:'Retreats and heals; 100 HP'},
  {name:'Chipper',chance:'4⅙%',desc:'Retreats after contact; 100 HP'},
  {name:'Tank',chance:'4⅙%',desc:'Slow, 300 HP, strong knockback'},
  {name:'Scout',chance:'4⅙%',desc:'Fast, 50 HP, dodges'},
  {name:'Hunter',chance:'4⅙%',desc:'Shoots while fleeing; 50 HP.'},
  {name:'Teleporter',chance:'4⅙%',desc:'Teleports to retreat; 100 HP'},
  {name:'Commander',chance:'1 per wave',desc:'Mid-wave special; 1000 HP. Spawns at 25 × wave number kills, separately from random spawns'},
  {name:'Shield',chance:'4⅙%',desc:'1000 shield HP (breakable by frontal damage), plus 180 body HP. Cannot damage the player. Turns every 2 seconds; back attacks bypass the shield'},
  {name:'Splitter',chance:'4⅙%',desc:'Splits into two Mini teachers; 110 HP'},
  {name:'Holodome',chance:'4⅙% when none alive; otherwise 0%',desc:'250 HP; normal movement speed; nearby allies within 250 px cannot fall below 1 HP; Holodome can be defeated. Maximum one living Holodome across both players.'},
  {name:'Voidghost',chance:'4⅙%',desc:'125 HP; floats through platforms at 45% speed, evades projectiles at 67.5% speed, and deals 70% contact damage'},
  {name:'Speedster',chance:'4⅙%',desc:'200 HP; gains speed as health drops, up to 3x normal speed'},
  {name:'Dodger',chance:'4⅙%',desc:'100 HP; actively chases the player and uses Hunter-style evasive jumps and sidesteps. Resumes pursuit as soon as the route is clear. No damage immunity'},
  {name:'Mini',chance:'From Splitters',desc:'Fast split child; 40 HP. Up to 2 per defeated Splitter when space permits'}
 ];
 let h='<p>Survival Mode spawn chances per normal teacher roll. Rates do not change with time. While a Holodome is alive, the other 11 special roles share the 50% special chance equally. '
   +'Commander and Mini are special spawns, not part of the 100% random distribution.</p>'
   +'<div class="expGrid">';
 for(const t of types){
  h+='<div class="expTile"><b>'+t.name+'</b><p>'+t.desc+'</p>'+
    '<p><b>Spawn rate: '+t.chance+'</b></p>Defeated: '+(expansionBestiary[t.name]||0)+'</div>';
 }
 h+='</div><p>All-Runner and all-Chipper cheats override these chances. '
   +'The Commander is guaranteed once per wave when its spawn conditions are met.</p>';
 expansionOpenPanel('TEACHER BESTIARY',h);
}
function expansionOpenLab(){
 let h='<p><b>CONTROLS:</b> A/D or ←/→ move · W/↑ jump · Space/F/J/S/↓ shoot · R reload · Left/Right Shift dash (6s) · click/tap arena to aim and shoot · ESC to exit to menu.</p><p>Test weapons on the PYRAMID map! Seven 100 HP practice dummies stand in the middle of the seven raised platforms. A permanent GOLD DPS DUMMY is at the bottom center. The gold dummy displays damage over the last 2 seconds divided by 2. Other dummies show health bars. SPAWN DUMMY places a target at your position; SPAWN TEACHER adds a moving enemy; CHANGE WEAPON switches instantly. Artemis/Bow: press once to charge, then again to release. All seven concept weapons deal damage in their effect zones; use FIRE again to trigger their second-stage abilities.</p>';
 for(const [category,weapons] of groupedVisibleSurvivalWeaponEntries()) {
  if(!weapons.length)continue;
  h+=weaponMenuCategoryHeader(category)+'<div class="expGrid">';
  for(const [k,w] of weapons) {
  const stat = formatGameStat;
  const damage = w.beam ? w.damagePerSecond : w.damage;
  h+='<div class="expTile"><b>'+w.name+'</b>'+
    '<p>DAMAGE: '+stat(damage)+(w.beam?' / sec':'')+
    ' · FIRE INTERVAL: '+stat(w.cooldown)+'s'+
    ' · RELOAD: '+(w.noReload?'NONE':stat(w.reload)+'s')+
    ' · MAGAZINE: '+w.mag+(Number.isFinite(w.criticalChance)?' · CRIT: '+Math.round(w.criticalChance*100)+'% → '+Math.round((w.minCriticalChance??w.criticalChance)*100)+'% by shot '+(w.critDecayShots||1)+' for '+w.criticalDamage+' DMG · WAITS 2s, THEN RECOVERS OVER 3s':'')+'</p>'+
    '<button onclick="expansionLaunch(\'lab\',\''+k+'\')">TEST</button></div>';
 }
  h+='</div>';
 }
 expansionOpenPanel('WEAPON TESTING LAB',h);
}
function expansionLaunch(mode,weapon='pulse'){
 if (!SURVIVAL_WEAPONS[weapon] ||
     (SURVIVAL_WEAPONS[weapon].secret && !secretSpiralUnlocked)) return;
 expansionClosePanel();
 if(currentMapKey!=='lab')expansionReturnMapKey=currentMapKey;
 expansionMode=mode;
 // Set the map before startGame() so its normal map load and reset use it.
 if(mode!=='lab')return;
 loadMap('lab'); // Force Pyramid geometry, not the previous map's cached platforms.
 currentGameMode='survival';
 startGame();
 survivalWeaponChests.length=0;
 if(mode==='lab'){
   equipSurvivalWeapon(weapon);
   teachers.length=0; // No automatic teacher until SPAWN TEACHER is pressed.
   expansionLabSpawnSerial=0;
   // Weapon lab uses 100 HP teacher dummies, not circular targets.
   expansionTargets=[];
   expansionLabNaturalSpawnTimer=1.6;
   expansionLabAutoSpawnEnabled=true; // New lab visit starts with its usual practice dummies.
   expansionLabDummySpawnSerial=0;
   expansionResetDpsTest();
   expansionSpawnDpsDummy();
   for(let i=0;i<EXPANSION_LAB_NATURAL_DUMMIES;i++){
     expansionSpawnNaturalLabDummy();
   }
 }
 expansionUpdateLabControls();
}
function expansionResetRun(){
 bowChargeStartedAt=-1;
 expansionRun={shots:0,hits:0,damage:0,kills:0,combo:0,maxCombo:0,killsByType:{},weaponShots:{},weaponKills:{},start:gameplayNow()};
 // Snapshot lifetime counters to report only actions from this run in Classic.
 expansionClassicStartStats={jumps:playerStats.jumps||0,dashes:playerStats.dashes||0,
   jumpPads:playerStats.jumpPads||0,anklebreaks:playerStats.anklebreaks||0};
 const previousReport=document.getElementById('expRunReport');
 if(previousReport)previousReport.textContent='';
 expansionSniperShots.length=0;expansionSkinParticles.length=0;expansionOverdriveCharge=0;
 expansionLastKillAt=-100;
}
function expansionShotFired(k){
 if(expansionMode==='lab')return;
 expansionRun.shots++;expansionRun.weaponShots[k]=(expansionRun.weaponShots[k]||0)+1;

}
function expansionDamageTracked(target,amount,weaponKey){
 if(expansionMode==='lab'||!weaponKey)return;
 const applied=Math.min(Math.max(0,target.hp||0),amount);
 expansionRun.hits++;expansionRun.damage+=applied;

}
function expansionTeacherType(t){
 return t.commander?'Commander':t.shield?'Shield':t.splitter?'Splitter':t.speedster?'Speedster':
 t.splitChild?'Mini':t.runner?'Runner':t.chipper?'Chipper':t.tank?'Tank':
 t.scout?'Scout':t.hunter?'Hunter':t.teleporter?'Teleporter':
 t.protector?'Holodome':t.phantomTeacher?'Voidghost':t.dodger?'Dodger':'Normal';
}
function expansionTeacherDefeated(t){
 if(expansionMode==='lab')return;
 const type=expansionTeacherType(t);expansionBestiary[type]=(expansionBestiary[type]||0)+1;
 expansionRun.kills++;expansionRun.killsByType[type]=(expansionRun.killsByType[type]||0)+1;
 const k=t.lastDamageWeaponKey||'pulse';

 expansionRun.weaponKills[k]=(expansionRun.weaponKills[k]||0)+1;
 if(gameTime-expansionLastKillAt<3)expansionRun.combo++;else expansionRun.combo=1;
 expansionLastKillAt=gameTime;
 expansionRun.maxCombo=Math.max(expansionRun.maxCombo,expansionRun.combo);
 if(expansionRun.combo>=2)expansionSoundCue('combo',Math.min(8,expansionRun.combo));
 expansionSoundCue('kill',k);

}
// A Tesla bolt stays alive after hitting a teacher and slowly flies toward the
// nearest OTHER living teacher regardless of distance. No fixed bounce limit:
// it stops only when there is no next teacher, a hop misses, or it leaves the screen.
function expansionTeslaRicochet(primary, bullet) {
  const weapon = SURVIVAL_WEAPONS.tesla;
  const chainSpeed=weapon.chainSpeed*(1+extrasStage('tesla')*.12);
  const x = primary.x + primary.w / 2;
  const y = primary.y + primary.h / 2;
  let nearest = null;
  let nearestDistanceSquared = Infinity; // Rebound to the nearest living target at any distance.
  for (const target of teachers) {
    if (target === primary || target.hp <= 0) continue;
    const dx = target.x + target.w / 2 - x;
    const dy = target.y + target.h / 2 - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < nearestDistanceSquared) {
      nearestDistanceSquared = d2;
      nearest = target;
    }
  }
  if (!nearest) return false;
  const dx = nearest.x + nearest.w / 2 - x;
  const dy = nearest.y + nearest.h / 2 - y;
  const length = Math.hypot(dx, dy) || 1;
  bullet.x = x;
  bullet.y = y;
  bullet.vx = dx / length * chainSpeed;
  bullet.vy = dy / length * chainSpeed;
  bullet.teslaLastHit = primary;
  bullet.teslaHopTimer = 0;
  // Allow enough flight time to reach any target, however far away.
  bullet.life = (length + 75) / chainSpeed;
  bullet.damage = Math.max(weapon.chainMinDamage, bullet.damage * (weapon.chainDamageMultiplier+.04*extrasStage('tesla')));
  bullet.teslaBounces = (bullet.teslaBounces || 0) + 1;
  survivalExplosions.push({x, y, radius:22, life:.18, maxLife:.18, color:'#b18aff'});
  return true;
}
function expansionRecordDps(t,damage){
  if (!t.dps || !(damage > 0)) return;
  if(t.labDpsDummy && expansionMode==='lab'){
    expansionDpsTest.events.push({at:gameTime,damage});
    expansionUpdateRollingDps();
    return;
  }
  if (!t.dpsEvents) t.dpsEvents = [];
  t.dpsEvents.push({at:gameTime,damage});
  t.dpsLastHitAt=gameTime;
}
// Firework blasts also affect separate practice targets, with one combined
// 100-point base hit on the directly struck practice target.
function expansionFireworkSplash(bullet, directTarget=null){
  if(expansionMode!=='lab' && expansionMode!=='target') return;
  for(const t of expansionTargets){
    if((t.respawnTimer||0)>0 || t.hp<=0) continue;
    const dx=t.x+t.w/2-bullet.x,dy=t.y+t.h/2-bullet.y;
    if(t!==directTarget && dx*dx+dy*dy>bullet.splash*bullet.splash) continue;
    const damage=bullet.splashDamage+(t===directTarget?bullet.damage:0);
    const hpBefore=t.hp;
    t.hp-=damage;
    expansionRecordDps(t,damage);
    t.hitFlash=.10;
    expansionRun.hits++;
    expansionRun.damage+=Math.min(damage,hpBefore);
    if(t.hp<=0){
      expansionRun.kills++;
      t.hp=expansionMode==='lab'?(t.maxHp||100):1;
      t.respawnTimer=.22;t.spawnAnim=.36;
      if(expansionMode==='target'){t.x=80+Math.random()*(W-160);t.y=100+Math.random()*350;}
    }
  }
}
function expansionTick(dt){
 if(!running)return;
 if(expansionMode!=='lab'){
  expansionSaveClock+=dt;if(expansionSaveClock>3){expansionSaveClock=0;expansionSave();}
 }

  for(let i=expansionSniperShots.length-1;i>=0;i--){
   const b=expansionSniperShots[i];
   const prevX=b.x,prevY=b.y;
   b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
   if(b.life<=0||b.x<-30||b.x>W+30||b.y<-30||b.y>H+30){expansionSniperShots.splice(i,1);continue;}
   // Swept segment-vs-expanded-box collision: the 1.75x faster bolt
   // cannot tunnel through a player between animation frames.
   const radius=b.r||10;
   const minX=student.x-radius,maxX=student.x+student.w+radius;
   const minY=student.y-radius,maxY=student.y+student.h+radius;
   const vx=b.x-prevX,vy=b.y-prevY;
   let enter=0,exit=1,hit=true;
   for(const [start,delta,lo,hi] of [[prevX,vx,minX,maxX],[prevY,vy,minY,maxY]]){
     if(Math.abs(delta)<1e-8){if(start<lo||start>hi){hit=false;break;}}
     else{
       const t1=(lo-start)/delta,t2=(hi-start)/delta;
       enter=Math.max(enter,Math.min(t1,t2));
       exit=Math.min(exit,Math.max(t1,t2));
       if(enter>exit){hit=false;break;}
     }
   }
   if(hit){
   if(!survivalInvincibleMode && !(student.commanderShieldTimer>0) && !survivalDashInvulnerable() && (student.damageCooldown||0)<=0){
    student.health=Math.max(0,student.health-10*survivalTeacherDamageFactor());student.damageCooldown=.5;survivalDamageFlash=.18;
    updateSurvivalHud();if(student.health<=0){loseGame();return;}
   }
   expansionSniperShots.splice(i,1);
  }
 }
 if(expansionMode==='lab'){
  // Ensure the special dummy stays present for the entire lab session.
  if(!teachers.some(t=>t.labDpsDummy))expansionSpawnDpsDummy();
  expansionUpdateRollingDps();
  if(expansionMode==='target')teachers.length=0;
  for(const t of expansionTargets){
   if(expansionMode==='target'){t.x+=t.dir*65*dt;if(t.x<80||t.x>W-80)t.dir*=-1;}
   // A brief disappear/re-form animation after each target is defeated.
   t.respawnTimer=Math.max(0,(t.respawnTimer||0)-dt);
   if(t.respawnTimer===0 && t.spawnAnim>0)t.spawnAnim=Math.max(0,t.spawnAnim-dt);
   t.hitFlash=Math.max(0,(t.hitFlash||0)-dt);
    if (t.dps) {
      const events=t.dpsEvents || (t.dpsEvents=[]);
      while(events.length && events[0].at < gameTime-2) events.shift();
      const total=events.reduce((sum,e)=>sum+e.damage,0);
      t.dpsValue=total/2;
      t.dpsPeak=Math.max(t.dpsPeak||0,t.dpsValue);
      if (gameTime-(t.dpsLastHitAt||0)>3) t.dpsValue=0;
    }
  }
  for(let i=survivalBullets.length-1;i>=0;i--){
   const b=survivalBullets[i];if(b.echoDelay>0||b.weaponKey==='controlRocket')continue;
   if(!b.hitPracticeTargets)b.hitPracticeTargets=new Set();
   // Disc hitPracticeTargets is cleared when the disc reverses, allowing
   // a second hit on the return trip without repeat hits in one direction.
   for(const t of expansionTargets){
    if(b.hitPracticeTargets.has(t)||(t.respawnTimer||0)>0)continue;
    // Circular projectile-to-target collision, matching the new round artwork.
    const cx=t.x+t.w/2,cy=t.y+t.h/2;
    const radius=Math.min(t.w,t.h)*.5;
    const dx=b.x-cx,dy=b.y-cy;
    let hitsTarget=dx*dx+dy*dy<=(radius+(b.r||0))**2;
    if(!hitsTarget && b.weaponKey==='berserker' &&
       Number.isFinite(b.previousX) && Number.isFinite(b.previousY)) {
      const sx=b.previousX, sy=b.previousY;
      const vx=b.x-sx, vy=b.y-sy;
      const lengthSq=vx*vx+vy*vy;
      const u=lengthSq>0?Math.max(0,Math.min(1,((cx-sx)*vx+(cy-sy)*vy)/lengthSq)):0;
      const ddx=sx+u*vx-cx, ddy=sy+u*vy-cy;
      hitsTarget=ddx*ddx+ddy*ddy<=(radius+(b.r||0))**2;
    }
    if(!hitsTarget)continue;
    if(b.weaponKey==='berserker')spawnBerserkerHitExplosion(b,t);
    if(b.weaponKey==='fireworkLauncher'){
      explodeSurvivalRocket(b,-1,1,t);
      survivalBullets.splice(i,1);
      break;
    }
    // Echo's horizontal main shot halves its damage on each successive
    // unique target. Vertical echo shots retain their fixed damage.
    const practiceHitDamage = b.weaponKey === 'disc' && b.returning
      ? SURVIVAL_WEAPONS.disc.returnDamage
      : b.weaponKey === 'echo' && b.echoEmitter
        ? b.damage * Math.pow(.5, b.hitPracticeTargets.size)
        : b.damage;
    b.hitPracticeTargets.add(t);
    t.hp-=practiceHitDamage;
    expansionRecordDps(t,practiceHitDamage);
    t.hitFlash=.10;
    expansionRun.hits++;
    expansionRun.damage+=Math.min(practiceHitDamage,Math.max(0,t.hp+practiceHitDamage));
    if(t.hp<=0){
      expansionRun.kills++;
      t.hp=expansionMode==='lab'?(t.maxHp||100):1;
      t.respawnTimer=.22;
      t.spawnAnim=.36;
      if(expansionMode==='target'){t.x=80+Math.random()*(W-160);t.y=100+Math.random()*350;}
    }
    if(!b.pierce||(Number.isFinite(b.pierceLimit)&&b.hitPracticeTargets.size>=b.pierceLimit)){
      survivalBullets.splice(i,1);
    }
    break;
   }
  }
  
 }
 for(let i=expansionSkinParticles.length-1;i>=0;i--){
  const p=expansionSkinParticles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;
  if(p.life<=0)expansionSkinParticles.splice(i,1);
 }
 expansionDrawSkinTrail();
 if(expansionMode==='lab' && expansionLabAutoSpawnEnabled){
  // Keep seven Pyramid-platform dummies available until CLEAR TEACHERS is pressed. Defeated dummies are replaced
  // one at a time after a short delay; manually placed ones are extra.
  expansionLabNaturalSpawnTimer-=dt;
  if(expansionLabNaturalSpawnTimer<=0){
    const naturalCount=teachers.filter(t=>t.labNaturalDummy).length;
    if(naturalCount<EXPANSION_LAB_NATURAL_DUMMIES)
      expansionSpawnNaturalLabDummy();
    expansionLabNaturalSpawnTimer=1.6;
  }
  expansionUpdateLabControls();
 }
}
function expansionDraw(){
 ctx.save();
  // Teacher Sniper: enlarged, high-velocity amber energy lance.
  for(const b of expansionSniperShots){
    const speed=Math.hypot(b.vx,b.vy)||1;
    const dx=b.vx/speed,dy=b.vy/speed;
    const r=b.r||10;
    const flicker=.85+.15*Math.sin(gameTime*42+(b.glowPhase||0));
    ctx.save();
    ctx.translate(b.x,b.y);
    ctx.rotate(Math.atan2(dy,dx));
    ctx.globalCompositeOperation='lighter';
    ctx.shadowColor='#ff8e31';ctx.shadowBlur=21;
    // Layered comet streak trailing opposite its direction of travel.
    const plume=ctx.createLinearGradient(-72,0,12,0);
    plume.addColorStop(0,'rgba(255,48,30,0)');
    plume.addColorStop(.38,'rgba(255,82,29,.25)');
    plume.addColorStop(.8,'rgba(255,174,48,.8)');
    plume.addColorStop(1,'#fff2ad');
    ctx.fillStyle=plume;
    ctx.beginPath();ctx.moveTo(-72,0);ctx.lineTo(-r*1.2,-r*.75);
    ctx.lineTo(r*1.4,0);ctx.lineTo(-r*1.2,r*.75);ctx.closePath();ctx.fill();
    // Angular outer shell, warm inner shell and brilliant white center.
    ctx.globalAlpha=.8*flicker;ctx.fillStyle='#ff6026';
    ctx.beginPath();ctx.moveTo(r*1.85,0);ctx.lineTo(r*.1,-r*1.12);
    ctx.lineTo(-r*1.3,-r*.6);ctx.lineTo(-r*1.3,r*.6);
    ctx.lineTo(r*.1,r*1.12);ctx.closePath();ctx.fill();
    ctx.globalAlpha=1;ctx.fillStyle='#ffcc52';
    ctx.beginPath();ctx.moveTo(r*1.4,0);ctx.lineTo(-r*.55,-r*.65);
    ctx.lineTo(-r*.9,0);ctx.lineTo(-r*.55,r*.65);ctx.closePath();ctx.fill();
    ctx.shadowColor='#fff3c3';ctx.shadowBlur=12;
    ctx.fillStyle='#fffbea';ctx.fillRect(-r*.2,-r*.26,r*1.1,r*.52);
    ctx.restore();
  }
 if(!bossPlayerInvisible(1)) for(const p of expansionSkinParticles){ctx.globalAlpha=Math.min(1,p.life/.6);
  ctx.fillStyle=p.color;ctx.fillRect(p.x-2,p.y-2,4,4);}
 ctx.globalAlpha=1;
 if(expansionMode==='lab'){
   ctx.save();ctx.font='bold 13px monospace';ctx.textAlign='center';
   for(const t of teachers)if(t.labDummy){
     if(t.labDpsDummy){
       const cx=t.x+t.w/2, cy=t.y+t.h/2;
       ctx.save();
       ctx.strokeStyle='#ffce58';ctx.lineWidth=4;
       ctx.shadowColor='#ffcf61';ctx.shadowBlur=18;
       ctx.strokeRect(t.x-4,t.y-4,t.w+8,t.h+8);
       ctx.shadowBlur=0;
       // The ONLY overhead text: damage landed in the last 2 seconds / 2.
       // Do not round it to an integer or to one decimal place.
       ctx.fillStyle='#b9f7ff';ctx.font='bold 18px monospace';
       ctx.textBaseline='bottom';
       ctx.fillText(formatGameStat(expansionDpsTest.total / EXPANSION_DPS_SECONDS)+' DPS',cx,t.y-13);
       ctx.restore();
     }
   }
   ctx.restore();
 }
 if(expansionMode==='lab'){
  for(const t of expansionTargets){
   const cx=t.x+t.w/2,cy=t.y+t.h/2;
   const radius=Math.min(t.w,t.h)*.5;
   const lab=expansionMode==='lab';
   const waiting=(t.respawnTimer||0)>0;
   const anim=t.spawnAnim||0;
   ctx.save();
   // A short expanding ring marks the target's respawn location.
   if(waiting){
     const progress=1-t.respawnTimer/.22;
     ctx.globalAlpha=.65*(1-progress);
     ctx.strokeStyle=t.dps?'#ffd465':lab?'#64eaff':'#74ffdb';
     ctx.lineWidth=3;
     ctx.beginPath();ctx.arc(cx,cy,radius*(.45+progress*1.5),0,Math.PI*2);ctx.stroke();
     ctx.restore();
     continue;
   }
   // Scale up with a tiny overshoot as the target materializes.
   const progress=anim>0?1-anim/.36:1;
   const scale=anim>0?(progress<.78?1.12*(1-Math.pow(1-progress/.78,3)):1+.12*(1-(progress-.78)/.22)):1;
   ctx.translate(cx,cy);
   ctx.scale(Math.max(.01,scale),Math.max(.01,scale));
   ctx.globalAlpha=anim>0?Math.min(1,.25+progress*1.8):1;
   ctx.fillStyle=t.dps?'#694b12':lab?'#17374f':'#113943';
   ctx.beginPath();ctx.arc(0,0,radius+4,0,Math.PI*2);ctx.fill();
   ctx.fillStyle=t.hitFlash>0?'#ffffff':t.dps?'#ffcf56':lab?'#68eaff':'#74ffdb';
   ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill();
   ctx.fillStyle=t.dps?'#5a3910':lab?'#17304d':'#143744';
   ctx.beginPath();ctx.arc(0,0,radius*.72,0,Math.PI*2);ctx.fill();
   ctx.fillStyle=t.dps?'#ffedaa':lab?'#ffbd72':'#a5ffe7';
   ctx.beginPath();ctx.arc(0,0,radius*.42,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='#fff5dd';
   ctx.beginPath();ctx.arc(0,0,radius*.15,0,Math.PI*2);ctx.fill();
   ctx.restore();
    if(lab && t.dps){
      ctx.textAlign='center';
      ctx.fillStyle='#ffdf81';ctx.font='bold 15px monospace';
      ctx.fillText('DPS TARGET',cx,t.y-27);
      ctx.fillStyle='#ffffff';ctx.font='bold 16px monospace';
      ctx.fillText('DPS '+formatGameStat(t.dpsValue||0),cx,t.y-11);
      ctx.font='bold 12px monospace';
      ctx.fillText('BEST '+Math.round(t.dpsPeak||0),cx,t.y+t.h+18);
      ctx.textAlign='start';
    }else if(lab){
      ctx.fillStyle='#263e59';ctx.fillRect(t.x,t.y-15,t.w,6);
     ctx.fillStyle='#79ffb4';ctx.fillRect(t.x,t.y-15,t.w*Math.max(0,t.hp/(t.maxHp||100)),6);
     // Practice targets show only their health bar, never numeric HP.
   }
  }
  ctx.fillStyle='#fff';ctx.font='bold 19px monospace';
  ctx.fillText((expansionMode==='lab'?'WEAPON LAB':'TARGET PRACTICE')+' | HITS '+expansionRun.hits+
    (expansionMode==='target'?' | '+Math.max(0,Math.ceil(60-gameTime))+'s':''),440,expansionMode==='lab'?125:50);
 }
 ctx.restore();
}
function expansionFinishRun(){
 expansionSave();
 const report=document.getElementById('expRunReport');if(!report)return;
 if(!survivalModeActive()){
   const delta=key=>Math.max(0,Math.floor((playerStats[key]||0)-(expansionClassicStartStats[key]||0)));
   report.innerHTML='<b>RUN REPORT · CLASSIC</b><br>Survived: '+formatSurvivalTime(gameTime)+' seconds'+
     '<br>Jumps: '+delta('jumps')+' · Dashes: '+delta('dashes')+
     '<br>Jump pads used: '+delta('jumpPads')+' · Anklebreaks: '+delta('anklebreaks');
   return;
 }
 const accuracy=expansionRun.shots?Math.min(100,Math.round(100*expansionRun.hits/expansionRun.shots)):0;
 const kills=Object.entries(expansionRun.killsByType).map(([k,v])=>k+': '+v).join(' · ')||'None';
 const weapons=Object.entries(expansionRun.weaponKills).map(([k,v])=>(SURVIVAL_WEAPONS[k]?.name||k)+': '+v).join(' · ')||'None';
 report.innerHTML='<b>RUN REPORT · SURVIVAL</b><br>Shots: '+expansionRun.shots+' · Hits: '+expansionRun.hits+
 ' · Accuracy: '+accuracy+'% · Damage: '+Math.round(expansionRun.damage)+
 '<br>Eliminations: '+expansionRun.kills+' · Best Combo: '+expansionRun.maxCombo+
 '<br>Teachers: '+expansionEscape(kills)+'<br>Weapons: '+expansionEscape(weapons);
}
function expansionSoundCue(type,arg){
 if(!allSoundEnabled)return;
 try{
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  const ac=window.gameSfxContext||(window.gameSfxContext=new C());
  if(ac.state==='suspended')ac.resume();
  const base=type==='commander'?110:type==='wave'?260:type==='combo'?420+Number(arg||0)*45:
    type==='grand'?590:type==='special'?430:type==='checkpoint'?720:type==='kill'?280+(String(arg||'').split('').reduce((n,c)=>n+c.charCodeAt(0),0)%9)*35:420;
  const notes=type==='commander'?[1,.8,.55]:type==='wave'?[1,1.25,1.5]:
    type==='grand'?[1,1.25,1.5,2]:type==='kill'?[1,1.5]:[1,1.2];
  notes.forEach((n,i)=>{
   const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.085;
   o.type=type==='commander'?'sawtooth':type==='kill'?'square':'triangle';
   o.frequency.setValueAtTime(base*n,t);
   g.gain.setValueAtTime(.075,t);g.gain.exponentialRampToValueAtTime(.0001,t+.13);
   o.connect(g);g.connect(boostedSfxDestination(ac));o.start(t);o.stop(t+.15);
  });
 }catch(e){}
}
function expansionOpenMusic(){
 let h='<p>Select the background music for gameplay. Spectrum is the default.</p>';
 for(const [key,label] of [['spectrum','SPECTRUM (DEFAULT)'],['off','MUSIC OFF'],['retro','ORIGINAL RETRO'],['neon','NEON DRIVE'],['arcade','ARCADE RUSH'],['ambient','PIXEL DREAM']]){
  h+='<button onclick="expansionSelectMusic(\''+key+'\')">'+(expansionSoundtrack===key?'✓ ':'')+label+'</button>';
 }
 expansionOpenPanel('SOUNDTRACK SELECTOR',h);
}
function expansionSelectMusic(key){
 expansionSoundtrack=key;
 expansionSave();
 expansionOpenMusic();
 // The soundtrack selector is a user click, so Chrome permits starting audio here.
 calmMenuUserUnlocked=true;
 startSelectedMusic();
}
function expansionStartSoundtrack(){
 if(!allSoundEnabled || !['neon','arcade','ambient'].includes(expansionSoundtrack))return;
 // The music must run in menus as well as during a match.
 if(expansionSoundTimer!==null)return;
 stopAllBackgroundMusic();
 const sequences={neon:[220,330,440,330,262,392,494,392],
 arcade:[440,523,659,784,659,523,392,523],
 ambient:[196,247,294,247,220,262,330,262]};
 const selected=expansionSoundtrack;
 const seq=sequences[selected];
 expansionSoundStep=0;
 const C=window.AudioContext||window.webkitAudioContext;
 if(!C)return;
 let ac;
 try{
   ac=window.gameSfxContext;
   if(!ac || ac.state==='closed') ac=window.gameSfxContext=new C();
   if(ac.state==='suspended')ac.resume().catch(()=>{});
 }catch(e){return;}
 const playStep=()=>{
   if(!allSoundEnabled || expansionSoundtrack!==selected)return;
   try{
     if(ac.state==='suspended'){ac.resume().catch(()=>{});return;}
     const o=ac.createOscillator(),g=ac.createGain();
     o.type=selected==='ambient'?'sine':'triangle';
     o.frequency.value=seq[expansionSoundStep++%seq.length];
     const now=ac.currentTime;
     g.gain.setValueAtTime(.0001,now);
     g.gain.linearRampToValueAtTime(.075*backgroundMusicVolume,now+.025);
     g.gain.exponentialRampToValueAtTime(.0001,now+.34);
     o.connect(g);g.connect(ac.destination);o.start(now);o.stop(now+.35);
   }catch(e){}
 };
 playStep();
 expansionSoundTimer=setInterval(playStep,selected==='ambient'?400:220);
}
function expansionStopSoundtrack(){
 if(expansionSoundTimer!==null){clearInterval(expansionSoundTimer);expansionSoundTimer=null;}
}
// Keep every selected soundtrack active across the menu/gameplay transition.
const expansionOriginalStartMusic=startSelectedMusic;
startSelectedMusic=function(){
 if(!allSoundEnabled || expansionSoundtrack==='off'){
   stopCalmMenuMusic();stopAllBackgroundMusic();expansionStopSoundtrack();return;
 }
 if(expansionSoundtrack==='spectrum' && !starlightEquipped()){
   expansionStopSoundtrack();stopAllBackgroundMusic();startCalmMenuMusic();
 }else if(expansionSoundtrack==='retro'||starlightEquipped()){
   expansionStopSoundtrack();stopCalmMenuMusic();
   if(musicTimer===null || starlightEquipped())expansionOriginalStartMusic();
 }else{
   stopCalmMenuMusic();
   expansionStartSoundtrack();
 }
};
// Run report is defined inside #gameOver .menu, directly above the buttons.
/* ================= END MEGA EXPANSION SYSTEM ================= */

