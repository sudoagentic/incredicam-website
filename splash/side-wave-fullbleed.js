/* IncrediCam / Side Wave — continuous, suspended 3-D fabric seen in profile. */
(() => {
  'use strict';
  const canvas=document.querySelector('#photonic');
  const stage=document.querySelector('.plate');
  if (!canvas || !stage || !window.matchMedia) return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  if(matchMedia('(forced-colors: active)').matches) return;
  let gl, program, timeLoc, sizeLoc, buffer, indexBuffer, indexCount, bgProgram, bgBuffer, bgLoc, surfaceLoc, raf=0, elapsed=0, lastDraw=0, resizeDirty=true, running=false;
  const vs=`
  precision highp float;
  attribute vec2 position;
  uniform vec2 resolution;
  uniform float time;
  varying vec2 materialUV;
  varying vec3 surfaceNormal;
  varying float crest;
  varying float phaseV;
  varying float frontBack;
  varying float clothHeight;
  // A broad, freely suspended piece of cloth. u travels from one end to
  // the other; v crosses its depth. The far and near edges bend in and out
  // of phase, so the silhouette is a flowing blanket rather than a line.
  float wavePhase(vec2 q) {
    float tall=1.0-smoothstep(.60,1.25,resolution.x/resolution.y);
    return mix(2.82,2.45,tall)*q.x-time*.67 + .46*sin(q.x*1.65+time*.24)
      + .29*q.y*sin(q.x*2.1+time*.37);
  }
  float foldHeight(vec2 q) {
    float u=q.x,v=q.y;
    float phase=wavePhase(q);
    float wind=.86+.14*sin(u*1.42-time*.31);
    float swell=wind*(.41*sin(phase)+.115*sin(phase*1.94+1.05));
    float transverse=.15*sin(phase*1.05+v*1.72+time*.27)
      +.08*cos(u*2.2-v*2.8+time*.47);
    float sag=-.13*(1.0-v*v)+.072*v*sin(u*1.91+time*.36);
    float edgeFlutter=.046*pow(abs(v),2.0)*sin(4.9*u-1.30*time+v*2.25);
    return swell+transverse+sag+edgeFlutter+.105*u;
  }
  vec3 surface(vec2 q, float aspect) {
    float u=q.x,v=q.y;
    float width=.94+.13*sin(u*1.74+time*.29)+.057*cos(u*3.1-time*.36);
    float x=(u+.033*v*sin(u*3.05+time*.42))*aspect;
    float y=v*width+.076*cos(u*2.3-time*.52);
    float tall=1.0-smoothstep(.62,1.2,aspect);
    return vec3(x,y,foldHeight(q)*mix(1.0,.85,tall));
  }
  void main() {
    vec2 q=position;
    float aspect=resolution.x/resolution.y;
    vec3 world=surface(q,aspect);
    float eps=.006;
    vec3 du=surface(q+vec2(eps,0),aspect)-surface(q-vec2(eps,0),aspect);
    vec3 dv=surface(q+vec2(0,eps),aspect)-surface(q-vec2(0,eps),aspect);
    vec3 normal=normalize(cross(du,dv));
    // View the trailing long silhouette from the side, with only 13 degrees
    // of elevation. Perspective foreshortens the back edge and exposes the
    // depth between the wave's face and its crest.
    float elevation=.29, yaw=.045;
    vec3 viewP=vec3(world.x*cos(yaw)-world.y*sin(yaw),
                    world.z*cos(elevation)+world.y*sin(elevation),
                    world.y*cos(elevation)-world.z*sin(elevation));
    float perspective=1.0/(1.0+.115*viewP.z);
    float centerline=.055;
    gl_Position=vec4(viewP.x/aspect*perspective,viewP.y*perspective*1.13+centerline,
        viewP.z*.34,1.0);
    materialUV=q;surfaceNormal=normal;crest=foldHeight(q);phaseV=wavePhase(q);frontBack=q.y;clothHeight=world.z;
  }
  `;
  const fs=`
  precision highp float;
  uniform vec2 resolution;
  uniform float time;
  varying vec2 materialUV;
  varying vec3 surfaceNormal;
  varying float crest;
  varying float phaseV;
  varying float frontBack;
  varying float clothHeight;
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
    vec3 view=normalize(vec3(-.045,-.957,.286));
    // Two-sided satin: orient the visible surface toward the eye, but retain
    // the fine variation in illumination and subdued shade on the reverse.
    float front=dot(n,view)>0.0?1.0:0.0;
    n=dot(n,view)>0.0?n:-n;
    vec3 key=normalize(vec3(-.56,-.58,.59));
    vec3 halfV=normalize(key+view);
    float lambert=max(0.0,dot(n,key));
    float broadSheen=pow(max(0.0,dot(n,halfV)),4.3);
    float narrowSheen=pow(max(0.0,dot(n,halfV)),12.0);
    float facing=clamp(dot(n,view),0.0,1.0);
    float grazing=pow(1.0-facing,1.5);
    vec3 umber=vec3(48.,31.,26.)/255.0;
    vec3 rust=vec3(196.,71.,38.)/255.0;
    vec3 orange=vec3(245.,120.,51.)/255.0;
    vec3 yellow=vec3(255.,196.,80.)/255.0;
    // The artwork starts from the exact dark-brown pigment. Waves carry a
    // rich russet body, softly lit orange faces and restrained yellow crests.
    float ridge=smoothstep(-.23,.47,crest);
    float side=smoothstep(-.8,.75,frontBack);
    float incidence=smoothstep(.06,.92,lambert);
    float crease=.52+.48*smoothstep(-.41,.38,crest);
    vec3 cloth=mix(umber,rust,.53+.32*ridge+.10*side);
    cloth=mix(cloth,orange,incidence*(.21+.56*ridge));
    // A broad, gentle gold caustic glides across the curved face as the
    // blanket turns towards the light, exposing real depth between the edges.
    float lightRidge=g(frontBack,.05+.43*sin(phaseV*.74+time*.21),.55);
    float glow=lightRidge*(.28+.72*ridge)*(.38+.62*lambert);
    cloth=mix(cloth,yellow,clamp(.40*glow+.32*broadSheen*ridge,0.0,1.0));
    vec3 color=mix(umber,cloth,(.38+.62*lambert)*crease*(.67+.33*front));
    color+=(rust-umber)*(.19+.09*ridge)*(1.0-lambert)*(.42+.58*front);
    color+=orange*broadSheen*(.035+.145*ridge);
    color=mix(color,yellow,clamp(narrowSheen*.45*ridge+.22*glow,0.0,1.0));
    color+=yellow*grazing*ridge*.038;
    float selvedge=smoothstep(.94,1.0,abs(frontBack));
    color+=orange*selvedge*(.012+.012*lambert);
    // Discrete fine emulsion particles, sparsely scattered in physical
    // material space. A hashed offset and occupancy per cell keep the specks
    // irregular and far enough apart to read as points instead of a noisy veil.
    // Their coordinates deform along with the fabric and travel with the breeze.
    vec2 grid=materialUV*vec2(resolution.x,resolution.y)*.34
       +vec2(time*.008,time*.023)*vec2(resolution.x,resolution.y);
    vec2 cell=floor(grid), sub=fract(grid);
    float pick=hash(cell+vec2(41.7,12.6));
    vec2 centerPoint=.23+.54*vec2(hash(cell+vec2(7.3,18.1)),hash(cell+vec2(13.2,42.9)));
    float radius=.12+.08*hash(cell+17.3);
    float spot=(1.0-smoothstep(radius*.35,radius,length(sub-centerPoint)))*step(.68,pick);
    float signG=mix(-.068,.105,step(.50,hash(cell+9.8)));
    float veil=clamp(ridge*.69+lambert*.31,0.0,1.0);
    float grain=spot*signG*(.66+.34*veil);
    float dither=(hash(gl_FragCoord.xy)-.5)*.004;
    vec2 screen=gl_FragCoord.xy/resolution;
    float center=exp(-dot((screen-vec2(.5,.54))*vec2(2.6,4.4),
       (screen-vec2(.5,.54))*vec2(2.6,4.4)));
    color=mix(color,umber,.30*center);
    color+=vec3(grain+dither);
    // Tiny optical feather, only at the near/far fabric edge.
    color=mix(color,umber,smoothstep(.978,1.0,abs(frontBack))*.64);
    gl_FragColor=vec4(clamp(color,0.0,1.0),1.0);
  }`;
  const backgroundVS=`
    attribute vec2 position; void main(){gl_Position=vec4(position,0.,1.);}
  `;
  const backgroundFS=`
    precision highp float;
    float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
    void main(){
      vec2 grid=gl_FragCoord.xy/3.3,cell=floor(grid),sub=fract(grid);
      vec2 center=.23+.54*vec2(hash(cell+vec2(7.3,18.1)),hash(cell+vec2(13.2,42.9)));
      float spot=(1.0-smoothstep(.035,.175,length(sub-center)))*step(.82,hash(cell+41.9));
      float grain=spot*mix(-.018,.029,step(.48,hash(cell+9.8)));
      vec3 ground=vec3(48.,31.,26.)/255.;
      gl_FragColor=vec4(ground+vec3(grain),1.);
    }
  `;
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
    gl.viewport(0,0,width,height);gl.useProgram(program);gl.uniform2f(sizeLoc,width,height);resizeDirty=false;
  }
  function draw(t) {
    if(resizeDirty) resize();
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);gl.useProgram(bgProgram);gl.bindBuffer(gl.ARRAY_BUFFER,bgBuffer);
    gl.enableVertexAttribArray(bgLoc);gl.vertexAttribPointer(bgLoc,2,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST);gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.enableVertexAttribArray(surfaceLoc);gl.vertexAttribPointer(surfaceLoc,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);gl.uniform1f(timeLoc,t);
    gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_SHORT,0);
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
      vertices[v++]=4.6*(x/cells-.5);vertices[v++]=2.0*(y/cells-.5);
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
    surfaceLoc=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(surfaceLoc);gl.vertexAttribPointer(surfaceLoc,2,gl.FLOAT,false,0,0);
    bgProgram=gl.createProgram();gl.attachShader(bgProgram,shader(gl.VERTEX_SHADER,backgroundVS));gl.attachShader(bgProgram,shader(gl.FRAGMENT_SHADER,backgroundFS));gl.linkProgram(bgProgram);
    if(!gl.getProgramParameter(bgProgram,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(bgProgram));
    bgLoc=gl.getAttribLocation(bgProgram,'position');bgBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bgBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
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
