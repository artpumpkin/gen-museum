// Two phase-shifted sine waves form a turning double helix.
function setup(){createCanvas(windowWidth,windowHeight);pixelDensity(1);}
function draw(){background('#eae5d7');const count=60,gap=height*.8/count;for(let i=0;i<count;i++){const y=height*.1+i*gap,a=i*.21+frameCount*.023,r=width*.19;const x1=width/2+sin(a)*r,x2=width/2+sin(a+PI)*r;stroke(43,69,62,60);strokeWeight(1.1);line(x1,y,x2,y);noStroke();fill('#ae4d35');circle(x1,y,6+cos(a)*3);fill('#466d67');circle(x2,y,6+cos(a+PI)*3);}}
function windowResized(){resizeCanvas(windowWidth,windowHeight);}
