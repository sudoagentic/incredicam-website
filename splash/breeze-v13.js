/* IncrediCam / Breeze — V11 full-bleed optical fold with a gentle travelling ripple. */
(() => {
  'use strict';
  const canvas=document.querySelector('#photonic');
  const stage=document.querySelector('.plate');
  if (!canvas || !stage || !window.matchMedia) return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  if(matchMedia('(forced-colors: active)').matches) return;
  let gl, program, timeLoc, sizeLoc, buffer, indexBuffer, indexCount, raf=0, elapsed=0, lastDraw=0, resizeDirty=true, running=false;
  const vs=`
  precision highp float;
  attribute vec2 position;
  uniform vec2 resolution;
  uniform float time;
  varying vec2 materialUV;
  varying vec3 surfacePosition;
  varying vec3 surfaceNormal;
  varying float crest;
  varying float phaseV;
  varying float directionalFold;
  // A continuous blanket surface with a dominant diagonal fold and the
  // secondary moving folds that give the cloth its shifting deep troughs.
  vec3 fabric(vec2 q) {
    float along=dot(q,vec2(.72,.69)), across=dot(q,vec2(-.69,.72));
    float drift=.22*sin(time*.54);
    float breeze=.16*(sin(along*4.15-time*1.32)-sin(along*4.15));
    float primary=4.15*across+.92*sin(1.87*along+drift)
        +.41*sin(3.37*along+.13*sin(time*.68))+drift+breeze;
    float longEnvelope=.77+.23*sin(1.38*along+.84+.14*sin(time*.78+along*.52));
    float fold=cos(primary);
    float wave=longEnvelope*(.315*fold+.094*cos(2.0*primary-.70));
    float drape=.14*cos(along*2.48+.13*sin(time*.62)+primary*.34)
        +.064*sin(along*4.12-primary*.7-.12*sin(time*.83));
    drape+=.012*(sin(4.75*along+1.4*across-time*1.4)-sin(4.75*along+1.4*across));
    return vec3(wave+drape,primary,fold);
  }
  void main() {
    vec2 q=position;
    float aspect=resolution.x/resolution.y;
    vec3 f=fabric(q);
    float h=f.x;
    float eps=.008;
    float dx=(fabric(q+vec2(eps,0)).x-fabric(q-vec2(eps,0)).x)/(2.0*eps*aspect);
    float dy=(fabric(q+vec2(0,eps)).x-fabric(q-vec2(0,eps)).x)/(2.0*eps);
    vec3 normal=normalize(vec3(-dx,-dy,1.0));
    // True 3-D surface coordinates. A low oblique camera gives the raised
    // crest and indented valleys perspective; depth testing resolves overlap.
    vec3 world=vec3(q.x*aspect,q.y,h);
    float viewX=world.x*.992+world.z*.126;
    float viewY=world.y*.936+world.z*.352;
    float viewZ=world.z*.927-world.y*.367-world.x*.11;
    float perspective=1.0+viewZ*.071;
    gl_Position=vec4((viewX/aspect)*perspective,viewY*perspective,-viewZ*.23,1.0);
    materialUV=q; surfacePosition=world; surfaceNormal=normal; crest=h;phaseV=f.y;directionalFold=f.z;
  }
  `;
  const fs=`
  precision highp float;
  uniform vec2 resolution;
  uniform float time;
  varying vec2 materialUV;
  varying vec3 surfacePosition;
  varying vec3 surfaceNormal;
  varying float crest;
  varying float phaseV;
  varying float directionalFold;
  float hash(vec2 p) {
    vec3 p3=fract(vec3(p.xyx)*0.1031);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float fineNoise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    vec2 u=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
               mix(hash(i+vec2(0,1)),hash(i+vec2(1)),u.x),u.y);
  }
  float g(float x,float m,float s){float q=(x-m)/s;return exp(-q*q);}
  void main() {
    vec3 n=normalize(surfaceNormal);
    // Directional studio key and warm reflected fill.
    vec3 key=normalize(vec3(-.65,.46,.57));
    vec3 view=normalize(vec3(-.16,-.43,.89));
    vec3 halfV=normalize(key+view);
    float diffuse=max(0.0,dot(n,key));
    float broadSheen=pow(max(0.0,dot(n,halfV)),6.0);
    float narrowSheen=pow(max(0.0,dot(n,halfV)),18.0);
    float facing=abs(dot(n,view));
    float grazing=pow(1.0-clamp(facing,0.0,1.0),1.6);
    // These are exactly the four flat pigments sampled from the real app icon.
    vec3 umber=vec3(48.,31.,26.)/255.0;
    vec3 rust=vec3(196.,71.,38.)/255.0;
    vec3 orange=vec3(245.,120.,51.)/255.0;
    vec3 yellow=vec3(255.,196.,80.)/255.0;
    // Colour follows the fabric's folds and incidence of light, not flat stripes.
    // Keep the deep troughs and the majority of the plate in dark chocolate.
    float ridge=smoothstep(-.19,.40,crest);
    float slope=smoothstep(.30,.95,diffuse);
    float warmFace=smoothstep(-.12,.80,directionalFold+.24*sin(phaseV));
    vec3 body=mix(umber,rust,ridge*.94);
    body=mix(body,orange,slope*ridge*.77);
    body=mix(body,yellow,clamp(narrowSheen*ridge*.73,0.0,1.0));
    float occlusion=.32+.68*smoothstep(-.34,.37,crest);
    float studio=.24+.64*diffuse;
    // The field starts at precisely the icon's dark brown pigment, #301F1A.
    // Only occluded folds recede below that base; facing planes rise from it.
    float trough=g(crest,-.32,.24)*(1.0-diffuse);
    vec3 color=umber*(1.0-.22*trough);
    color+=(body-umber)*studio*occlusion;
    color+=(rust-umber)*ridge*(1.0-diffuse)*.43;
    color+=rust*.07*warmFace*(.30+.70*diffuse)*(1.0-ridge);
    color+=orange*broadSheen*ridge*.19;
    color=mix(color,yellow,clamp(narrowSheen*ridge*.52,0.0,1.0));
    color+=rust*grazing*warmFace*.11;
    // A little photographic fill: the folds are materially continuous even on
    // their unlit backs, where the logo's dark chocolate dominates.
    float shadowSide=g(phaseV-6.2831853*floor(phaseV/6.2831853),3.5,.53);
    color=mix(color,umber,shadowSide*.23);
    vec2 screen=vec2(gl_FragCoord.x/resolution.x,gl_FragCoord.y/resolution.y);
    float focus = .85+.15*exp(-dot((screen-vec2(.59,.66))*vec2(1.1,1.1),(screen-vec2(.59,.66))*vec2(1.1,1.1)));
    color=mix(umber,color,focus);
    float center=exp(-dot((screen-vec2(.5,.54))*vec2(2.6,4.4),(screen-vec2(.5,.54))*vec2(2.6,4.4)));
    color=mix(color,umber,.28*center);
    // Discrete fine points in material space, with separation and jitter.
    vec2 grid=materialUV*vec2(resolution.x,resolution.y)*.34
       +vec2(time*.008,time*.023)*vec2(resolution.x,resolution.y);
    vec2 cell=floor(grid),sub=fract(grid);
    float pick=hash(cell+vec2(41.7,12.6));
    vec2 point=.23+.54*vec2(hash(cell+vec2(7.3,18.1)),hash(cell+vec2(13.2,42.9)));
    float radius=.12+.08*hash(cell+17.3);
    float spot=(1.0-smoothstep(radius*.35,radius,length(sub-point)))*step(.68,pick);
    float signG=mix(-.068,.105,step(.50,hash(cell+9.8)));
    float veil=clamp(ridge*.72+diffuse*.28,0.0,1.0);
    float grain=spot*signG*(.66+.34*veil);
    float dither=(hash(gl_FragCoord.xy)-.5)*.004;
    color+=vec3(grain+dither);
    gl_FragColor=vec4(clamp(color,0.0,1.0),1.0);
  }`;
  function shader(type, source) {
    const s=gl.createShader(type); gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  function resize() {
    const w=Math.max(1,stage.clientWidth), h=Math.max(1,stage.clientHeight);
    const ratio=Math.min(2,window.devicePixelRatio||1,Math.sqrt(1750000/(w*h)));
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width || canvas.height!==height) {canvas.width=width;canvas.height=height;}
    gl.viewport(0,0,width,height);gl.uniform2f(sizeLoc,width,height);resizeDirty=false;
  }
  function draw(t) {
    if(resizeDirty) resize();
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform1f(timeLoc,t); gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_SHORT,0);
  }
  function loop(now) {
    if(!running)return;
    // Bound render workload: on iPhone-scale screens, avoid wasting power
    // updating a diffuse photographic effect more than 30 frames per second.
    const limit=stage.clientWidth<850?1000/30:1000/45;
    if(now-lastDraw>=limit-1) {
      elapsed+=Math.min((now-lastDraw)/1000,0.15);
      try {draw(elapsed);}catch(e){stop();canvas.hidden=true;return;}
      lastDraw=now;
    }
    raf=requestAnimationFrame(loop);
  }
  function stop(){running=false;cancelAnimationFrame(raf);}
  function begin(){
    if(!program||gl.isContextLost())return;
    stop();resizeDirty=true;
    if(motion.matches){canvas.hidden=true;return;}
    try{draw(elapsed);canvas.hidden=false;}
    catch(e){canvas.hidden=true;return;}
    if(!motion.matches&&!document.hidden){lastDraw=performance.now();running=true;raf=requestAnimationFrame(loop);}
  }
  try {
    gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
    if(!gl) return;
    program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    gl.clearColor(48/255,31/255,26/255,1);
    const cells=192, vertices=new Float32Array((cells+1)*(cells+1)*2);
    let v=0;
    for(let y=0;y<=cells;y++)for(let x=0;x<=cells;x++){
      vertices[v++]=4.6*(x/cells-.5);vertices[v++]=4.6*(y/cells-.5);
    }
    const indices=new Uint16Array(cells*cells*6);
    let j=0;
    for(let y=0;y<cells;y++)for(let x=0;x<cells;x++){
      const a=y*(cells+1)+x,b=a+1,c=a+cells+1,d=c+1;
      indices[j++]=a;indices[j++]=b;indices[j++]=d;indices[j++]=a;indices[j++]=d;indices[j++]=c;
    }
    indexCount=indices.length;
    buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    indexBuffer=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    const loc=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    timeLoc=gl.getUniformLocation(program,'time');sizeLoc=gl.getUniformLocation(program,'resolution');
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();stop();canvas.hidden=true;});
    // Context loss intentionally leaves the photonic still visible until the next visit.
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else begin();});
    if(motion.addEventListener)motion.addEventListener('change',begin);else motion.addListener(begin);
    const onResize=()=>{resizeDirty=true;if(motion.matches)begin();};
    addEventListener('resize',onResize,{passive:true});
    if(window.visualViewport)window.visualViewport.addEventListener('resize',onResize,{passive:true});
    if(window.ResizeObserver)new ResizeObserver(onResize).observe(stage);
    begin();
  } catch(e) {stop();canvas.hidden=true;}
})();
