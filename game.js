(() => {
  'use strict';
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const W = 1000, H = 600;
  const bounds = { l: 56, r: 944, t: 55, b: 545 };
  const pockets = [[56,55],[500,55],[944,55],[56,545],[500,545],[944,545]];
  const $ = id => document.getElementById(id);
  const colors = ['#e9b84c','#4882c5','#d7514e','#7956a6','#e89143','#3b9c84','#bb4b73','#596b9c','#debd65','#398b6c','#bd704f','#547cbb','#ba5354','#88724b','#8170b5','#d29a51','#4a9999','#a9517e','#92975b','#dc7659'];
  let balls = [], cue, linked = true, lives = 3, sunk = 0, mode = 'shoot', dragging = false, pointer = null;
  let time = 0, last = 0, sinceHud = 0, state = 'playing', toastTimer = 4, shotCount = 0;
  let captured = false, capturedIndex = -1, captureGrace = 0, captureOffset = {x:0,y:0}, holdAngle = 0;
  let soundOn = true, audioCtx = null;
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const rand = (a,b) => a + Math.random()*(b-a);
  function resize(){const dpr=Math.min(devicePixelRatio||1,2), rect=canvas.getBoundingClientRect();canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.width*(H/W)*dpr);ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)}
  window.addEventListener('resize',resize); resize();
  function makeBall(i,x,y){return {x,y,vx:0,vy:0,r:13.5,color:colors[i%colors.length],n:i+1,shine:Math.random()*6.28,alive:true}}
  function reset(){
    balls=[]; linked=true; lives=3; sunk=0; mode='shoot'; dragging=false; pointer=null; time=0; state='playing'; shotCount=0; captured=false; capturedIndex=-1; captureGrace=0; captureOffset={x:0,y:0}; holdAngle=0;
    for(let i=0;i<20;i++){let x=250+i*31.7, y=300+Math.sin(i*.65)*23; balls.push(makeBall(i,x,y))}
    cue={x:780,y:420,vx:0,vy:0,r:14}; $('endOverlay').hidden=true; setModeLabel(); updateHud(true);
    toast('DRAG BACK FROM THE CUE BALL TO SHOOT',4);
  }
  function toast(text,duration=2.8){$('toastText').textContent=text;toastTimer=duration;const el=$('canvasToast');el.style.opacity='1'}
  function setModeLabel(){const placing=mode==='place';$('placeButton').classList.toggle('active',placing);$('placeButton').setAttribute('aria-pressed',String(placing));if(placing){$('instructionTitle').textContent='PLACE YOUR CUE BALL';$('instructionCopy').textContent='Tap a safe spot. The snake keeps moving.'}else{$('instructionTitle').textContent='PULL BACK & RELEASE';$('instructionCopy').textContent='Aim and shoot — even while the snake is holding the cue ball.'}}
  function updateHud(force=false){if(!force&&sinceHud<.12)return;sinceHud=0;$('sunkCount').innerHTML=String(sunk).padStart(2,'0')+'<span> / 20</span>';$('chainStatus').innerHTML='<b class="status-dot '+(linked?'':'broken')+'"></b> '+(linked?'LINKED':'BROKEN');$('phaseText').textContent=state==='playing'?(captured?'BALL HELD — SHOOT':linked?'THE SNAKE IS HUNTING':'CLEAR THE TABLE'):(state==='win'?'TABLE CLEARED':'ROUND OVER');$('lives').innerHTML=[0,1,2].map(i=>'<i class="'+(i>=lives?'lost':'')+'"></i>').join('');let m=Math.floor(time/60),s=Math.floor(time%60);$('timer').textContent=String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')}
  function point(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H}}
  function nearestBall(p){let best=null,bd=Infinity;for(const b of balls)if(b.alive){let d=dist(b,p);if(d<bd){bd=d;best=b}}return best}
  function shotReach(){const width=canvas.getBoundingClientRect().width||W;return Math.max(40,36*W/width)}
  canvas.addEventListener('pointerdown',e=>{if(state!=='playing')return;e.preventDefault();canvas.setPointerCapture(e.pointerId);pointer=point(e);dragging=true;
    if(mode==='place'){cue.x=clamp(pointer.x,bounds.l+28,bounds.r-28);cue.y=clamp(pointer.y,bounds.t+28,bounds.b-28);cue.vx=cue.vy=0;return}
    if(dist(pointer,cue)>shotReach()){dragging=false;pointer=null;toast('TOUCH THE WHITE BALL TO AIM',1.8)}
  });
  canvas.addEventListener('pointermove',e=>{if(!dragging||!pointer)return;e.preventDefault();pointer=point(e);if(mode==='place'){cue.x=clamp(pointer.x,bounds.l+28,bounds.r-28);cue.y=clamp(pointer.y,bounds.t+28,bounds.b-28);cue.vx=cue.vy=0}});
  canvas.addEventListener('pointerup',e=>{if(!dragging)return;const p=point(e);dragging=false;if(mode==='place'){if(isCrowded(cue)){toast('TOO CLOSE — TRY ANOTHER SPOT',1.7)}else{mode='shoot';setModeLabel();toast('CUE BALL PLACED — TAKE YOUR SHOT',2)}return}
    const dx=cue.x-p.x,dy=cue.y-p.y,len=Math.hypot(dx,dy);if(len<12){toast('PULL BACK TO BUILD YOUR SHOT',1.5);return}const power=Math.min(len,150)*5.5;cue.vx+=dx/len*power;cue.vy+=dy/len*power;shotCount++;if(captured){const anchor=balls[capturedIndex]||balls[balls.length-1];captured=false;capturedIndex=-1;captureGrace=1.1;const nx=dx/len,ny=dy/len,clear=cue.r+anchor.r+8;cue.x=clamp(cue.x+nx*clear,bounds.l+cue.r,bounds.r-cue.r);cue.y=clamp(cue.y+ny*clear,bounds.t+cue.r,bounds.b-cue.r);captureOffset={x:0,y:0}}sound('shot');toast(power>590?'FULL POWER — SEND IT':'NICE — WATCH THE CHAIN',1.6);
  });
  canvas.addEventListener('pointercancel',()=>{dragging=false;pointer=null});
  function isCrowded(c){return balls.some(b=>b.alive&&dist(b,c)<b.r+c.r+8)}
  function respawnCue(){
    let best={x:780,y:420},bestClearance=-1;
    for(let y=bounds.t+cue.r+24;y<=bounds.b-cue.r-24;y+=32)for(let x=bounds.l+cue.r+24;x<=bounds.r-cue.r-24;x+=32){
      const spot={x,y};let clearance=Infinity;
      for(const b of balls)if(b.alive)clearance=Math.min(clearance,dist(spot,b));
      for(const [px,py] of pockets)clearance=Math.min(clearance,Math.hypot(x-px,y-py));
      if(clearance>bestClearance){best=spot;bestClearance=clearance}
    }
    cue.x=best.x;cue.y=best.y;cue.vx=cue.vy=0;captured=false;capturedIndex=-1;captureGrace=1.5;captureOffset={x:0,y:0};holdAngle=0;dragging=false;pointer=null;
  }
  $('placeButton').addEventListener('click',()=>{if(state!=='playing')return;if(captured){toast('HELD — SHOOT TO ESCAPE BEFORE REPOSITIONING',2);return}mode=mode==='place'?'shoot':'place';setModeLabel();if(mode==='place')toast('TAP OR DRAG TO PLACE YOUR CUE BALL',3)});
  $('resetButton').addEventListener('click',reset);$('playAgain').addEventListener('click',reset);
  $('soundToggle').addEventListener('click',()=>{soundOn=!soundOn;$('soundToggle').classList.toggle('muted',!soundOn);$('soundToggle').setAttribute('aria-pressed',String(soundOn));$('soundToggle').title=soundOn?'Sound on':'Sound off';$('soundIcon').style.opacity=soundOn?'1':'.45'});
  function sound(type){if(!soundOn)return;try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();let osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.connect(gain);gain.connect(audioCtx.destination);osc.type=type==='shot'?'triangle':'sine';osc.frequency.setValueAtTime(type==='shot'?190:430,audioCtx.currentTime);osc.frequency.exponentialRampToValueAtTime(type==='shot'?70:180,audioCtx.currentTime+.09);gain.gain.setValueAtTime(.035,audioCtx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+.1);osc.start();osc.stop(audioCtx.currentTime+.11)}catch(_){}}
  function breakChain(hit){if(!linked)return;linked=false;sound('break');for(const b of balls)if(b.alive){let dx=b.x-hit.x,dy=b.y-hit.y,d=Math.hypot(dx,dy)||1;let force=rand(110,260);b.vx+=dx/d*force+rand(-90,90);b.vy+=dy/d*force+rand(-90,90)}toast('CHAIN BROKEN — POCKET ALL 20',3.3)}
  function endGame(win){state=win?'win':'lose';dragging=false;pointer=null;$('overlayKicker').textContent=win?'TABLE CLEARED':'OUT OF LIVES';$('overlayTitle').textContent=win?'NICE BREAK.':'ONE MORE RUN?';$('overlayCopy').textContent=win?`Twenty balls down in ${$('timer').textContent}. Rack and run.`:`You sank ${sunk} of 20 balls in ${$('timer').textContent}. The cue ball found a pocket.`;$('endOverlay').hidden=false;updateHud(true)}
  function update(dt){
    if(state!=='playing')return;time+=dt;sinceHud+=dt;captureGrace=Math.max(0,captureGrace-dt);if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('canvasToast').style.opacity='0'}
    if(linked){
      const head=balls[balls.length-1];
      if(captured){
        // The snake keeps roaming in a wide loop while carrying the cue ball.
        holdAngle+=dt*.5;
        const tx=500+Math.cos(holdAngle)*230,ty=300+Math.sin(holdAngle)*150;
        let dx=tx-head.x,dy=ty-head.y,d=Math.hypot(dx,dy)||1;
        head.x+=dx/d*105*dt;head.y+=dy/d*105*dt;
        head.x=clamp(head.x,bounds.l+40,bounds.r-40);head.y=clamp(head.y,bounds.t+40,bounds.b-40);
      }else{
        let tx=cue.x-head.x,ty=cue.y-head.y,td=Math.hypot(tx,ty)||1;
        let wobble=Math.sin(time*2.7)*.32;let nx=tx/td*Math.cos(wobble)-ty/td*Math.sin(wobble),ny=tx/td*Math.sin(wobble)+ty/td*Math.cos(wobble);
        head.x+=nx*62*dt;head.y+=ny*62*dt;
        head.x=clamp(head.x,bounds.l+28,bounds.r-28);head.y=clamp(head.y,bounds.t+28,bounds.b-28);
      }
      for(let i=balls.length-2;i>=0;i--){const a=balls[i+1],b=balls[i],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,sep=31.7;b.x=a.x+dx/d*sep;b.y=a.y+dy/d*sep}
      if(captured){
        // Any segment can hold the ball: keep the cue glued to the segment that caught it.
        const anchor=balls[capturedIndex]||head;
        cue.x=clamp(anchor.x+captureOffset.x,bounds.l+cue.r,bounds.r-cue.r);
        cue.y=clamp(anchor.y+captureOffset.y,bounds.t+cue.r,bounds.b-cue.r);
        captureOffset.x=cue.x-anchor.x;captureOffset.y=cue.y-anchor.y;cue.vx=cue.vy=0;
      }else{
        const speed=Math.hypot(cue.vx,cue.vy);
        // A moving shot striking any segment breaks the chain; slow contact lets the snake grab it.
        if(speed>60){
          for(const b of balls){if(dist(b,cue)<b.r+cue.r-1){breakChain(cue);let dx=cue.x-b.x,dy=cue.y-b.y,d=Math.hypot(dx,dy)||1;cue.vx+=dx/d*170;cue.vy+=dy/d*170;b.vx-=dx/d*130;b.vy-=dy/d*130;break}}
        }else if(captureGrace<=0&&mode!=='place'){
          let grab=-1,best=Infinity;
          for(let i=0;i<balls.length;i++){const d=dist(balls[i],cue);if(d<balls[i].r+cue.r+3&&d<best){best=d;grab=i}}
          if(grab>=0){const b=balls[grab],dx=cue.x-b.x,dy=cue.y-b.y,d=Math.hypot(dx,dy)||1,sep=b.r+cue.r-2;capturedIndex=grab;captureOffset={x:dx/d*sep,y:dy/d*sep};captured=true;cue.vx=cue.vy=0;holdAngle=Math.atan2((head.y-300)/150,(head.x-500)/230)||0;if(mode==='place'){mode='shoot';dragging=false;pointer=null;setModeLabel()}toast('CAUGHT — PULL BACK AND SHOOT TO ESCAPE',2.4);sound('break')}
        }
      }
    }
    const damping=Math.pow(.986,dt*60);
    if(!captured){cue.vx*=damping;cue.vy*=damping;cue.x+=cue.vx*dt;cue.y+=cue.vy*dt}
    if(!captured)for(const [px,py] of pockets){if(Math.hypot(cue.x-px,cue.y-py)<29){lives--;sound('pocket');captured=false;capturedIndex=-1;if(lives<=0){endGame(false);return}respawnCue();toast('CUE BALL POCKETED — LIFE LOST',2.1);break}}
    if(cue.x<bounds.l+cue.r){cue.x=bounds.l+cue.r;cue.vx=Math.abs(cue.vx)*.82}if(cue.x>bounds.r-cue.r){cue.x=bounds.r-cue.r;cue.vx=-Math.abs(cue.vx)*.82}if(cue.y<bounds.t+cue.r){cue.y=bounds.t+cue.r;cue.vy=Math.abs(cue.vy)*.82}if(cue.y>bounds.b-cue.r){cue.y=bounds.b-cue.r;cue.vy=-Math.abs(cue.vy)*.82}
    if(!linked){
      for(let i=0;i<balls.length;i++){const b=balls[i];if(!b.alive)continue;b.vx*=damping;b.vy*=damping;b.x+=b.vx*dt;b.y+=b.vy*dt;
        let pocketed=false;for(const [px,py] of pockets){if(Math.hypot(b.x-px,b.y-py)<31){b.alive=false;sunk++;pocketed=true;sound('pocket');break}}if(pocketed)continue;
        if(b.x<bounds.l+b.r){b.x=bounds.l+b.r;b.vx=Math.abs(b.vx)*.78}if(b.x>bounds.r-b.r){b.x=bounds.r-b.r;b.vx=-Math.abs(b.vx)*.78}if(b.y<bounds.t+b.r){b.y=bounds.t+b.r;b.vy=Math.abs(b.vy)*.78}if(b.y>bounds.b-b.r){b.y=bounds.b-b.r;b.vy=-Math.abs(b.vy)*.78}
        // White ball contacts colored balls with a soft billiards impulse.
        const dx=b.x-cue.x,dy=b.y-cue.y,d=Math.hypot(dx,dy)||1,min=b.r+cue.r;if(d<min){const nx=dx/d,ny=dy/d,over=min-d;b.x+=nx*over*.55;b.y+=ny*over*.55;cue.x-=nx*over*.45;cue.y-=ny*over*.45;const rel=(cue.vx-b.vx)*nx+(cue.vy-b.vy)*ny;if(rel>0){cue.vx-=rel*nx*.82;cue.vy-=rel*ny*.82;b.vx+=rel*nx*.91;b.vy+=rel*ny*.91}}
        for(let j=0;j<i;j++){const a=balls[j];if(!a.alive)continue;const xx=b.x-a.x,yy=b.y-a.y,dd=Math.hypot(xx,yy)||1,minimum=b.r+a.r;if(dd<minimum){const nx=xx/dd,ny=yy/dd,over=minimum-dd;b.x+=nx*over*.5;b.y+=ny*over*.5;a.x-=nx*over*.5;a.y-=ny*over*.5;const rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;if(rel<0){const impulse=-rel*.9;b.vx+=impulse*nx;b.vy+=impulse*ny;a.vx-=impulse*nx;a.vy-=impulse*ny}}}
      }
      if(sunk>=20)endGame(true);
    }
    updateHud();
  }
  function rounded(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
  function drawTable(){
    ctx.clearRect(0,0,W,H);
    const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#101c18');bg.addColorStop(.48,'#0b1512');bg.addColorStop(1,'#111a16');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    // Dense dark walnut rails and brass pinstripes.
    let wood=ctx.createLinearGradient(0,25,0,575);wood.addColorStop(0,'#5a3b25');wood.addColorStop(.18,'#38271e');wood.addColorStop(.5,'#493122');wood.addColorStop(.83,'#30241c');wood.addColorStop(1,'#60432a');ctx.fillStyle=wood;rounded(27,25,946,550,17);ctx.fill();ctx.strokeStyle='#98734a';ctx.lineWidth=1;rounded(30,28,940,544,14);ctx.stroke();ctx.strokeStyle='#1b1712';ctx.lineWidth=3;rounded(38,36,924,528,12);ctx.stroke();
    const felt=ctx.createLinearGradient(56,55,944,545);felt.addColorStop(0,'#24705a');felt.addColorStop(.5,'#1c634f');felt.addColorStop(1,'#145440');ctx.fillStyle=felt;rounded(52,51,896,498,8);ctx.fill();
    // Quiet felt grain, inlaid table markings.
    ctx.save();ctx.globalAlpha=.075;for(let i=0;i<22;i++){let x=74+i*41;ctx.strokeStyle=i%2?'#b9d1a2':'#071e17';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,65);ctx.lineTo(x+Math.sin(i)*17,535);ctx.stroke()}ctx.restore();
    ctx.strokeStyle='#d5dfb344';ctx.lineWidth=1;ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(500,80);ctx.lineTo(500,520);ctx.stroke();ctx.setLineDash([]);
    // cushion diamonds and subtle head string.
    for(let i=0;i<9;i++){let x=118+i*95;for(const y of [42,558]){ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillStyle='#d3b77b';ctx.globalAlpha=.76;ctx.fillRect(-3,-3,6,6);ctx.restore()}}
    ctx.strokeStyle='#d5dfb322';ctx.beginPath();ctx.moveTo(735,80);ctx.lineTo(735,520);ctx.stroke();
    for(const [x,y] of pockets){let g=ctx.createRadialGradient(x,y,8,x,y,39);g.addColorStop(0,'#020605');g.addColorStop(.65,'#040706');g.addColorStop(.84,'#171510');g.addColorStop(1,'#745432');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,37,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#ac8652';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,35,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#d1b57855';ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,30,0,Math.PI*2);ctx.stroke()}
    // Small center spot.
    ctx.fillStyle='#e2d5a666';ctx.beginPath();ctx.arc(500,300,2.1,0,Math.PI*2);ctx.fill();
  }
  function drawBall(b,isCue=false){
    const r=b.r;ctx.save();ctx.translate(b.x,b.y);
    ctx.fillStyle='#02070666';ctx.beginPath();ctx.ellipse(2,5,r*1.1,r*.78,0,0,Math.PI*2);ctx.fill();
    const grad=ctx.createRadialGradient(-r*.36,-r*.4,r*.08,0,0,r*1.08);grad.addColorStop(0,isCue?'#ffffff':lighten(b.color,45));grad.addColorStop(.32,isCue?'#f8f6e8':b.color);grad.addColorStop(1,isCue?'#b6b5aa':darken(b.color));ctx.fillStyle=grad;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
    if(!isCue){ctx.fillStyle='#f3eee1';ctx.beginPath();ctx.arc(0,0,r*.48,0,Math.PI*2);ctx.fill();ctx.fillStyle='#25302a';ctx.font=`600 ${b.n>9?8:9}px "DM Mono", monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(b.n),0,.5)}else{ctx.fillStyle='#fff9e9';ctx.globalAlpha=.72;ctx.beginPath();ctx.arc(-r*.22,-r*.28,r*.16,0,Math.PI*2);ctx.fill()}
    ctx.restore();
  }
  function lighten(hex,amount){let n=parseInt(hex.slice(1),16),r=Math.min(255,(n>>16)+amount),g=Math.min(255,((n>>8)&255)+amount),b=Math.min(255,(n&255)+amount);return `rgb(${r},${g},${b})`}
  function darken(hex){let n=parseInt(hex.slice(1),16),r=(n>>16)*.48|0,g=((n>>8)&255)*.48|0,b=(n&255)*.48|0;return `rgb(${r},${g},${b})`}
  function draw(){
    drawTable();
    if(linked){
      // A glowing ribbon makes the unusual linked-rack rule legible at a glance.
      ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();for(let i=0;i<balls.length;i++){const b=balls[i];if(i===0)ctx.moveTo(b.x,b.y);else ctx.lineTo(b.x,b.y)}ctx.strokeStyle='#c8f05c38';ctx.lineWidth=19;ctx.stroke();ctx.strokeStyle='#d2f477';ctx.globalAlpha=.54;ctx.lineWidth=3.5;ctx.stroke();ctx.restore();
      for(let i=0;i<balls.length-1;i++){const b=balls[i],a=balls[i+1];let dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy)||1;ctx.strokeStyle='#e3edc8aa';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(b.x+dx/d*13,b.y+dy/d*13);ctx.lineTo(a.x-dx/d*13,a.y-dy/d*13);ctx.stroke()}
      for(const b of balls)drawBall(b);
      const head=balls[balls.length-1];ctx.save();ctx.fillStyle='#ddff85';ctx.shadowColor='#c8f05c';ctx.shadowBlur=15;ctx.beginPath();ctx.arc(head.x,head.y,3.2,0,Math.PI*2);ctx.fill();ctx.restore();
      if(!captured){ctx.save();ctx.font='9px "DM Mono", monospace';ctx.fillStyle='#d8ef9a';ctx.globalAlpha=.8;ctx.textAlign='center';ctx.fillText('THE SNAKE',head.x,head.y-24);ctx.restore()}
    }else{
      for(const b of balls)if(b.alive)drawBall(b);
      // Last-sunk glints linger on the felt.
      if(sunk>0){ctx.save();ctx.globalAlpha=.4;ctx.fillStyle='#d9f38e';ctx.font='9px "DM Mono", monospace';ctx.fillText('RACK SCATTERED',75,91);ctx.restore()}
    }
    if(cue){
      if(dragging&&mode==='shoot'&&pointer){let dx=cue.x-pointer.x,dy=cue.y-pointer.y,l=Math.hypot(dx,dy);if(l>3){let power=Math.min(l,150);ctx.save();ctx.setLineDash([6,7]);ctx.strokeStyle='#f6f1dc99';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(cue.x, cue.y);ctx.lineTo(cue.x+dx/l*235,cue.y+dy/l*235);ctx.stroke();ctx.setLineDash([]);ctx.beginPath();ctx.arc(cue.x, cue.y, cue.r+5+Math.min(power,70)*.055,0,Math.PI*2);ctx.strokeStyle='#d6fa84';ctx.globalAlpha=.58;ctx.stroke();ctx.fillStyle='#d6fa84';ctx.globalAlpha=.8;ctx.font='9px "DM Mono", monospace';ctx.fillText(power>130?'POWER':'AIM',cue.x+19,cue.y-19);ctx.restore()}}
      if(mode==='place'){ctx.save();ctx.strokeStyle='#e6ffae';ctx.globalAlpha=.55;ctx.setLineDash([4,5]);ctx.beginPath();ctx.arc(cue.x,cue.y,22,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.restore()}
      // A little motion streak sells a fast white ball.
      const speed=Math.hypot(cue.vx,cue.vy);if(speed>85){ctx.save();ctx.strokeStyle='#fff5dbaa';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(cue.x-cue.vx/speed*27,cue.y-cue.vy/speed*27);ctx.lineTo(cue.x-cue.vx/speed*13,cue.y-cue.vy/speed*13);ctx.stroke();ctx.restore()}
      if(captured){ctx.save();ctx.strokeStyle='#d6fa84';ctx.fillStyle='#edffbd';ctx.shadowColor='#c8f05c';ctx.shadowBlur=12;ctx.lineWidth=2;ctx.beginPath();ctx.arc(cue.x,cue.y,cue.r+7,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;ctx.font='9px "DM Mono", monospace';ctx.textAlign='center';ctx.fillText('HELD — SHOOT',cue.x,cue.y-27);ctx.restore()}
      drawBall(cue,true);
    }
    if(mode==='place'){ctx.save();ctx.fillStyle='#edffbd';ctx.font='9px "DM Mono", monospace';ctx.textAlign='center';ctx.fillText('PLACE CUE',cue.x,cue.y-29);ctx.restore()}
    if(state==='playing'&&time<5&&!dragging){ctx.save();ctx.globalAlpha=.42+Math.sin(time*3)*.08;ctx.strokeStyle='#eaf3db';ctx.lineWidth=1;ctx.beginPath();ctx.arc(cue.x,cue.y,cue.r+5+Math.sin(time*3)*2,0,Math.PI*2);ctx.stroke();ctx.restore()}
  }
  function frame(now){const dt=Math.min(.034,(now-last)/1000||0);last=now;update(dt);draw();requestAnimationFrame(frame)}
  document.fonts?.ready?.then(()=>{});reset();requestAnimationFrame(frame);
})();
