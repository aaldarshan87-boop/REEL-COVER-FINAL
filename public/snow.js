'use strict';{
// falling red snowflakes, drawn over the page without blocking clicks
const c=document.getElementById('snow'),x=c.getContext('2d'),calm=matchMedia('(prefers-reduced-motion:reduce)');let w,h,d,F=[],id=0,last=0;
const art=document.createElement('canvas');art.width=art.height=96;{const g=art.getContext('2d');g.translate(48,48);g.strokeStyle='#ff3b3b';g.lineWidth=5;g.lineCap='round';for(let i=0;i<6;i++){g.beginPath();g.moveTo(0,0);g.lineTo(0,-42);for(const [y,l] of [[-17,9],[-30,11]]){g.moveTo(-l,y-l*.8);g.lineTo(0,y);g.lineTo(l,y-l*.8)}g.stroke();g.rotate(Math.PI/3)}}
const flake=top=>{const z=Math.random();return{x:Math.random()*w,y:top?-30:Math.random()*h,s:8+z*18,v:22+z*48,a:.3+z*.5,p:Math.random()*7,r:Math.random()*7,q:(Math.random()-.5)*.9}};
const size=()=>{d=Math.min(devicePixelRatio||1,2);w=innerWidth;h=innerHeight;c.width=w*d;c.height=h*d;const n=Math.round(Math.min(70,Math.max(26,w*h/16000)));F=F.slice(0,n);while(F.length<n)F.push(flake())};
const go=t=>{const k=Math.min(.05,(t-last)/1000);last=t;x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,h);for(let i=0;i<F.length;i++){const f=F[i];f.y+=f.v*k;f.r+=f.q*k;if(f.y>h+30)F[i]=flake(true);const X=f.x+Math.sin(t/1600+f.p)*22;x.globalAlpha=f.a;x.setTransform(d*Math.cos(f.r),d*Math.sin(f.r),-d*Math.sin(f.r),d*Math.cos(f.r),X*d,f.y*d);x.drawImage(art,-f.s/2,-f.s/2,f.s,f.s)}id=requestAnimationFrame(go)};
const run=()=>{cancelAnimationFrame(id);c.hidden=calm.matches;if(!calm.matches&&!document.hidden){last=performance.now();id=requestAnimationFrame(go)}};
addEventListener('resize',size);document.addEventListener('visibilitychange',run);calm.addEventListener('change',run);size();run();
}
