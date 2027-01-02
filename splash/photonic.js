/* IncrediCam / Photonic — original procedural moving optical ribbon.
   WebGL only; no external dependencies. The frame is simulated from a folded
   parametric surface with depth normals and grain in material coordinates. */
(() => {
  'use strict';
  const canvas=document.querySelector('#photonic');
  const stage=document.querySelector('.plate');
  if (!canvas || !stage || !window.matchMedia) return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  if(matchMedia('(forced-colors: active)').matches) return;
  let gl, program, timeLoc, sizeLoc, buffer, raf=0, elapsed=0, lastDraw=0, resizeDirty=true, running=false;
  const vs=`
  attribute vec2 position;
  void main(){gl_Position=vec4(position,0.0,1.0);}
  `;
  const fs=`
  precision highp float;
  uniform vec2 resolution;
  uniform float time;
  const float TAU=6.28318530718;
  // A moving fold across a curved optical sheet. The phase drives twist, width,
  // and the sheet's depth separately; this is not a scrolling texture.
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
  float g(float x,float m,float s) {
    float q=(x-m)/s;return exp(-q*q);
  }
  void main() {
    vec2 p=vec2(gl_FragCoord.x/resolution.x,1.0-gl_FragCoord.y/resolution.y);
    float portrait=1.0-smoothstep(0.72,1.35,resolution.x/resolution.y);
    // Waves propagate along the sheet, in opposing long and short harmonics.
    float phase=p.y*6.65-time*0.71;
    float crossPhase=p.y*3.65+time*0.40+0.38;
    float fold=sin(phase);
    float secondary=sin(crossPhase);
    float bend=mix(0.028,-0.15,portrait)+mix(0.73,0.90,portrait)*pow(1.0-p.y,1.53)
        +mix(0.088,0.138,portrait)*fold+0.058*secondary+0.018*sin(p.y*11.7-time*1.03);
    float width=mix(0.54,0.80,portrait)+0.128*sin(phase+1.08)+0.055*cos(crossPhase);
    float u=(p.x-bend)/width;
    // Parametric 3D depth of a diaphanous sheet, gently curled about its axis.
    float a=u*3.55+phase*0.64;
    float b=u*6.70-crossPhase;
    float depth=0.135*sin(a)+0.060*sin(b);
    float dzu=0.135*3.55*cos(a)+0.060*6.70*cos(b);
    float dzy=0.135*6.65*0.64*cos(a)-0.060*3.65*cos(b);
    vec3 normal=normalize(vec3(-dzu/width,-dzy*0.65,1.0));
    vec3 key=normalize(vec3(-0.58,-0.46,0.77));
    float light=0.54+0.46*max(0.0,dot(normal,key));
    float fresnel=pow(1.0-clamp(normal.z,0.0,1.0),1.25);
    // Smooth chromatic diffusion: a verdigris/ice-cyan edge reaches a warm,
    // red sensitized inner face. Each optical layer occupies a different depth.
    float edge=u+0.016*sin(phase*1.4+b*0.12);
    float cool=g(edge,0.022,0.074);
    float innerCool=g(edge,0.077,0.095);
    float warmU=u+depth*0.17;
    float orange=g(warmU,0.185,0.145);
    float red=g(warmU,0.353,0.255);
    float tail=g(warmU,0.54,0.31);
    float glint=g(warmU,0.25+0.035*sin(phase),0.075);
    float mixGreen=0.47+0.35*sin(phase*0.67+0.72)+0.15*cos(crossPhase);
    vec3 lightCool=mix(vec3(0.09,0.33,0.74),vec3(0.035,0.71,0.35),mixGreen);
    vec3 color=vec3(0.029,0.026,0.040);
    color+=lightCool*cool*(0.62+0.31*light);
    color+=vec3(0.008,0.14,0.09)*innerCool*(0.70+0.5*fresnel);
    color+=vec3(0.39,0.145,0.035)*orange*(0.62+0.38*light);
    color+=vec3(0.44,0.059,0.043)*red*(0.56+0.44*light);
    color+=vec3(0.16,0.025,0.032)*tail;
    color+=vec3(0.20,0.09,0.022)*glint*(0.08+2.13*fresnel);
    // Depth-dependent folds reveal a broad amber caustic and an attenuated
    // back-facing reflection. They travel with the sheet instead of simply
    // translating the band. Soft normal-derived shadows give it volume.
    float ridge=0.13+0.043*sin(phase+1.21)+0.030*cos(crossPhase);
    float caustic=g(warmU,ridge,0.085);
    float grazing=smoothstep(0.30,0.88,abs(dzu))*smoothstep(-0.85,0.45,fold);
    color+=vec3(0.22,0.135,0.032)*caustic*grazing;
    color+=vec3(0.014,0.11,0.054)*g(warmU,ridge-0.066,0.065)*grazing*mixGreen;
    float crease=g(warmU,ridge+0.15,0.115);
    color*=1.0-crease*(1.0-light)*0.52;
    // A translucent cool reflection on folded-back faces, organically connected
    // to the main coloured boundary, not a duplicated flat stripe.
    float reflected=g(u,-0.095-0.026*sin(phase),0.137)*(0.4+0.6*max(0.0,fold));
    color+=vec3(0.006,0.068,0.090)*reflected;
    float shadow=0.91+0.09*sin(b+a*0.21);
    color*=shadow;
    // Material-space grain advects organically along the moving sheet rather
    // than statically overlaying a video. A second fine screen-space dither
    // stabilizes tonal precision and avoids banding in dark gradients.
    float veil=clamp(max(max(cool,orange),red),0.0,1.0);
    float grainScale=max(530.0,resolution.x);
    vec2 material=vec2(u*width*grainScale*1.21,(p.y-time*0.043+depth*0.042)*resolution.y*1.15);
    float n=fineNoise(material);
    float pin=smoothstep(0.88,1.0,n);
    float edgeMist=g(edge,-0.084,0.11);
    float grain=(n-0.5)*(0.014+0.076*veil+0.024*edgeMist)+pin*(0.075*veil+0.09*edgeMist);
    float dither=(hash(gl_FragCoord.xy)-0.5)*0.010;
    color+=vec3(grain+dither);
    // Mild optical vignette protects the fixed brand mark, not a hard text box.
    float center=exp(-dot((p-vec2(.5,.47))*vec2(2.9,4.4),(p-vec2(.5,.47))*vec2(2.9,4.4)));
    color*=1.0-0.12*center;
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
    gl.uniform1f(timeLoc,t); gl.drawArrays(gl.TRIANGLES,0,3);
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
    try{draw(motion.matches?0:elapsed);canvas.hidden=false;}
    catch(e){canvas.hidden=true;return;}
    if(!motion.matches&&!document.hidden){lastDraw=performance.now();running=true;raf=requestAnimationFrame(loop);}
  }
  try {
    gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
    if(!gl) return;
    program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const loc=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    timeLoc=gl.getUniformLocation(program,'time');sizeLoc=gl.getUniformLocation(program,'resolution');
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();stop();canvas.hidden=true;});
    // Context loss intentionally leaves the photonic still visible until the next visit.
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else begin();});
    if(motion.addEventListener)motion.addEventListener('change',begin);else motion.addListener(begin);
    addEventListener('resize',()=>{resizeDirty=true;if(motion.matches)begin();},{passive:true});
    begin();
  } catch(e) {stop();canvas.hidden=true;}
})();
