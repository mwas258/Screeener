(function(){
  var q=document.getElementById('q');
  if(!q) return;
  q.addEventListener('input',function(){
    var t=q.value.trim().toLowerCase();
    document.querySelectorAll('[data-a]').forEach(function(el){
      var hit=!t||el.textContent.toLowerCase().indexOf(t)>-1;
      el.style.display=hit?'':'none';
      var d=el.querySelector('details'); if(d&&t&&hit) d.open=true;
    });
  });
})();
