// Every particle has a home. The pointer disturbs it; the spring restores it.
// Adaptive spacing keeps the original interaction comfortable on small devices.
let points=[];
function setup(){createCanvas(windowWidth,windowHeight);pixelDensity(1);build();}
function build(){points=[];const spacing=max(6,sqrt(width*height/6500));for(let y=height*.16;y<height*.84;y+=spacing)for(let x=width*.14;x<width*.86;x+=spacing)points.push({x,y,hx:x,hy:y,vx:0,vy:0});}
function draw(){
 background('#111d24');strokeWeight(2);
 const active=mouseX>0&&mouseY>0;
 for(const p of points){
  const dx=p.x-mouseX,dy=p.y-mouseY,dist=max(1,sqrt(dx*dx+dy*dy));
  if(active&&dist<100){const force=(100-dist)*.055;p.vx+=dx/dist*force;p.vy+=dy/dist*force;}
  p.vx+=(p.hx-p.x)*.012;p.vy+=(p.hy-p.y)*.012;p.vx*=.90;p.vy*=.90;p.x+=p.vx;p.y+=p.vy;
  const t=map(p.hx,width*.14,width*.86,0,1);stroke(lerpColor(color('#ef875b'),color('#cfe2ab'),t));point(p.x,p.y);
 }
}
function windowResized(){resizeCanvas(windowWidth,windowHeight);build();}
