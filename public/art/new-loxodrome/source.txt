// The local loxodrome study, expressed as one p5.js WEBGL sketch.
// A true constant-bearing curve: longitude is linear in Mercator latitude.
// Twenty turns approach the poles without the coordinate singularity.
function setup(){createCanvas(windowWidth,windowHeight,WEBGL);pixelDensity(1);}
function draw(){
 background('#eae4d6');orbitControl();rotateZ(-.25);rotateY(frameCount*.003);noFill();
 const r=min(width,height)*.35;
 stroke('#bc5038');strokeWeight(2.3);beginShape();
 for(let i=0;i<=1600;i++){const u=map(i,0,1600,-4.8,4.8),theta=2*atan(exp(u)),beta=u*TWO_PI*20/9.6;vertex(r*sin(theta)*sin(beta),r*cos(theta),r*sin(theta)*cos(beta));}endShape();
 stroke(55,78,67,35);strokeWeight(.6);
 for(let j=0;j<8;j++){push();rotateY(j*PI/8);beginShape();for(let a=0;a<=TWO_PI+.01;a+=.04)vertex(r*cos(a),r*sin(a),0);endShape();pop();}
}
function windowResized(){resizeCanvas(windowWidth,windowHeight);}
