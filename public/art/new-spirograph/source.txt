// Rolling circles, remembered in ink.
// A contemporary adaptation of the archived Gear / Spirograph studies.
let ink, theta = 0;
const palette = ['#e47a54', '#dcd9ac', '#91aca3', '#ebbf73'];
function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(1); ink = createGraphics(width, height); ink.background('#151d1d');
}
function draw() {
  const R = min(width, height) * .33, r = R * 42 / 150, d = r * .88;
  for (let i = 0; i < 12; i++) {
    const a = theta, b = theta + .007;
    const point = t => [width/2 + (R-r)*cos(t) + d*cos((R-r)/r*t), height/2 + (R-r)*sin(t) - d*sin((R-r)/r*t)];
    const p = point(a), q = point(b);
    ink.stroke(palette[floor(theta/TWO_PI)%palette.length]); ink.strokeWeight(.85);
    ink.line(...p, ...q); theta = b;
  }
  image(ink, 0, 0);
  const cx = width/2+(R-r)*cos(theta), cy = height/2+(R-r)*sin(theta);
  noFill(); stroke(245, 239, 215, 35); strokeWeight(1);
  circle(width/2, height/2, R*2); circle(cx, cy, r*2);
  const px = cx+d*cos((R-r)/r*theta), py = cy-d*sin((R-r)/r*theta);
  stroke(245,239,215,70); line(cx,cy,px,py); noStroke(); fill('#e47a54'); circle(px,py,6);
}
function mousePressed() { theta = 0; ink.background('#151d1d'); }
function windowResized() { resizeCanvas(windowWidth,windowHeight); ink=createGraphics(width,height); ink.background('#151d1d'); }
