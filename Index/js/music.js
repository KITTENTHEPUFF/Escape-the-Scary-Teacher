"use strict";
/* ============================================================
   USER-SUPPLIED MENU MUSIC — embedded MP3, works offline.
   HTMLAudioElement avoids AudioContext autoplay initialization errors.
============================================================ */
const MENU_MUSIC_DATA = 'audio/menu-music.wav';
let calmMenuAudio = null;
let calmMenuUserUnlocked = false;
function menuMusicAllowed(){
  return calmMenuUserUnlocked && allSoundEnabled && (
    (expansionSoundtrack==='spectrum' && !starlightEquipped() && (running ||
      (typeof menu !== 'undefined' && menu && !menu.classList.contains('hidden'))))
  );
}
function startCalmMenuMusic(){
  if(!menuMusicAllowed())return;
  if(!calmMenuAudio){
    calmMenuAudio = new Audio(MENU_MUSIC_DATA.trim());
    calmMenuAudio.loop = true;
    calmMenuAudio.preload = 'auto';
    calmMenuAudio.volume = backgroundMusicVolume;
  }
  if(!calmMenuAudio.paused)return;
  const pending = calmMenuAudio.play();
  if(pending && typeof pending.catch === 'function') pending.catch(()=>{});
}
function stopCalmMenuMusic(){
  if(!calmMenuAudio)return;
  calmMenuAudio.pause();
  calmMenuAudio.currentTime = 0;
}
function unlockCalmMenuAudio(){
  if(!calmMenuUserUnlocked){
    calmMenuUserUnlocked=true;
  }
}
document.addEventListener('pointerdown',unlockCalmMenuAudio,{capture:true,passive:true});
document.addEventListener('keydown',unlockCalmMenuAudio,{capture:true});
// Browser autoplay rules require a real user gesture. Start the selected menu
// soundtrack on the FIRST keypress, mouse click, or touch (not only a button click).
(function installFirstInteractionMusicUnlock(){
  let activated=false;
  function unlockMusic(){
    if(activated || !allSoundEnabled)return;
    activated=true;
    calmMenuUserUnlocked=true;
    startSelectedMusic();
    if(typeof expansionStartSoundtrack==='function') expansionStartSoundtrack();
    document.removeEventListener('keydown',unlockMusic,true);
    document.removeEventListener('pointerdown',unlockMusic,true);
    document.removeEventListener('touchstart',unlockMusic,true);
    document.removeEventListener('mousedown',unlockMusic,true);
  }
  document.addEventListener('keydown',unlockMusic,true);
  document.addEventListener('pointerdown',unlockMusic,true);
  document.addEventListener('mousedown',unlockMusic,true);
  document.addEventListener('touchstart',unlockMusic,{capture:true,passive:true});
})();

applyBackgroundMusicVolume();
migrateLegacyNormalBestScores();
updateAnkleDisplays();
loadMap(currentMapKey);
setAllSoundEnabled(allSoundEnabled);

