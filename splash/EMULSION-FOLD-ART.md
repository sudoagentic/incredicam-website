# IncrediCam — Emulsion Fold, January 2027

A genuine, continuously deforming three-dimensional blanket mesh (192×192 surface cells, 37,249 vertices and 73,728 depth-tested triangles). The original vertex shader computes a moving folded height field, finite-difference normals, oblique view and perspective. Its fragment shader models broad warm directional lighting, soft sheen, natural occlusion, reflected pigment and fine emulsion grain transported in moving material coordinates.

The four pigments are sampled directly from the original brand icon: #301F1A (base field, HTML theme and canvas clear), #FFC450, #F57833, #C44726. No contrasting blue or green is used; colors deepen naturally in the fabric shadows. Typography and logo retain their previous arrangement, independent of the animated sheet.

The effect is original code. No assets or code from the inspiration service are included. The renderer targets 30 FPS on phone-sized screens, 45 FPS on larger screens and a 1.75-megapixel framebuffer, pauses in hidden tabs and shows the matching frozen still for reduced motion. Responsive stills produced using the identical scene serve as fallbacks if JavaScript or WebGL is unavailable.
