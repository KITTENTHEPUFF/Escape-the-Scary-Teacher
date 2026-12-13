
/* Prevent the iOS long-press inspection/context menu on game controls only. */
(function(){
  document.addEventListener('contextmenu', function(event){
    var target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('#game button, #game .touchBtn, #game #mobileStick, #game [role="button"]')) {
      event.preventDefault();
    }
  }, {capture:true});
  document.addEventListener('selectstart', function(event){
    var target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('#game button, #game .touchBtn, #game #mobileStick, #game [role="button"]')) {
      event.preventDefault();
    }
  }, {capture:true});
})();
