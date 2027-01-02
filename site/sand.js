/* IncrediCam sand.
   Every grain on screen is one cell with one flat pigment from the app icon.
   Grains travel with the wind; the dunes decide which pigment the light finds. */
(() => {
  'use strict';
  const canvas = document.getElementById('sand');
  if (!canvas || matchMedia('(forced-colors: active)').matches) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const windows = [...document.querySelectorAll('[data-sand]')];

  const vertex = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const fragment = `
  precision highp float;
  uniform vec2 size;      // css pixels
  uniform float density;  // canvas pixels per css pixel
  uniform float grain;    // css pixels per grain
  uniform float time;

  const vec3 UMBER  = vec3(.196,.126,.106);
  const vec3 RUST   = vec3(.769,.278,.149);
  const vec3 ORANGE = vec3(.961,.471,.200);
  const vec3 YELLOW = vec3(1.,.769,.314);

  float hash(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
  vec2 hash2(vec2 p){ vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); a+=dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
  float noise(vec2 p){
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
  }

  // Dune coordinates: whole numbers are crests, the slope climbs towards them.
  float dune(vec2 c){
    vec2 q=(c-.5*size)/max(620.,.5*(size.x+size.y)*.86);
    if(size.x<size.y) q=(c-.5*size)/620.;
    float turn=size.x<size.y?.92:.50;
    float along=q.x*cos(turn)+q.y*sin(turn);
    float across=-q.x*sin(turn)+q.y*cos(turn);
    across+=.155*sin(along*2.7+.35*sin(time*.11)+.4)
          +.050*sin(along*6.1-time*.10+1.7)
          +.014*sin(along*15.+time*.17);
    return across*(size.x<size.y?1.02:1.06)+(size.x<size.y?.76:.66)+.03*sin(time*.13);
  }

  // Light on the sand, 0 (shade) to 3 (full sun).
  float light(vec2 c,float d){
    float f=fract(d), row=floor(d);
    float climb=smoothstep(.10,1.,f);
    float sun=pow(climb,1.55)*3.15;
    sun*=row==0.?1.:.66;
    // Wind ripples run along the slope and fade out in the shade.
    float wander=noise(c*.0042)*4.6+noise(c*.017+7.)*1.1;
    float r=fract(d*23.+wander-time*.055);
    float ripple=smoothstep(0.,.72,r)*(1.-smoothstep(.80,1.,r));
    sun+=(ripple-.45)*1.15*smoothstep(.18,.6,f)*(1.-.55*smoothstep(.86,1.,f));
    return sun;
  }

  void main(){
    vec2 c=vec2(gl_FragCoord.x,gl_FragCoord.y)/density;
    vec2 wind=vec2(13.,5.2)*time;
    vec2 sway=7.*vec2(sin(c.y*.011+time*.31),sin(c.x*.009-time*.27));
    vec2 m=(c-wind-sway)/grain;
    vec2 cell=floor(m), f=fract(m);
    // The grain that owns this pixel.
    float near=9.; vec2 own=cell, spot=vec2(0.);
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 o=vec2(float(x),float(y));
      vec2 h=o+.12+.76*hash2(mod(cell+o,2048.))-f;
      float e=dot(h,h);
      if(e<near){near=e;own=cell+o;spot=h;}
    }
    own=mod(own,2048.);
    vec2 at=c+spot*grain;
    float d=dune(at), a=hash(own+3.1), b=hash(own+71.7);
    float l=light(at,d);
    // The foot of the dune lies in shade, so the lettering there stays readable.
    l-=3.1*(1.-smoothstep(.10,.50,at.y/size.y+(size.x<size.y?0.:.10*(at.x/size.x-.35))));
    // Uneven grains: most follow the light, a few are always out of place.
    l=max(l,-.25);
    l+=(a-.5)*1.25+(b>.975?1.2:0.)-(b<.05?1.1:0.);
    vec3 col=l<.62?UMBER:l<1.55?RUST:l<2.42?ORANGE:YELLOW;
    float facet=hash(own+19.9);
    col*=.84+.28*facet;
    if(l<.62) col*=.80+.36*a;
    col*=1.-(density<1.5?.16:.34)*smoothstep(.16,.62,near);

    // Loose sand carried over the crest into the shade.
    vec2 gustDir=normalize(vec2(1.,.40));
    float gust=noise(vec2(dot(c,gustDir)*.004-time*.42,dot(c,vec2(-gustDir.y,gustDir.x))*.016));
    float fd=fract(dune(c)+1.);
    float lee=1.-smoothstep(.0,.42,fd);
    vec2 w=(c-gustDir*time*118.-3.*sin(c.yx*.03+time))/(grain*1.9);
    vec2 wc=floor(w), wf=fract(w)-.5;
    vec2 wo=(hash2(mod(wc,2048.)+5.)-.5)*.5;
    float fly=step(1.-(.02+.26*lee*lee)*smoothstep(.46,.80,gust),hash(mod(wc,2048.)+41.));
    fly*=1.-smoothstep(.05,.075,dot(wf-wo,wf-wo));
    col=mix(col,mix(ORANGE,YELLOW,hash(wc+2.))*.94,fly*(.35+.65*lee));

    gl_FragColor=vec4(col,1.);
  }`;

  let gl, where = {}, frame = 0, clock = 21, last = 0, stale = true;

  const compile = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  };
  const measure = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const density = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (w * h)));
    canvas.width = Math.round(w * density); canvas.height = Math.round(h * density);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(where.size, w, h);
    gl.uniform1f(where.density, density);
    gl.uniform1f(where.grain, w < 700 ? 1.75 : 2.1);
    stale = false;
  };
  const draw = () => { if (stale) measure(); gl.uniform1f(where.time, clock); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const inView = () => windows.some(el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
  const tick = now => {
    frame = requestAnimationFrame(tick);
    if (now - last < 32) return;              // 30 frames are plenty for sand
    const step = Math.min((now - last) / 1000, .1); last = now;
    if (!inView()) return;
    clock += step; draw();
  };
  const run = () => {
    cancelAnimationFrame(frame);
    if (!gl || gl.isContextLost()) return;
    draw(); canvas.classList.add('on');
    if (!still.matches && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); }
  };
  const start = () => {
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return;
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, 'p');
    const p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['size', 'density', 'grain', 'time']) where[n] = gl.getUniformLocation(program, n);
    stale = true; run();
  };
  try {
    start();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(frame); canvas.classList.remove('on'); });
    canvas.addEventListener('webglcontextrestored', start);
    document.addEventListener('visibilitychange', run);
    still.addEventListener('change', run);
    new ResizeObserver(() => { stale = true; if (gl && still.matches) draw(); }).observe(canvas);
  } catch (e) { cancelAnimationFrame(frame); canvas.classList.remove('on'); console.warn(e); }
})();
