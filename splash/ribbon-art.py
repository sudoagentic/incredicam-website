"""Generate original, high-resolution optical gradient artwork for IncrediCam.
The geometry is a custom, curved light field, not a raster or trace of the reference.
Requires numpy and Pillow. Produces source-grade, dithered WebP assets.
"""
from pathlib import Path
import numpy as np
from PIL import Image
ROOT = Path(__file__).parent
# Diffusion profile across the optical boundary, ordered from cool rim to warm interior.
stops=np.array([-.23,-.13,-.075,-.037,-.012,.018,.052,.095,.155,.245,.395,.575,.735,.90,1.08],np.float32)
colors=np.array([
 [13,11,16],[15,12,18],[17,17,28],[27,38,59],[39,72,118],
 [75,144,207],[112,177,226],[148,144,170],[220,110,85],
 [207,60,51],[160,32,34],[93,19,29],[47,13,22],[28,13,19],[14,11,16]],np.float32)
def smoothstep(x):
 x=np.clip(x,0,1)
 return x*x*(3-2*x)
def render(w,h,vertical):
 # Overscan protects the edge of the composition during slow parallax.
 y,x=np.ogrid[0:1:complex(h),0:1:complex(w)]
 x=x.astype(np.float32);y=y.astype(np.float32)
 # A bespoke ascending curved boundary with slightly irregular lens-like refraction.
 if vertical:
  edge=-.175+.86*(1-y)**1.48+.028*np.sin((y+.08)*np.pi*1.55)
  width=.84-.20*y+.055*np.sin(np.pi*y)
 else:
  edge=.025+.64*(1-y)**1.53+.022*np.sin((y+.08)*np.pi*1.55)
  width=.52-.07*y+.045*np.sin(np.pi*y)
 s=(x-edge)/width
 # First and second harmonic width modulation define a broad, smooth optical ribbon.
 # Smooth Hermite interpolation avoids hard bands through the chromatic spectrum.
 # Diffuse the profile in optical space before mapping it onto the image.
 profile_coord=np.linspace(-.25,1.12,4096,dtype=np.float32)
 pi=np.clip(np.searchsorted(stops,profile_coord,side='right')-1,0,len(stops)-2)
 pu=smoothstep((profile_coord-stops[pi])/(stops[pi+1]-stops[pi]))
 profile=colors[pi]*(1-pu[:,None])+colors[pi+1]*pu[:,None]
 radius=145; t=np.arange(-radius,radius+1); kernel=np.exp(-.5*(t/41.0)**2); kernel/=kernel.sum()
 profile=np.stack([np.convolve(np.pad(profile[:,c],radius,mode='edge'),kernel,mode='valid') for c in range(3)],axis=-1)
 rgb=np.stack([np.interp(s,profile_coord,profile[:,c]) for c in range(3)],axis=-1).astype(np.float32)
 # Intrinsic optical falloff on the long axis, warmer toward the upper third.
 energy=.92+.11*np.sin(np.pi*y)+.035*np.cos(2*np.pi*(y-.18))
 influence=np.exp(-((s-.30)/.34)**2)
 tint=np.zeros_like(rgb);tint[...,0]=3*influence*np.cos(np.pi*y);tint[...,1]=12*influence*np.cos(np.pi*y);tint[...,2]=1*influence*np.cos(np.pi*y)
 rgb*=energy[...,None];rgb+=tint
 # Sub-visible neutral dither suppresses gradient banding, not a stylized gritty texture.
 rng=np.random.default_rng(70218+int(vertical));rgb+=rng.triangular(-1.15,0,1.15,(h,w,1)).astype(np.float32)
 arr=np.uint8(np.clip(rgb,0,255)+.5)
 return Image.fromarray(arr)
if __name__=='__main__':
 for name,w,h,v in [('ribbon-wide.webp',2400,1600,False),('ribbon-tall.webp',1440,2560,True)]:
  im=render(w,h,v)
  im.save(ROOT/name,'WEBP',quality=94,method=6,exact=True)
  print(name,(ROOT/name).stat().st_size)
