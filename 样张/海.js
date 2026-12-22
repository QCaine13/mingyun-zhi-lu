// 海面：没有迷雾，整个世界都看得见。浪、云、雨都由真实的逐月风场推着走。
const 着色 = `precision highp float;
uniform vec2 尺, 心; uniform float 每点, 时, 月, 纬缩, 夜; uniform sampler2D 图, 风图; uniform vec4 暴[6]; uniform float 暴数;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f4(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+17.1;a*=.5;}return s;}
vec2 uv(vec2 q){return vec2(fract((q.x+180.)/360.),(90.-q.y)/180.);}
vec2 fw(vec2 q,float m){m=mod(m,12.);vec2 u=uv(q);return (texture2D(风图,vec2(u.x,(m*90.+clamp(u.y*90.,.5,89.5))/1080.)).rg*255.-128.)/8.;}
vec2 wind(vec2 q){float m=floor(月);return mix(fw(q,m),fw(q,m+1.),fract(月));}
vec2 涌(vec2 p,float a){vec2 e=vec2(cos(a),sin(a));vec2 s=vec2(dot(p,e),dot(p,vec2(-e.y,e.x)));float 弯=n(s*.22)*2.2;return vec2(n(vec2(s.x*1.15+弯-时*1.3,s.y*.30)),n(vec2(s.x*2.6+弯*1.6-时*2.2,s.y*.62+7.)));}
float 云场(vec2 p,vec2 w){float a=fract(时/40.),b=fract(时/40.+.5);vec2 u=p-w*(a-.5)*.42,v=p-w*(b-.5)*.42+31.7;return mix(f4(u+f4(u*1.7)*.6),f4(v+f4(v*1.7)*.6),abs(a*2.-1.));}
float 窗(float x,float a,float b,float k){return smoothstep(a-k,a+k,x)*(1.-smoothstep(b-k,b+k,x));}
void main(){
  vec2 px=gl_FragCoord.xy-尺*.5; vec2 q=心+vec2(px.x*每点/纬缩,px.y*每点);
  if(abs(q.y)>86.){gl_FragColor=vec4(.86,.92,.95,1.);return;}
  float 近=clamp(1.-(每点-.05)/.22,0.,1.);
  vec2 w=wind(q); float 力=length(w); vec2 向=力>.1?w/力:vec2(1.,0.); vec2 侧=vec2(-向.y,向.x);
  float d=(texture2D(图,uv(q)).r*255.-128.)/8.+(n(q*9.)-.5)*.55*近+(n(q*23.)-.5)*.25*近;
  float 高=texture2D(图,uv(q)).g*255./60.;
  float 狂=0.,眼=0.; for(int i=0;i<6;i++){if(float(i)>=暴数)break; vec2 r=(q-暴[i].xy)*vec2(纬缩,1.);float R=暴[i].z,l=length(r)/R;float 转=atan(r.y,r.x)*(暴[i].y<0.?-1.:1.), 臂=.5+.5*sin(2.*转+5.*log(l+.06)-时*.9); 狂=max(狂,(1.-smoothstep(.30,1.,l*(1.+(1.-臂)*.75)+(n(q*1.3)-.5)*.35))*暴[i].w);眼=max(眼,(1.-smoothstep(.0,.12,l))*暴[i].w);}
  float 热=1.-smoothstep(12.,58.,abs(q.y)); vec3 c;
  if(d>0.){
    vec3 深=mix(vec3(.10,.24,.34),vec3(.03,.30,.46),热),浅=mix(vec3(.30,.48,.52),vec3(.20,.68,.68),热);
    c=mix(浅,深,smoothstep(0.,7.,d)); c+=(f4(q*1.1+时*.02)-.5)*.10;
    vec2 锚=q*vec2(.9,1.)*11.; float 角=atan(向.y,向.x)/.7854, 角0=floor(角), 混=smoothstep(.2,.8,角-角0);
    vec2 甲=涌(锚,角0*.7854), 乙=涌(锚,(角0+1.)*.7854); float 浪=mix(甲.x,乙.x,混), 浪2=mix(甲.y,乙.y,混);
    c+=(浪-.5)*(.07+狂*.10)*近; float 白=smoothstep(.80-clamp(力*.012+狂*.22,0.,.34),.96,浪*.62+浪2*.42);
    c=mix(c,vec3(.93,.97,.98),白*(.55+狂*.3)*近);
    float 岸=1.-smoothstep(0.,1.5,d); float 花=smoothstep(.35,.9,sin(d*9.+时*1.5+n(q*8.)*5.)*.5+.5)*岸; c=mix(c,vec3(.95,.98,.97),max(花*.75,(1.-smoothstep(.0,.22,d))*.8)*(.35+.65*近));
    c=mix(c,vec3(.90,.95,.97),smoothstep(66.,76.,abs(q.y)+n(q*.6)*6.));
  }else{
    float 抖=(n(q*.35)-.5)*7.; vec2 z=q+vec2(抖,抖*.6);
    float 旱=max(max(窗(z.x,-22.,73.,3.)*窗(z.y,15.5,33.,3.),窗(z.x,54.,108.,5.)*窗(z.y,37.,46.,3.)),max(窗(z.x,12.,25.,3.)*窗(z.y,-30.,-17.,3.),max(窗(z.x,115.,143.,4.)*窗(z.y,-31.,-18.,3.),max(窗(z.x,-117.,-102.,3.)*窗(z.y,25.,38.,3.),窗(z.x,-73.,-67.,1.5)*窗(z.y,-28.,-17.,3.))))); 旱=max(旱,.08);
    vec3 绿=mix(vec3(.40,.50,.30),vec3(.29,.49,.25),热); c=mix(绿,vec3(.83,.70,.46),clamp(旱+(n(q*.5)-.5)*.35,0.,1.));
    c=mix(c,vec3(.55,.46,.36),smoothstep(1.2,2.8,高)*.75); c+=(f4(q*3.)-.5)*.14;
    vec2 e=vec2(.18,0.); float 坡=texture2D(图,uv(q-e)).g-texture2D(图,uv(q+e.yx)).g; c+=坡*.55;
    c=mix(c,vec3(.93,.95,.96),max(smoothstep(58.,70.,abs(q.y)+n(q*.7)*7.),smoothstep(3.2,4.,高)*.8));
    c=mix(c,vec3(.90,.82,.62),(1.-smoothstep(.0,.5,-d))*.7);
  }
  float 细=mix(.13,.40,近); vec2 云p=q*vec2(.9,1.)*细;
  float 多=.10*exp(-pow((q.y-6.)/9.,2.))+.07*smoothstep(38.,56.,abs(q.y));
  float 云=云场(云p,w)+多+狂*.42-眼*.5, 影=云场(云p+vec2(-.10,.14),w)+多+狂*.3;
  c*=1.-.26*smoothstep(.60,.74,影); float a=smoothstep(.60,.76,云); vec3 云色=mix(vec3(.80,.85,.90),vec3(1.),smoothstep(.62,.86,云)); 云色=mix(云色,vec3(.30,.34,.40),狂*.85);
  c=mix(c,云色,a*mix(.72,.90,狂)*mix(.62,1.,近));
  if(狂>.15){vec2 r=gl_FragCoord.xy; float 雨=smoothstep(.93,1.,n(vec2(r.x*.42+r.y*.12,r.y*.035+时*16.)));c=mix(c,vec3(.78,.85,.90),雨*.5*狂*近); float 闪=step(.985,h(vec2(floor(时*7.),3.)));c+=闪*狂*.35;}
  c=mix(c,c*vec3(.34,.42,.66)+vec3(.0,.01,.05),夜); gl_FragColor=vec4(c,1.);
}`.replace(/[^\x00-\x7f]+/g, (字) => 'v_' + [...字].map((c) => c.codePointAt(0).toString(36)).join('_') + 'z');
const 暗名 = (字) => 'v_' + [...字].map((c) => c.codePointAt(0).toString(36)).join('_') + 'z';

const 海 = (() => {
  const 底 = document.querySelector('#海底'), 面 = document.querySelector('#海面'), g = 面.getContext('2d'), gl = 底.getContext('webgl', { antialias: false });
  const W = 2880, H = 1440, 转 = Math.PI / 180; let 离岸, 起伏, 风数, 就绪 = false, 位 = {};
  const 折 = (x) => ((x + 180) % 360 + 360) % 360 - 180, 短 = (a, b) => 折(b - a);
  const 编 = (类, 文) => { const s = gl.createShader(类); gl.shaderSource(s, 文); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
  const 载 = (源) => new Promise((好, 坏) => { const i = new Image(); i.onload = () => 好(i); i.onerror = 坏; i.src = 源; });
  const 像 = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
  const 备 = (async () => {
    const [图, 风] = await Promise.all([载(图源.海陆), 载(图源.风)]);
    const a = 像(图), b = 像(风); 离岸 = new Uint8Array(W * H); 起伏 = new Uint8Array(W * H); for (let i = 0; i < 离岸.length; i++) { 离岸[i] = a[i * 4]; 起伏[i] = Math.round(a[i * 4 + 1] / 60); } 布景(); 风数 = b;
    const p = gl.createProgram(); gl.attachShader(p, 编(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); gl.attachShader(p, 编(gl.FRAGMENT_SHADER, 着色)); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
    [图, 风].forEach((i, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, i); for (const 边 of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, 边, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); });
    for (const 名 of ['尺', '心', '每点', '时', '月', '纬缩', '夜', '图', '风图', '暴', '暴数']) 位[名] = gl.getUniformLocation(p, 暗名(名) + (名 === '暴' ? '[0]' : '')); gl.uniform1i(位.图, 0); gl.uniform1i(位.风图, 1); 就绪 = true;
  })();
  const 格 = (x, y) => Math.max(0, Math.min(H - 1, Math.floor((90 - y) * 8))) * W + ((Math.floor((x + 180) * 8) % W) + W) % W;
  const 岸 = (x, y) => (离岸[格(x, y)] - 128) / 8; // 正：离岸几格；负：在陆上
  const 风在 = (x, y, 月) => { const i = ((Math.floor(月) % 12) * 90 + Math.max(0, Math.min(89, Math.floor((90 - y) / 2)))) * 180 + ((Math.floor((x + 180) / 2) % 180) + 180) % 180; return [(风数[i * 4] - 128) / 8, (风数[i * 4 + 1] - 128) / 8]; };

  // ── 找路：在四分之一度的格子上走，尽量离岸远一点 ──
  const w = 1440, h = 720, 缓 = new Map(); let 价海;
  const 建 = () => { 价海 = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let 水 = 0, 深 = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = 离岸[(y * 2 + b) * W + x * 2 + a] - 128; if (v > 0) { 水++; 深 = Math.max(深, v); } } const 纬 = 90 - y / 4; 价海[y * w + x] = 水 >= 2 && 纬 < 70 && 纬 > -60 ? 1 + 1.6 / (1 + 深 / 8) + (4 - 水) * 6 : 0; } };
  const 靠海 = ([x, y]) => { const cx = Math.floor((x + 180) * 4), cy = Math.floor((90 - y) * 4); for (let r = 0; r < 14; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r) { const i = (cy + b) * w + (cx + a + w) % w; if (价海[i]) return i; } return -1; };
  // 窄海峡里格子中心可能是陆地：取这一格里离岸最远的水面；每一步沿途都得是水
  const 心点 = (i) => { const x = (i % w + .5) / 4 - 180, y = 90 - (((i / w) | 0) + .5) / 4; return 岸(x, y) > 0 ? [x, y] : [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [x + a / 16, y + b / 16]).reduce((m, q) => 岸(...q) > 岸(...m) ? q : m); };
  const 是水 = (a, b) => { const dx = 短(a[0], b[0]); for (let f = 0; f <= 1; f += .05) if (岸(a[0] + dx * f, a[1] + (b[1] - a[1]) * f) <= 0) return false; return true; };
  function 找路(甲, 乙) {
    if (!价海) 建(); const s = 靠海(甲), t = 靠海(乙); if (s < 0 || t < 0) return null; const 键 = s + '>' + t; if (缓.has(键)) return 缓.get(键);
    const 距 = new Float32Array(w * h).fill(Infinity), 从 = new Int32Array(w * h).fill(-1), 堆 = [], 值 = [], tx = t % w, ty = (t / w) | 0;
    const 估 = (i) => { const x = i % w, y = (i / w) | 0, dx = Math.min(Math.abs(x - tx), w - Math.abs(x - tx)) * .55, dy = Math.abs(y - ty); return Math.max(dx, dy); };
    const 入 = (i, v) => { let k = 堆.length; 堆.push(i); 值.push(v); while (k) { const p = (k - 1) >> 1; if (值[p] <= v) break; 堆[k] = 堆[p]; 值[k] = 值[p]; k = p; } 堆[k] = i; 值[k] = v; };
    const 出 = () => { const r = 堆[0], i = 堆.pop(), v = 值.pop(); if (堆.length) { let k = 0; for (;;) { let c = k * 2 + 1; if (c >= 堆.length) break; if (c + 1 < 堆.length && 值[c + 1] < 值[c]) c++; if (值[c] >= v) break; 堆[k] = 堆[c]; 值[k] = 值[c]; k = c; } 堆[k] = i; 值[k] = v; } return r; };
    const 完 = new Uint8Array(w * h); 距[s] = 0; 入(s, 估(s));
    while (堆.length) { const i = 出(); if (i === t) break; if (完[i]) continue; 完[i] = 1; const x = i % w, y = (i / w) | 0, 缩 = Math.max(.3, Math.cos((90 - y / 4) * 转));
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { if (!a && !b) continue; const yy = y + b; if (yy < 0 || yy >= h) continue; const j = yy * w + (x + a + w) % w; if (!价海[j]) continue; if (a && b && (!价海[y * w + (x + a + w) % w] || !价海[yy * w + x])) continue; const v = 距[i] + Math.hypot(a * 缩, b) * 价海[j]; if (v < 距[j] && (价海[i] + 价海[j] < 5 || 是水(心点(i), 心点(j)))) { 距[j] = v; 从[j] = i; 入(j, v + 估(j)); } } }
    if (从[t] < 0 && s !== t) { 缓.set(键, null); return null; }
    let 点 = []; for (let i = t; i >= 0; i = 从[i]) 点.push(心点(i)); 点.reverse();
    for (let k = 1; k < 点.length; k++) 点[k][0] = 点[k - 1][0] + 短(点[k - 1][0], 点[k][0]); // 过国际日期变更线也连着
    for (let 遍 = 0; 遍 < 8; 遍++) for (let k = 1; k < 点.length - 1; k++) { const [a, p, b] = [点[k - 1], 点[k], 点[k + 1]], m = [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4]; if (岸(...m) > .4 && 是水(a, m) && 是水(m, b)) 点[k] = m; }
    const 长 = [0]; for (let k = 1; k < 点.length; k++) 长.push(长[k - 1] + Math.hypot((点[k][0] - 点[k - 1][0]) * Math.cos(点[k][1] * 转), 点[k][1] - 点[k - 1][1]));
    const 果 = { 点, 长, 总: 长.at(-1) }; 缓.set(键, 果); return 果;
  }
  const 处 = (路, s) => { let a = 0, b = 路.长.length - 1; s = Math.max(0, Math.min(路.总, s)); while (b - a > 1) { const m = (a + b) >> 1; 路.长[m] <= s ? a = m : b = m; } const f = (s - 路.长[a]) / (路.长[b] - 路.长[a] || 1); return [路.点[a][0] + (路.点[b][0] - 路.点[a][0]) * f, 路.点[a][1] + (路.点[b][1] - 路.点[a][1]) * f, 路.点[b][0] - 路.点[a][0]]; };

  // ── 山、树、动物：山照真实地形，树和动物照各地的气候与物产 ──
  let 景 = [];
  const 窗 = (x, a, b) => x > a && x < b, 干 = (x, y) => 窗(x, -17, 73) && 窗(y, 16, 32.5) || 窗(x, 55, 108) && 窗(y, 37.5, 45.5) || 窗(x, 13, 24) && 窗(y, -29, -18) || 窗(x, 116, 142) && 窗(y, -30, -19) || 窗(x, -116, -103) && 窗(y, 26, 37) || 窗(x, -72, -68) && 窗(y, -27, -18);
  function 布景() {
    const 城处 = Object.values(本体.地).map((地) => 地.位置), 近城 = (x, y, r = 3.4) => 城处.some(([a, b]) => Math.hypot(短(a, x) * Math.cos(y * 转), (y - b) * 1.35) < r), 陆 = (x, y) => [[0, 0], [-.7, 0], [.7, 0], [0, .5]].every(([a, b]) => 岸(x + a, y + b) < 0);
    const 近兽 = (x, y) => 画具.栖.some(([, a, b]) => Math.hypot(短(a, x) * Math.cos(y * 转), y - b) < 1.7);
    for (const [名, x, y, 大] of 画具.栖) if (岸(x, y) < 0) 景.push({ 键: '兽' + 名, 内: 画具.动物[名], x, y, 远: !!大, 兽: 1, k: .92, 相: x });
    let n = 0; for (let y = 75; y > -56; y -= 1.7) for (let x = -180; x < 180; x += 2.1 / Math.max(.35, Math.cos(y * 转))) {
      n++; const a = 抖(n), b = 抖(n + .37), c = 抖(n + .71), X = x + a * 1.2, Y = y + b * .9; if (!陆(X, Y) || 近城(X, Y) || 近兽(X, Y)) continue;
      let 高 = 0, 雪 = 0, 丘 = 0, 低 = 9, 顶 = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const h = 起伏[格(X + i * .3, Y + j * .25)]; if (岸(X + i * .3, Y + j * .25) < 0) { if (h >= 1) 丘++; if (h >= 2) 高++; if (h >= 3) 雪++; 低 = Math.min(低, h); 顶 = Math.max(顶, h); } }
      const 陡 = 顶 - 低; // 高原平坦，不算山；有起伏才算
      const 纬 = Math.abs(Y), 放 = (名, k, 远) => 景.push({ 键: 名, 内: 画具.景物[名], x: X, y: Y, k, 远 });
      if (雪 > 6 && c < .8 && (纬 > 25 || 顶 > 3) || 高 > 9 && 陡 && 纬 > 58 && c < .6) 放('雪山' + (n % 2), .8 + a * .4, 雪 > 6 && n % (X < -30 ? Y > 15 ? 13 : 6 : 9) === 0); else if (高 > 4 && 陡 > 0 && c < .75) 放('山' + (n % 3), .72 + b * .35 + (高 > 12 ? .1 : 0), 陡 > 1 && n % 9 === 0); else if (丘 > 7 && 陡 > 0 && c < .3) 放('山' + (n % 3), .5 + b * .15, 0);
      else if (干(X, Y)) { if (c < .22) 放(X < -30 ? '仙人掌' : '沙丘', .8 + a * .3, 0); else if (c < .25 && X > -20 && X < 75) 放('棕林', .8, 0); }
      else if (纬 > 69) continue; else if (纬 > 52) { if (c < .52) 放('杉林', .8 + a * .3, n % 13 === 0); }
      else if (纬 < 11 && !窗(X, 24, 52)) { if (c < .66) 放(c < .12 ? '棕林' : '雨林', .85 + a * .3, n % 11 === 0); }
      else if (窗(X, -17, 52) && 窗(Y, -26, 16)) { if (c < .38) 放('草树', .85 + a * .3, 0); }
      else if (c < .48) 放(纬 < 24 && c < .1 ? '棕林' : '林' + (n % 2), .8 + a * .3, n % 13 === 0);
    }
    景.sort((a, b) => b.y - a.y);
  }
  function 景画(例) { const 大 = (态.观 ? .5 : .95) * 例; for (const 件 of 景) { if (态.观 && !件.远) continue; const [x, y] = 屏([件.x, 件.y]); if (x < -40 || x > 宽 + 40 || y < -10 || y > 高 + 50) continue; const 图 = 取图(件.键, 件.内, 76, 66, [36, 58]); if (件.兽) { const 动 = Math.sin(态.时 * 1.6 + 件.相); g.save(); g.translate(x, y); g.scale(Math.sin(态.时 * .13 + 件.相) > 0 ? 1 : -1, 1 + 动 * .025); 贴(图, 0, 0, 大 * 件.k * (态.观 ? 1.15 : 1)); g.restore(); } else 贴(图, x, y, 大 * 件.k); } }

  // ── 画布上的活物 ──
  const 态 = { 开: false, 船: [0, 0], 心: [0, 0], 每点: .05, 要每点: .05, 路: null, 走: 0, 目: null, 时: 0, 季分: 0, 暴: [], 鸟: [], 鲸: [], 迹: [], 朝: 1, 钟: null, 观: false };
  let 宽, 高, 比; const 量 = () => { const r = 底.parentElement.getBoundingClientRect(); 宽 = Math.max(1, r.width); 高 = Math.max(1, r.height); 比 = Math.min(1.5, devicePixelRatio || 1); 底.width = 宽 * 比; 底.height = 高 * 比; 面.width = 宽 * 2; 面.height = 高 * 2; gl.viewport(0, 0, 底.width, 底.height); };
  addEventListener('resize', () => 态.开 && 量());
  const 缩 = () => Math.cos(态.心[1] * 转 * (态.观 ? 0 : 1)), 屏 = ([x, y]) => [宽 / 2 + 短(态.心[0], x) * 缩() / 态.每点, 高 / 2 - (y - 态.心[1]) / 态.每点], 地 = (px, py) => [折(态.心[0] + (px - 宽 / 2) * 态.每点 / 缩()), 态.心[1] - (py - 高 / 2) * 态.每点];
  const 月 = () => ((世.季 % 4) * 3 + 态.季分 * 3 + 2) % 12; // 春季从三月算起
  const 在暴里 = ([x, y]) => 态.暴.reduce((m, b) => Math.max(m, b.强 * Math.max(0, 1 - Math.hypot(短(b.x, x) * Math.cos(y * 转), y - b.y) / b.r)), 0);
  // 船和城都用画具画好，存成图
  const 图库 = new Map(), 取图 = (键, 内, 宽, 高, 心) => { let i = 图库.get(键); if (!i) { i = new Image(); i.src = 画具.图(内(), 宽, 高, 3, 心, 1); i.规 = [宽, 高, 心]; 图库.set(键, i); } return i; };
  const 贴 = (i, x, y, 大) => { if (i.complete && i.naturalWidth) g.drawImage(i, x - i.规[2][0] * 大, y - i.规[2][1] * 大, i.规[0] * 大, i.规[1] * 大); };
  function 船画(x, y, 大, 朝, 种, 晃, 货色, 帆) { g.save(); g.translate(x, y); g.scale(朝, 1); g.rotate(晃); 贴(取图(种 + (帆 ?? ''), () => 画具.船[种](...(帆 ?? [])), 156, 116, [74, 98]), 0, 0, 大 * .6); if (货色 && !态.观) 贴(取图('货' + 货色, () => 画具.货[货色], 48, 44, [24, 38]), -3 * 大, -5 * 大, 大 * .4); g.restore(); }
  // 城：地标居中，人越多，周围房子越多
  const 摆 = [[-44, 10], [46, 8], [-26, 24], [28, 24], [0, 30], [-58, 24], [60, 24], [-44, 38], [44, 38], [-14, 42], [16, 44]];
  function 城画(地名, x, y, k) {
    const s = 画具.样子(地名), 年 = 年份(本体, 世), 成 = 年 >= 1710, 数 = 态.观 ? 0 : Math.min(摆.length, Math.round(世.人口[地名] / 1.6)), 列 = 街[地名] ?? 街.伦敦, 大 = (态.观 ? .42 : .74) * k;
    贴(取图('标' + 地名 + 成, () => s.标(年), 150, 150, [72, 118]), x, y, 大);
    摆.slice(0, 数).map((p, i) => [...p, 列[i % 列.length]]).sort((a, b) => a[1] - b[1]).forEach(([dx, dy, n]) => 贴(取图('屋' + 地名 + n, s.屋[n], 80, 80, [40, 58]), x + dx * 大, y + dy * 大, 大 * .82));
    return y + (态.观 ? 19 : 58) * 大 + 14 * k;
  }
  function 步(dt) {
    态.时 += dt; 态.季分 += dt / 一季秒;
    if (态.季分 >= 1) { 态.季分 -= 1; 过一季(本体, 世); }
    const m = Math.floor(月()) + 1; // 风暴按本体里的“天气”生灭
    for (const 定 of Object.values(本体.天气)) if (态.暴.length < 6 && 定.月.includes(m) && Math.random() < 定.常见 * dt * .25) { const [a, b, c, d] = 定.范围; const x = a + Math.random() * (c - a), y = b + Math.random() * (d - b); if (岸(x, y) > 6) 态.暴.push({ x, y, r: 4 + Math.random() * 4, 命: 0, 长: 12 + Math.random() * 10, 强: 0 }); }
    for (const b of 态.暴) { b.命 += dt; b.强 = Math.min(1, b.命 / 3, (b.长 - b.命) / 3); const f = 风在(b.x, b.y, 月()); b.x += f[0] * dt * .06; b.y += f[1] * dt * .06; if (岸(b.x, b.y) < 0) b.长 -= dt * 2; } 态.暴 = 态.暴.filter((b) => b.命 < b.长);
    if (态.路) {
      const p = 处(态.路, 态.走), q = 处(态.路, 态.走 + .3), dx = q[0] - p[0], dy = q[1] - p[1];
      态.走 += dt * (态.速 ?? 船速) * 风力(p, dx, dy, 月()) * (1 - .5 * 在暴里([折(p[0]), p[1]])); 态.船 = [折(p[0]), p[1]]; if (Math.abs(dx) > .01) 态.朝 = dx > 0 ? 1 : -1;
      if (态.走 >= 态.路.总) { const 到 = 态.目; 态.路 = null; if (到) return 态.到港(到); }
    }
    const k = 1 - Math.exp(-dt * 3); if (态.观) { 态.心[0] = 折(态.心[0] + 短(态.心[0], 40) * k); 态.心[1] += (12 - 态.心[1]) * k; } else { 态.心[0] = 折(态.心[0] + 短(态.心[0], 态.船[0]) * k); 态.心[1] += (态.船[1] - 态.心[1]) * k; }
    态.要每点 = 态.观 ? Math.max(360 / 宽, 128 / 高) * .92 : 30 / Math.max(宽, 高 * 1.5); 态.每点 += (态.要每点 - 态.每点) * k;
    const 近岸 = 岸(...态.船); // 有鸟，就是快到陆地了
    if (!态.观 && 态.鸟.length < (近岸 < 14 ? 14 : 2) && Math.random() < dt * (近岸 < 14 ? 1.6 : .1)) { const [bx, by] = 地(-30, Math.random() * 高), 群 = 3 + Math.random() * 4 | 0; for (let i = 0; i < 群; i++) 态.鸟.push({ x: bx - i * .5, y: by + (i % 2 ? 1 : -1) * i * .28, vx: 1.9 + Math.random() * .2, vy: Math.random() * .6 - .3, 相: Math.random() * 6, 龄: 0 }); }
    for (const b of 态.鸟) { b.龄 += dt; b.x += b.vx * dt * 1.6; b.y += (b.vy + Math.sin(态.时 + b.相) * .2) * dt; } 态.鸟 = 态.鸟.filter((b) => b.龄 < 26 && Math.abs(短(态.船[0], b.x)) < 26);
    if (!态.观 && 近岸 > 5 && 态.鲸.length < 2 && Math.random() < dt * .2) { const a = 宽 * (.1 + Math.random() * .8), b = 高 * (.15 + Math.random() * .7), p = 地(a, b); if (Math.hypot(a - 宽 / 2, b - 高 / 2) > 130 && 岸(...p) > 4) 态.鲸.push({ p, 龄: 0, 豚: Math.random() < .5 }); } for (const b of 态.鲸) b.龄 += dt; 态.鲸 = 态.鲸.filter((b) => b.龄 < 5);
    if (态.路) 态.迹.push({ p: [...态.船], 龄: 0, 偏: Math.random() * 2 - 1 }); for (const t of 态.迹) t.龄 += dt; 态.迹 = 态.迹.filter((t) => t.龄 < 2.4);
  }
  function 绘() {
    gl.uniform2f(位.尺, 底.width, 底.height); gl.uniform2f(位.心, ...态.心); gl.uniform1f(位.每点, 态.每点 / 比); gl.uniform1f(位.时, 态.时); gl.uniform1f(位.月, 月()); gl.uniform1f(位.纬缩, 缩());
    const 夜 = Math.max(0, -Math.cos(态.时 / 一天秒 * 6.283) - .35) * 1.1; gl.uniform1f(位.夜, 态.观 ? 0 : 夜 * .8); const v = new Float32Array(24); 态.暴.forEach((b, i) => v.set([态.心[0] + 短(态.心[0], b.x), b.y, b.r, b.强], i * 4)); gl.uniform4fv(位.暴, v); gl.uniform1f(位.暴数, 态.暴.length); gl.drawArrays(gl.TRIANGLES, 0, 3);
    g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 宽, 高); const 例 = Math.max(.62, Math.min(1.5, 宽 / 844)), 小 = (态.观 ? .5 : 1) * 例;
    景画(例);
    if (态.路) { g.fillStyle = '#fff8'; for (let s = 态.走 + 1; s < 态.路.总; s += 态.观 ? 3 : 1) { const p = 处(态.路, s), [x, y] = 屏(p); if (x > 0 && x < 宽) { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); } } }
    for (const t of 态.迹) { const [x, y] = 屏(t.p); g.fillStyle = `rgba(255,255,255,${.5 * (1 - t.龄 / 2.4) * 小})`; g.beginPath(); g.ellipse(x, y + 7 + t.偏 * t.龄 * 4, 2 + t.龄 * 3, 1 + t.龄 * 1.2, 0, 0, 7); g.fill(); }
    if (!态.观) for (const b of 态.鲸) { const [x, y] = 屏(b.p), t = b.龄 / 5, 起 = Math.sin(t * 3.14); g.save();
      if (b.豚) { for (let i = 0; i < 3; i++) { const u = (b.龄 * .8 + i * .22) % 1, px = x + (b.龄 * 16 + i * 26 + u * 10) * 例, h = Math.sin(u * 3.14) * 16 * 例; g.globalAlpha = Math.min(1, Math.sin(u * 3.14) * 2) * Math.min(1, 起 * 3); g.save(); g.translate(px, y - h + i * 7 * 例); g.rotate((u - .5) * 1.3); 贴(取图('豚', 画具.动物.海豚, 76, 66, [36, 58]), 0, 0, .8 * 例); g.restore(); } }
      else { g.beginPath(); g.rect(x - 60 * 例, y - 70 * 例, 120 * 例, 72 * 例); g.clip(); 贴(取图('鲸', 画具.动物.鲸, 76, 66, [36, 58]), x, y + (1 - 起) * 26 * 例, 1.15 * 例); g.strokeStyle = `rgba(255,255,255,${起})`; g.lineWidth = 2.4 * 例; g.beginPath(); for (const d of [-9, 9]) { g.moveTo(x + 12 * 例, y - 22 * 例 * 起); g.quadraticCurveTo(x + 12 * 例, y - 50 * 例 * 起, x + (12 + d) * 例, y - 44 * 例 * 起); } g.stroke(); }
      g.restore(); g.strokeStyle = `rgba(255,255,255,${起 * .8})`; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y + 3 * 例, 34 * 例, 5 * 例, 0, .2, 2.9); g.stroke(); }
    // 经济里“在途的货”，就是海上看得见的商船
    const 队 = new Map(); for (const 件 of 世.在途) { if (本体.路[件.路].走 !== '海') continue; const 键 = 件.路 + '|' + 件.到 + '|' + 件.到季, 有 = 队.get(键); if (!有 || 有.量 < 件.量) 队.set(键, 件); }
    for (const [键, 件] of 队) { if (件.量 < .15) continue; const 定 = 本体.路[件.路], 路 = 态.线[定.连着.find((地) => 地 !== 件.到) + 件.到]; if (!路) continue; const 码 = [...键].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7), 进 = 1 - (件.到季 - 世.季 - 态.季分) / 定.几季 + (码 % 9 - 4) * .012; if (进 < .02 || 进 > .98) continue; const p = 处(路, 进 * 路.总), 偏 = (码 & 16 ? 1 : -1) * (.8 + (码 % 5) * .2), 正 = 岸(p[0], p[1] + 偏) > 1 ? 偏 : 0, [x, y] = 屏([p[0], p[1] + 正]); if (x < -30 || x > 宽 + 30 || y < -30 || y > 高 + 30) continue; 船画(x, y, 小 * .72, p[2] >= 0 ? 1 : -1, 画具.样子(定.连着.find((地) => 地 !== 件.到)).船, Math.sin(态.时 * 1.4 + 码 % 6) * .05, 件.物); }
    for (const 事 of 世.事) if (本体.路[事.处]?.走 === '海') { const [a, b] = 本体.路[事.处].连着, 路 = 态.线[a + b]; if (!路) continue; const [x, y] = 屏(处(路, 路.总 * .5)); 船画(x - 22 * 小, y, 小 * .8, 1, '英船', .04, null, ['#f3c9b8', '#cf9a86']); 船画(x + 24 * 小, y + 5, 小 * .8, -1, '英船', -.04, null, ['#cfdbe6', '#9fb2c4']); for (let i = 0; i < 6; i++) { const t = (态.时 * .5 + i / 6) % 1; g.fillStyle = `rgba(70,66,66,${.55 * (1 - t)})`; g.beginPath(); g.arc(x + Math.sin(i * 9) * 14 * 小, y - 14 - t * 26 * 小, (4 + t * 9) * 小, 0, 7); g.fill(); } if (Math.sin(态.时 * 9) > .7) { g.fillStyle = '#ffc35a'; g.beginPath(); g.arc(x, y - 5, 5 * 小, 0, 7); g.fill(); } }
    for (const [地名, 定] of Object.entries(本体.地)) { const [x, y] = 屏(定.位置); if (x < -120 || x > 宽 + 120 || y < -120 || y > 高 + 120) continue; const 底 = 城画(地名, x, y, 例); g.font = `600 ${(态.观 ? 13 : 16) * Math.max(.8, 例)}px "Songti SC","Noto Serif CJK SC",serif`; g.textAlign = 'center'; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#f6f0e2'; g.strokeText(地名, x, 底); g.fillStyle = 画具.墨; g.fillText(地名, x, 底); }
    { const [x, y] = 屏(态.船), 狂 = 在暴里(态.船); 船画(x, y, (态.观 ? .7 : 1.15) * 例, 态.朝, '福船', Math.sin(态.时 * (1.6 + 狂 * 2)) * (.05 + 狂 * .2), null, ['#f08a2e', '#c4611c']); }
    g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.lineCap = 'round'; if (!态.观) for (const b of 态.鸟) { const [x, y] = 屏([b.x, b.y]), f = Math.sin(态.时 * 7 + b.相) * 3.4; g.strokeStyle = '#1b2a3344'; g.beginPath(); g.moveTo(x - 6 + 9, y - f + 20); g.quadraticCurveTo(x - 2 + 9, y - 3 + 20, x + 9, y + 20); g.quadraticCurveTo(x + 2 + 9, y - 3 + 20, x + 6 + 9, y - f + 20); g.stroke(); g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(x - 7, y - f); g.quadraticCurveTo(x - 2, y - 3, x, y); g.quadraticCurveTo(x + 2, y - 3, x + 7, y - f); g.stroke(); }
    if (!态.观 && 夜 > .02) { g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(24,30,78,${Math.min(.5, 夜 * .5)})`; g.fillRect(0, 0, 宽, 高); g.restore(); }
    { const x = 宽 - 34, y = 高 - 34; g.fillStyle = '#0b1b2888'; g.beginPath(); g.arc(x, y, 21, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); if (态.观) { g.moveTo(x - 10, y); g.lineTo(x + 10, y); g.moveTo(x, y - 10); g.lineTo(x, y + 10); } else { g.arc(x, y, 11, 0, 7); g.moveTo(x - 11, y); g.lineTo(x + 11, y); g.ellipse(x, y, 5, 11, 0, 0, 7); } g.stroke(); }
  }
  let 上 = 0, 号 = 0; const 环 = (t) => { if (!态.开) return; const dt = Math.min(.05, (t - 上) / 1000 || 0); 上 = t; 步(dt); if (态.开) { 绘(); 号 = requestAnimationFrame(环); } };
  // 顺风快、逆风慢，但一条路一年里来回平均，正好是路牌上的季数
  const 风力 = (p, dx, dy, 月) => { const f = 风在(折(p[0]), p[1], 月), l = Math.hypot(dx, dy) || 1; return Math.max(.45, Math.min(1.5, 1 + (f[0] * dx + f[1] * dy) / l * .07)); };
  const 速表 = new Map(), 配速 = (定) => { if (速表.has(定)) return 速表.get(定); let 用 = 0; for (const [a, b] of 两头(定)) { const 路 = 态.线[a + b]; for (let s = 0; s < 路.总; s += 1) { const p = 处(路, s), q = 处(路, s + .3); for (let m = 0; m < 12; m++) 用 += 1 / 风力(p, q[0] - p[0], q[1] - p[1], m) / 24; } } const v = 用 / (定.几季 * 一季秒); 速表.set(定, v); return v; };
  const 去 = (点, 名) => { const 路 = 找路(态.船, 点); if (!路 || 路.总 < .3 && !名) return false; 态.路 = 路; 态.走 = 0; 态.目 = 名 ?? null; if (名 && 名 !== 我.在) { const 定 = Object.values(本体.路).find((r) => r.走 === '海' && r.连着.includes(我.在) && r.连着.includes(名)); 态.速 = 定 ? 配速(定) : 船速; } return true; };
  面.addEventListener('click', (e) => { const r = 面.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (Math.hypot(x - 宽 + 34, y - 高 + 34) < 28) { 态.观 = !态.观; return; } let 港, 近 = 38; for (const [名, 定] of Object.entries(本体.地)) { const [a, b] = 屏(定.位置), d = Math.hypot(a - x, b - 4 - y); if (d < 近) { 近 = d; 港 = 名; } } if (港) { if (!路们().some((路) => 路.走 === '海' && 路.到 === 港 && 路.断)) 去(本体.地[港].位置, 港); } else { const p = 地(x, y); if (Math.abs(p[1]) < 80 && 岸(...p) > 0) 去(p); } });
  return { 态, 备, 去, 找路, 岸, 风在, 步, 绘, 好了: () => 就绪,
    async 出海(从, 往, 到港) { await 备; 态.线 ??= Object.fromEntries(Object.values(本体.路).filter((路) => 路.走 === '海').flatMap((路) => 两头(路).map(([a, b]) => [a + b, 找路(本体.地[a].位置, 本体.地[b].位置)]))); const p = 找路(本体.地[从].位置, 本体.地[从].位置)?.点[0] ?? 本体.地[从].位置; Object.assign(态, { 船: [...p], 心: [...p], 开: true, 迹: [], 鸟: [], 鲸: [], 观: false, 到港: (名) => { 态.开 = false; cancelAnimationFrame(号); 到港(名); } }); 量(); 态.每点 = 30 / Math.max(宽, 高 * 1.5); 去(本体.地[往].位置, 往); 上 = performance.now(); 号 = requestAnimationFrame(环); } };
})();
