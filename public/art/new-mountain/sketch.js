// A landscape made from twelve layers of coherent noise.
// Reworked from the archived Mountain sketch.
const tones=['#ede7d7','#ddd4b5','#c7be93','#aaa77a','#849077','#627d70','#496a65','#365956','#264c4b','#1a3e40','#123234','#10282c'];
function setup(){createCanvas(windowWidth,windowHeight);pixelDensity(1);noiseSeed(18);}
function draw(){
 background('#f0ebdf'); noStroke();
 const scroll=frameCount*.00045+map(constrain(mouseX,0,width),0,width,0,1.4);
 for(let layer=0;layer<12;layer++){
  fill(tones[layer]);beginShape();vertex(0,height);
  for(let x=0;x<=width+6;x+=6){ const y=height*.14+layer*height*.052+noise(x*.002+scroll*(layer+1)*.18,layer*.37)*height*.32;vertex(x,y);}
  vertex(width,height);endShape(CLOSE);
 }
}
function mousePressed(){noiseSeed(floor(random(10000)));}
function windowResized(){resizeCanvas(windowWidth,windowHeight);}
