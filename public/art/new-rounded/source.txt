// Nested rounded rectangles remember the pointer with different amounts of lag.
let points=[];
function setup(){createCanvas(windowWidth,windowHeight);pixelDensity(1);for(let i=0;i<36;i++)points.push(createVector(width/2,height/2));rectMode(CENTER);}
function draw(){background('#eee8da');noFill();const tx=mouseX||width/2,ty=mouseY||height/2;for(let i=0;i<points.length;i++){points[i].lerp(createVector(tx,ty),.018+i*.0015);push();translate(points[i].x,points[i].y);rotate(sin(frameCount*.008-i*.04)*.45);stroke(i%3===0?'#bd5739':i%3===1?'#486b60':'#c19e65');strokeWeight(1.25);let s=min(width,height)*.78-i*min(width,height)*.018;rect(0,0,s,s,20);pop();}}
function windowResized(){resizeCanvas(windowWidth,windowHeight);}
