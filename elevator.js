import * as T from "three";


const sheet = document.createElement("canvas");
sheet.width = 256;
sheet.height = 512;
const brush = sheet.getContext("2d");
const sheen = brush.createLinearGradient(0,0,256,0);
for (const [stop,color] of [[0,"#80919f"],[0.35,"#eef5f8"],[0.8,"#acbecb"],[1,"#71828e"]])
  sheen.addColorStop(stop,color);
brush.fillStyle=sheen;
brush.fillRect(0,0,256,512);
for (let row=0;row<512;row++) {
  brush.fillStyle = row%3 ? "#1734470c" : "#ffffff1a";
  brush.fillRect(0,row,256,1);
}
const metalMap=new T.CanvasTexture(sheet);
metalMap.colorSpace=T.SRGBColorSpace;
const steel = new T.MeshStandardMaterial({map:metalMap,metalness:0.32,roughness:0.38});
const dark = new T.MeshStandardMaterial({color:0x293847,metalness:0.35});
const light = new T.MeshBasicMaterial({color:0xb1f7ff});
const warm = new T.MeshBasicMaterial({color:0xffecc6});

// Each nearby building has one moving car and four independent landing doors.
export function elevator(room, box, levels) {
  const doors = levels.map(y => {
    const leaves = [];
    box(room,dark,4,y+3.27,-1.72,3.6,1.22,0.16);
    for (const side of [-1,1]) {
      box(room,dark,4+side*1.45,y+1.39,-1.77,0.72,2.66,0.25);
      box(room,steel,4+side*1.14,y+1.41,-1.93,0.1,2.64,0.1);
      const leaf = new T.Group();
      room.add(leaf);
      box(leaf,steel,0,1.4,0,1.09,2.56,0.08);
      box(leaf,dark,-side*0.53,1.4,0,0.025,2.56,0.1);
      leaves.push({leaf,side});
    }
    box(room,dark,5.5,y+1.4,-1.94,0.28,0.57,0.08);
    for (const offset of [-0.11,0.11])
      box(room,light,5.5,y+1.4+offset,-1.99,0.11,0.08,0.025);
    box(room,light,4,y+2.69,-1.92,2.2,0.04,0.04);
    return leaves;
  });
  const car = new T.Group();
  room.add(car);
  box(car,dark,4,-0.1,0,3.3,0.2,3.3);
  box(car,steel,4,1.43,1.53,3.26,2.86,0.1);
  box(car,dark,4,2.87,0,3.28,0.1,3.18);
  box(car,warm,4,2.8,0,2.6,0.04,1.95);
  box(car,dark,4,1,1.37,3.1,0.075,0.08);
  const inner = [];
  for (const side of [-1,1]) {
    box(car,dark,4+side*1.36,1.39,-1.55,0.53,2.78,0.06);
    inner.push(box(car,steel,4,1.4,-1.52,1.1,2.8,0.06));
    box(car,steel,4+side*1.61,1.43,0,0.07,2.86,3.1);
    box(car,dark,4+side*1.5,1,0,0.08,0.075,2.9);
    box(car,warm,4+side*1.42,1.5,1.45,0.055,2.5,0.04);
  }
  box(car,dark,5.55,1.45,-0.83,0.08,0.79,0.36);
  for (const y of [0,4,8,12]) box(car,light,5.49,1.21+y*0.04,-0.83,0.04,0.08,0.1);
  return (height, openings) => {
    car.position.y = height;
    const width = 1-Math.max(...openings);
    inner.forEach((leaf,i)=>{
      leaf.visible = width>0.001;
      leaf.scale.x=1.09*width;
      leaf.position.x=4+(i?1:-1)*(1.1-0.55*width);
    });
    doors.forEach((pair,i) => {
      for (const {leaf,side} of pair) {
        const width = 1-openings[i];
        leaf.visible = width>0.001;
        leaf.scale.x = width;
        leaf.position.set(4+side*(1.1-0.55*width),levels[i],-1.7);
      }
    });
  };
}
