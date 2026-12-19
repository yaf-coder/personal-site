/*
 * The sphere art shared by every page of the mockup: a fitted half-disc with an inset ball,
 * behind fluted glass. One shader, rendered per canvas.
 *
 *   SphereArt.create(canvas, { layout, hue, mode, size })
 *     layout(W, H) -> [cx, cy, R]   where the half-disc sits (CSS px)
 *     hue          degrees of hue rotation from the home palette
 *     mode         0 = full scene, 1 = sphere alone on transparent (for thumbnails)
 *     size         [W, H] for an offscreen canvas; otherwise the canvas's own box
 */
(() => {
const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;
const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  uRes;     // CSS px (W, H)
uniform float uDpr;
uniform vec3  uSph;     // centre of the half-disc (on its flat edge) x, y in CSS px (y down), and radius R
uniform vec4  uFl[6];   // glass flutes, in R relative to the centre: left edge, width, sampled column, vertical stretch
uniform float uFlO[6];  // glass flutes: vertical offset of what each one shows (radii)
uniform float uTime;
uniform float uHue;     // per-project hue rotation in degrees (0 = the home palette)
uniform int   uMode;    // 0 = full scene (backdrop + sphere + glass), 1 = sphere only on transparent

float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 hx(float h) {   // 0xRRGGBB -> rgb
  return vec3(floor(h / 65536.0), mod(floor(h / 256.0), 256.0), mod(h, 256.0)) / 255.0;
}

// ---------- Palette: the sphere's shape is fitted to the reference, its colours remapped to ours ----------
// Blues pulled from the reference's cyan (~205°) to indigo (~225°) and slightly desaturated;
// pinks and mauves made ~35% more saturated (coral rather than blush).
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
vec3 palette(vec3 c) {
  vec3 hsv = rgb2hsv(c);
  float h = hsv.x * 360.0;
  // continuous hue warp: +20° across the blues, easing back to 0 through violet so nothing jumps
  float shift = 20.0 * smoothstep(160.0, 195.0, h) * (1.0 - smoothstep(215.0, 300.0, h));
  h += shift;
  // saturation: blues a touch softer, pinks richer; the violet hand-off keeps its own saturation
  float sb = mix(0.88, 1.0, smoothstep(225.0, 260.0, h)) * (h < 160.0 ? 1.0 : 1.0);
  float sp = mix(1.0, 1.35, clamp(smoothstep(275.0, 325.0, h) + 1.0 - smoothstep(15.0, 35.0, h), 0.0, 1.0));
  if (h > 260.0 || h < 160.0) sb = 1.0;
  hsv.y = clamp(hsv.y * sb * sp, 0.0, 1.0);
  hsv.x = fract(h / 360.0);
  return hsv2rgb(hsv);
}

// palette + per-project hue rotation
vec3 tint(vec3 c) {
  c = palette(c);
  if (uHue != 0.0) { vec3 h = rgb2hsv(c); h.x = fract(h.x + uHue / 360.0); c = hsv2rgb(h); }
  return c;
}

// ---------- Page backdrop ----------
vec3 vgrad(float t) {
  vec3 c0 = hx(15004157.0);  // #e4f1fd
  vec3 c1 = hx(13887483.0);  // #d3e7fb
  vec3 c2 = hx(10930926.0);  // #a6c6ee
  vec3 c3 = hx(4156861.0);   // #3f6dbd
  vec3 c4 = hx(1192058.0);   // #12307a
  if (t < 0.30) return mix(c0, c1, t / 0.30);
  if (t < 0.55) return mix(c1, c2, (t - 0.30) / 0.25);
  if (t < 0.80) return mix(c2, c3, (t - 0.55) / 0.25);
  return mix(c3, c4, clamp((t - 0.80) / 0.20, 0.0, 1.0));
}
vec3 backdrop(vec2 q) {
  vec2 uv = q / uRes;
  vec3 c = vgrad(uv.y);
  vec2 p = (q - uSph.xy) / uSph.z;           // sphere units
  // deep blue cloud bottom-left
  float d = length((uv - vec2(0.25, 1.08)) / vec2(0.70, 0.45));
  c = mix(c, hx(666214.0), 1.0 - clamp(d / 0.75, 0.0, 1.0));            // #0a2266
  // light haze top-left
  d = length((uv - vec2(0.18, 0.18)) / vec2(0.65, 0.55));
  c = mix(c, vec3(1.0), 0.85 * (1.0 - clamp(d / 0.70, 0.0, 1.0)));
  // around the sphere: pale sky above, a bright back-glow on its right, deep blue pooling below
  d = length((p - vec2(0.55, -1.15)) / vec2(1.1, 0.45));
  c = mix(c, tint(hx(10539247.0)), 0.8 * (1.0 - smoothstep(0.2, 1.0, d)));    // #a0d0ef
  d = length((p - vec2(1.05, -0.15)) / vec2(0.35, 0.75));
  c = mix(c, tint(hx(15529978.0)), 1.0 - smoothstep(0.15, 1.0, d));           // #ecf5fa
  d = length((p - vec2(0.55, 1.25)) / vec2(1.0, 0.45));
  c = mix(c, tint(hx(1337509.0)), 0.9 * (1.0 - smoothstep(0.1, 1.0, d)));    // #1468a5
  d = length((p - vec2(0.85, 1.25)) / vec2(0.5, 0.3));
  c = mix(c, tint(hx(152203.0)), 0.7 * (1.0 - smoothstep(0.1, 1.0, d)));     // #02528b
  return c;
}

// ---------- The sphere: a half-disc with a smaller dark→pink ball set into it ----------
// Colour fields fitted to the reference (Chebyshev polynomials in u, v; one field for the
// small ball, one for the body around it).
// fitted with deg 7: inner rms 4.7, outer rms 13.2 (0-255)
const float IN_R[36] = float[36](-9.444570, -24.775618, -11.446341, -9.185135, -2.245039, -1.074449, 0.118765, 0.027601, -27.202306, -60.927350, -33.766998, -23.723543, -7.872459, -3.188328, -0.244955, -8.464317, -21.757690, -8.010430, -6.495102, -0.972134, -0.558474, -2.761542, -7.962164, -1.728920, -1.615559, -0.072451, -0.165924, -1.445197, 0.333327, -0.033179, -0.120909, -0.419718, 0.041450, -0.057422, -0.042847, -0.016476);
const float IN_G[36] = float[36](1.453162, 0.510543, -3.446794, -4.920388, -3.914390, -2.198515, -0.677094, -0.193450, 13.531703, 23.855829, 12.257720, 5.333180, 1.539326, 0.322845, 0.222644, 4.090320, 7.625390, 1.870900, 0.037622, -0.559233, -0.270217, 2.563170, 5.000857, 1.673100, 0.632784, 0.005770, 0.926088, 1.875958, 0.514465, 0.200625, 0.191870, 0.397093, 0.041837, 0.033978, 0.067459, 0.000200);
const float IN_B[36] = float[36](0.396594, -2.544395, -5.210380, -6.802613, -4.852527, -2.793027, -0.885243, -0.263514, 17.998724, 30.798403, 18.978573, 8.648488, 3.650895, 0.983167, 0.426772, 4.865837, 8.288843, 2.986727, 0.120738, -0.432009, -0.259079, 3.040213, 5.586430, 2.261759, 0.687417, 0.025062, 1.086536, 2.153972, 0.722820, 0.208256, 0.217099, 0.491537, 0.099663, 0.021539, 0.072751, -0.001465);
const float OUT_R[36] = float[36](2.062986, -0.793405, 2.052326, -0.143423, 0.889880, -0.264973, 0.107080, -0.001700, 2.781330, -0.418323, 3.805710, -0.271821, 1.198531, -0.227717, 0.153917, 1.558945, 0.419363, 2.507458, -0.251573, 0.712482, 0.059405, 0.891310, 0.391146, 0.970266, 0.260241, 0.178733, 0.319707, 0.341774, 0.211971, 0.199631, 0.009625, 0.210874, 0.069448, 0.013376, 0.041292, 0.005020);
const float OUT_G[36] = float[36](1.235142, 0.729493, 0.777635, 0.611034, 0.340175, 0.107307, 0.002768, 0.032619, 1.186524, 1.909126, 1.497237, 0.983428, 0.354910, 0.222451, -0.010006, 0.672035, 1.388044, 1.035797, 0.516096, 0.229291, 0.095850, 0.395313, 0.710232, 0.435704, 0.267913, 0.103393, 0.145280, 0.323079, 0.116574, 0.122684, 0.008143, 0.133980, 0.034201, 0.007185, 0.025284, 0.005867);
const float OUT_B[36] = float[36](1.000279, 1.283080, 0.268885, 0.837660, 0.135122, 0.233814, -0.044868, 0.046015, 0.576075, 2.656303, 0.613177, 1.403414, 0.042532, 0.323452, -0.038909, 0.335704, 1.698344, 0.501808, 0.730947, 0.069694, 0.100133, 0.223363, 0.793526, 0.241628, 0.284348, 0.058455, 0.090975, 0.307732, 0.089674, 0.094058, 0.010173, 0.097058, 0.029326, 0.007660, 0.015379, 0.003777);

const int DEG = 7;
vec3 field(vec2 p, bool inner) {
  float U = 2.0 * p.x - 1.0, V = p.y;
  float Tu[DEG + 1]; float Tv[DEG + 1];
  Tu[0] = 1.0; Tu[1] = U; Tv[0] = 1.0; Tv[1] = V;
  for (int k = 2; k <= DEG; k++) { Tu[k] = 2.0 * U * Tu[k-1] - Tu[k-2]; Tv[k] = 2.0 * V * Tv[k-1] - Tv[k-2]; }
  vec3 c = vec3(0.0);
  int n = 0;
  for (int i = 0; i <= DEG; i++) {
    for (int j = 0; j <= DEG - i; j++) {
      float b = Tu[i] * Tv[j];
      c += b * (inner ? vec3(IN_R[n], IN_G[n], IN_B[n]) : vec3(OUT_R[n], OUT_G[n], OUT_B[n]));
      n++;
    }
  }
  return clamp(c, 0.0, 1.0);
}

const vec2  IC = vec2(0.20, -0.29);   // small ball centre (radii, y down)
const float IR = 0.57;                // small ball radius

vec3 sphereColor(vec2 p) {
  vec2 ip = (p - IC) / IR;
  float ir = length(ip);
  float side = ip.x / max(ir, 1e-3);                 // +1 at the small ball's lit right edge
  float w = mix(0.07, 0.025, smoothstep(0.2, 0.9, side));
  float edge = 1.0 - 0.04 * smoothstep(0.3, 1.0, side);   // lit edge sits slightly inside the fitted circle
  float a = 1.0 - smoothstep(edge - w, edge + w, ir);
  vec3 c;
  if (a <= 0.0) c = field(p, false);
  else if (a >= 1.0) c = field(p, true);
  else c = mix(field(p, false), field(p, true), a);
  return tint(c);
}

// Returns colour and coverage of the half-disc.
vec4 sphere(vec2 q) {
  vec2 p = (q - uSph.xy) / uSph.z;
  float r = length(p);
  if (r > 1.02 || p.x < 0.0) return vec4(0.0);
  float cov = clamp((1.0 - r) * uSph.z / 1.25, 0.0, 1.0);
  vec3 c = sphereColor(p);
  c += (hash2(floor(q * uDpr)) - 0.5) * 0.06;                  // fine grain, as in the reference
  return vec4(c, cov);
}

vec3 world(vec2 q) {
  vec4 s = sphere(q);
  return mix(backdrop(q), s.rgb, s.a);
}

void main() {
  vec2 q = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;   // CSS px, y down
  if (uMode == 1) { vec4 s = sphere(q); outColor = vec4(s.rgb * s.a, s.a); return; }
  float R = uSph.z;
  float xs = (q.x - uSph.x) / R;

  vec4 f = vec4(0.0);
  bool inFlute = false;
  int fi = 0;
  for (int i = 0; i < 6; i++) {
    vec4 a = uFl[i];
    if (xs >= a.x && xs < a.x + a.y) { f = a; inFlute = true; fi = i; }
  }

  vec3 col;
  if (!inFlute) {
    col = world(q);
  } else {
    // each flute is a lens: a narrow, mirrored column of the ball, stretched vertically and softened
    float t = (xs - f.x) / f.y;
    float su = f.z + (0.5 - t) * 0.08;
    float pv = (q.y - uSph.y) / R;
    float sv = pv / f.w + uFlO[fi];
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 16; i++) {
      float ang = float(i) * 2.39996;
      float rad = sqrt((float(i) + 0.5) / 16.0);
      vec2 o = vec2(cos(ang) * 0.02, sin(ang) * 0.04) * rad;
      vec2 sp = vec2(su, sv) + o;
      acc += (dot(sp, sp) < 0.97) ? sphereColor(sp) : backdrop(q);
    }
    col = acc / 16.0;
    // above and below the ball the glass just shows the sky behind it
    col = mix(backdrop(q), col, 1.0 - smoothstep(0.88, 1.06, abs(pv)));
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l), col, 1.15);
    // glass shading: darker at each flute's left edge, brighter and hazier to its right
    col *= 0.88 + 0.12 * t;
    col = mix(col, vec3(0.92, 0.96, 1.0), 0.18 * smoothstep(0.35, 1.0, t));
    float edgePx = (xs - f.x) * R;
    col += vec3(0.30) * (1.0 - smoothstep(0.0, 1.5, edgePx));
  }

  col += (hash2(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) / 255.0 * 2.0;   // dither
  outColor = vec4(col, 1.0);
}`;

// Glass flutes, in sphere radii relative to the half-disc's flat edge (= its centre),
// so glass and sphere keep exactly the same relationship at every size.
// Widths follow the golden ratio φ, in units u, left to right:
//   φ², φ², φ², φ^1.5, φ, 1
// so each of the three wide panels is as wide as the two narrowest together
// (φ² = φ + 1), and the fourth sits halfway, geometrically, between φ and φ².
// u is set so the six panels fill the same 0.81 R as before, ending on the flat edge.
// Per panel: [weight, column of the ball it shows, vertical stretch, vertical offset]
const PHI = (1 + Math.sqrt(5)) / 2;
const GLASS = [
  [PHI ** 2,   0.48, 1.7, -0.20],
  [PHI ** 2,   0.40, 1.7, -0.10],
  [PHI ** 2,   0.32, 1.7, -0.10],
  [PHI ** 1.5, 0.28, 1.7,  0.00],
  [PHI,        0.30, 1.7,  0.00],
  [1,          0.05, 1.3,  0.00],   // narrowest, against the sphere
];
const GLASS_SPAN = 0.81;
const GLASS_UNIT = GLASS_SPAN / GLASS.reduce((t, g) => t + g[0], 0);
// [left edge, width, column of the ball it shows, vertical stretch, vertical offset]
const FLUTES = [];
for (let i = 0, x = -GLASS_SPAN; i < GLASS.length; i++) {
  const [k, col, stretch, off] = GLASS[i], w = k * GLASS_UNIT;
  FLUTES.push([x, w, col, stretch, off]);
  x += w;
}

// Home layout, from the reference frame: R = 0.336 × height, right of the disc 0.27 R in from the edge.
const heroLayout = (W, H) => {
  const R = Math.min(H * 0.336, W * 0.2);
  return [W - 1.27 * R, H * 0.49, R];
};

function create(canvas, opts = {}) {
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: true });
  if (!gl) return null;
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src.trim());
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const U = (n) => gl.getUniformLocation(prog, n);
  const u = { res: U("uRes"), dpr: U("uDpr"), sph: U("uSph"), fl: U("uFl"), flo: U("uFlO"),
              time: U("uTime"), hue: U("uHue"), mode: U("uMode") };
  gl.uniform4fv(u.fl, new Float32Array(FLUTES.flatMap((f) => f.slice(0, 4))));
  gl.uniform1fv(u.flo, new Float32Array(FLUTES.map((f) => f[4])));

  let layout = opts.layout || heroLayout;
  let hue = opts.hue || 0;
  const mode = opts.mode || 0;
  let W = 0, H = 0, dpr = 1;

  const draw = (sph = layout(W, H)) => {
    gl.uniform2f(u.res, W, H);
    gl.uniform1f(u.dpr, dpr);
    gl.uniform3f(u.sph, sph[0], sph[1], sph[2]);
    gl.uniform1f(u.time, performance.now() / 1000);
    gl.uniform1f(u.hue, hue);
    gl.uniform1i(u.mode, mode);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const resize = () => {
    if (opts.size) { [W, H] = opts.size; }
    else { const r = canvas.getBoundingClientRect(); W = r.width; H = r.height; }
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw();
  };
  if (!opts.size) new ResizeObserver(resize).observe(canvas);
  resize();

  return {
    draw: () => draw(),
    setHue(h) { hue = h; draw(); },
    setLayout(fn) { layout = fn; draw(); },
    // Dev hook: render at a given centre/radius and read back colours at points given in radii.
    probe(sph, pts) {
      draw(sph);
      const out = pts.map(([pu, pv]) => {
        const x = Math.round((sph[0] + pu * sph[2]) * dpr);
        const y = Math.round(canvas.height - (sph[1] + pv * sph[2]) * dpr);
        const px = new Uint8Array(4);
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return [px[0], px[1], px[2]];
      });
      draw();
      return out;
    },
  };
}

// Render the sphere alone to an image (for thumbnails). Shares one offscreen context.
let thumbCanvas = null, thumb = null;
function orbImage(hue, w, h, layout) {
  if (!thumbCanvas) thumbCanvas = document.createElement("canvas");
  if (!thumb || thumb._w !== w || thumb._h !== h) {
    thumb = create(thumbCanvas, { mode: 1, size: [w, h], layout });
    thumb._w = w; thumb._h = h;
  }
  thumb.setLayout(layout);
  thumb.setHue(hue);
  return thumbCanvas.toDataURL("image/png");
}

window.SphereArt = { create, orbImage, heroLayout, FLUTES };
})();
