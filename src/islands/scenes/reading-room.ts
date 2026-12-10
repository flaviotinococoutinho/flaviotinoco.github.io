/**
 * The reading room — the three.js scene behind the essay pages (docs/adr/0014-sala-de-leitura.md).
 *
 * A desk of aged wood, shelves, a window in the rain and a candle. The article is not in the scene: it is
 * the DOM sheet in the middle of the page, opaque, and this scene is only ever visible where the sheet is
 * not: the band above it and, on wide screens, the gutters beside it. Two stages (roomStage): in the gutters
 * the room keeps its own proportions and the sheet cuts it; in the band the room is composed as one strip at
 * the band's scale. Loaded on demand by <ft-reading-room> (src/islands/elements/ft-reading-room.ts), which
 * decides whether it runs at all; nothing here reads the DOM beyond the canvas it is given.
 *
 * The room is this site's room, not a stock one (the data come from src/core/chrome/room.ts):
 *   - the shelves hold the corpus: one spine per essay and one notebook per lab, in the order they were
 *     published, bound in the cloth of their stratum, as thick as the text is long;
 *   - the work being read is off the shelf — its neighbour leans into the gap — and lies on the desk with the
 *     works published before and after it, under a brass simplex of its stratum (point, segment, triangle,
 *     tetrahedron: the glyphs of the site), modelled as balls on rods;
 *   - the candle is a reading clock: it burns down as the article is read, and the rain eases at the end.
 *
 * Every object is modelled on a real one rather than on a primitive:
 *   - the candle stands in a turned brass chamberstick — a dish with a rolled rim, a stem with a knop, a socket
 *     with a flared bobeche and a ring handle (after the pewter chamberstick of Ostrander & Norris, New York,
 *     1848–50, Brooklyn Museum). Its wax is shaped in the vertex shader: a cup round the wick with a notch where
 *     it overflowed, the runs that left it, each ending in a bead, and the puddle on the bobeche, all growing as
 *     it burns; the wax lets the flame's light through near the top (translucency after Barré-Brisebois &
 *     Bouchard, GDC 2011). The wick is bent and its tip glows. The flame has the zones Faraday described (The
 *     Chemical History of a Candle, 1861): a blue base, a dark zone of unburnt vapour round the wick, the
 *     luminous zone of glowing soot, an orange tip and a faint outer mantle;
 *   - the books are hardbacks: two boards proud of the leaves by the squares, a rounded spine, leather spines
 *     with raised bands over the sewing cords and gilt fillets, cloth ones with gilt rules, a title panel, worn
 *     heads and tails, gilt top edges; the labs are notebooks with a paper label;
 *   - the wood is solid wood (after Liu, Dong, Hašan & Marschner, "Simulating the structure and texture of solid
 *     wood", ACM TOG 35(6), 2016): growth rings round a pith line tilted to the board, so that a flat-sawn face
 *     shows arches, with earlywood and latewood and fibre; the grain runs along each piece;
 *   - the window is set into the wall: the sash stands a reveal's depth behind the face of the wall, and the
 *     reveal, the sill and the frame move against each other as the eye moves (the parallax of a recess, as in
 *     interior mapping: van Dongen, "Interior mapping", CGI 2008); behind the rain, the houses across the street
 *     in the haze, their windows and the street lamps lit at night, and the candle reflected in the pane.
 *
 * Light: one analytic point light (the candle) and one area term (the window), Lambert for the diffuse, GGX for
 * the specular (Walter, Marschner, Li & Torrance, EGSR 2007) with Schlick's Fresnel and the height-correlated
 * Smith visibility, the window's roughness widened as an area light's (Karis, "Real shading in Unreal Engine 4",
 * SIGGRAPH 2013); metals reflect an analytic room (desk below, wall, the window and the flame). Relief — plaster,
 * grain, the bands of a spine — is bump mapping from screen-space derivatives (Mikkelsen, "Bump mapping
 * unparametrized surfaces on the GPU", 2010), so no tangents and no textures.
 *
 * What keeps it cheap:
 *   - no assets: every surface is a procedural fragment shader and every shape is built here, so the only
 *     download is this chunk;
 *   - no light system, shadow maps or post-processing, and analytic contact shadows;
 *   - about twenty draw calls; the books are one InstancedMesh and the wooden boards another;
 *   - only what the page leaves uncovered is shaded: the frame is rendered once under a scissor rectangle per
 *     region it is given (roomRegions), and not at all when there is none;
 *   - patterns finer than a pixel fade out by their screen-space derivative instead of aliasing;
 *   - the pixel ratio and the frame rate come from outside, below the display's.
 *
 * Colour: every colour arrives from the design tokens as sRGB and is converted to linear; lighting is
 * computed in linear light, its highlights bent by a shoulder (finish), encoded once by three's
 * linearToOutputTexel and dithered by ±½ of an 8-bit step.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  Euler,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Points,
  Quaternion,
  RedFormat,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  type IUniform,
  type Material,
} from 'three';
import { CANDLE_STUB, refog, type Rect, type RoomStage, type ShelfBook } from '../../core/chrome/room.ts';
import { STRATA } from '../../core/domain/strata.ts';
import { mulberry32, type PrngState } from '../../core/ontology/prng.ts';

/** An sRGB colour with components in [0, 1]. */
export type Rgb = readonly [r: number, g: number, b: number];

export interface RoomColors {
  readonly wall: Rgb;
  readonly wood: Rgb;
  readonly glass: Rgb;
  readonly flame: Rgb;
  /** The blue at the base of the flame, where the vapour burns completely. */
  readonly flameBase: Rgb;
  /** The glow of the wick's tip and the flame's: soot cooling. */
  readonly ember: Rgb;
  readonly wax: Rgb;
  /** Cloth of the covers, one per stratum in the order of STRATA (clothOf). */
  readonly covers: readonly Rgb[];
}

export interface RoomLayout {
  /** Viewport in CSS px. */
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  /** Edges of the sheet of paper in CSS px. */
  readonly sheetLeft: number;
  readonly sheetRight: number;
  /** Where the furniture goes (roomStage): in the gutters, or composed in the band above the sheet. */
  readonly stage: RoomStage;
  /** The band above the sheet with the page at its top: from the header's bottom to the paper's top, CSS px. */
  readonly bandTop: number;
  readonly bandBottom: number;
}

export interface RoomLight {
  /** Share of the light given by the candle, 0…1 (candleStrength). */
  readonly candle: number;
  /** Dark scheme: the window shows the street at night instead of an overcast sky. */
  readonly night: boolean;
}

/** What the room holds: the corpus, and the simplex of the work being read. */
export interface RoomContents {
  readonly books: readonly ShelfBook[];
  readonly simplex: 0 | 1 | 2 | 3;
}

export interface RoomFrame {
  /** Seconds, for the flame and the dust. */
  readonly time: number;
  /** Seconds of rain (advances slower when the room is calm). */
  readonly rainTime: number;
  /** The candle's intensity factor: flicker × kindle. */
  readonly flicker: number;
  /** Liveliness in [0, 1]: scales the turbulence of the flame and the brightness of the scene. */
  readonly liveliness: number;
  /** Fraction of the candle left (burn). */
  readonly burn: number;
  /** How hard it rains, RAIN_FLOOR…1 (rainfall). */
  readonly rainfall: number;
  /** The draught of the scrolling page and of the reader's hand, −1…1 (gust). */
  readonly gust: number;
  /** Offset of the eye from its place, in metres (eyeFor, smoothed): motion parallax. */
  readonly eye: readonly [x: number, y: number];
  /** The book under the pointer (index in RoomContents.books, −1 for none), and how far it is pulled out, 0…1. */
  readonly pulled: number;
  readonly pull: number;
  /** The parts of the viewport the paper leaves to the room (roomRegions): the only pixels drawn. */
  readonly regions: readonly Rect[];
  /** The top of the paper in the viewport, CSS px: the room darkens towards it as it does towards the sides. */
  readonly paperTop: number;
  /** How far the room has drifted up behind the page, CSS px at the wall (scrollDrift): parallax. */
  readonly drift: number;
}

export interface ReadingRoom {
  resize(layout: RoomLayout): void;
  recolor(colors: RoomColors, light: RoomLight): void;
  furnish(contents: RoomContents): void;
  render(frame: RoomFrame): void;
  /**
   * What is under the viewport point (x, y) in CSS px: the index of a book on the shelf, or −1. With `wipe`,
   * a point on the window clears the fog there (it comes back by itself, refog).
   */
  pointAt(x: number, y: number, wipe: boolean): number;
  /** Where the flame is on the screen, in CSS px. */
  flameAt(): readonly [x: number, y: number];
  dispose(): void;
}

/**
 * A shift lens, as in architectural photography: the camera looks level, so every vertical of the room
 * stays vertical on screen however far into a gutter it is, and the picture is the lower two thirds of a
 * taller frame (PerspectiveCamera#setViewOffset), which puts the desk in view without tilting down.
 */
const FOV = 48;
const FRAME = 1.5;
const CAMERA = new Vector3(0, 1.5, 5);
const WALL_Z = -1;
const CANDLE_Z = 1;
const STACK_Z = 0.9;
const MAX_BOOKS = 96;
const MAX_BOARDS = 16;
const MOTES = 72;
const SEED = 0x5a1a;
/** Height of the unburnt candle above its socket and the radius of its wax, in metres of the scene. */
const CANDLE_HEIGHT = 0.3;
const CANDLE_RADIUS = 0.03;
/** Where the candle leaves the chamberstick: the top of the socket, inside the bobeche. */
const SOCKET = 0.095;
/** How deep the melted pool sits below the rim of the wax. */
const CUP = 0.012;
/** How far the sash stands behind the face of the wall (at the window's scale). */
const REVEAL = 0.12;
/** Texels of the mask that says where the glass has been wiped, and the reach of a fingertip on it (uv). */
const WIPE = 64;
const WIPE_REACH = 0.1;
/** How far a book comes off the shelf towards the reader when it is pointed at, in metres. */
const PULL_OUT = 0.07;
/** The shadow of the sheet on the room: how far it reaches from the paper's edges (CSS px) and how dark it gets. */
const SHADE_REACH = 56;
const SHADE_DEPTH = 0.45;

const NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
`;

/**
 * What every lit material shares.
 *
 * roomLight — the light of a room read in: little ambient, so the light has a direction and a place. By day the
 * window is the key (a wrapped term, because it is an area, not a point) and falls off across the room, as in
 * Hammershøi's interiors; the candle is a warm accent with a pool of its own (Lambert, inverse-square falloff
 * softened so the pool reaches the wall), as in Georges de La Tour. At night the two trade places (recolor).
 *
 * ggx, gloss — the specular of both lights: GGX distribution with the height-correlated Smith visibility in
 * Hammon's approximation, times Schlick's Fresnel (taken at n·v, the cheaper form); the window, an area, has its
 * roughness widened (Karis 2013).
 *
 * roomEnv — what a metal reflects: the desk below the horizon, the wall at it, the dark ceiling above, and two
 * lobes for the window and the flame.
 *
 * bumped — a normal perturbed by a height field h in metres, from screen-space derivatives (Mikkelsen 2010).
 *
 * wood — solid wood (Liu et al. 2016): growth rings round a pith line along x, outside the piece and tilted to
 * it, distorted by noise; the earlywood/latewood profile of a ring; fibre along x. p in metres with x along the
 * grain; returns the tone and writes the relief (latewood stands proud of worn earlywood).
 *
 * fade, stripes — a pattern fades to its mean where a period is smaller than a pixel, instead of aliasing.
 *
 * sheetShade, vignette — the sheet stands above the room: the room darkens towards its edges (uSheet: left,
 * right, reach, depth; uSheetTop: the top edge; device px, y from the bottom); and candlelight does not reach
 * the corners of a room.
 *
 * shoulder — a shoulder for the highlights only (that of the Khronos PBR Neutral tone mapper, 2024): below the
 * knee a colour is left exactly as lit, so the tokens keep their hue and the dark scheme its shadows; above it
 * the brightest channel bends smoothly towards white, the others scaled with it so the hue holds. Continuous
 * with its first derivative at the knee.
 */
const COMMON = /* glsl */ `
uniform vec3 uCandlePos;
uniform vec3 uCandleColor;
uniform float uCandle;
uniform vec3 uWindowPos;
uniform vec3 uWindowColor;
uniform float uWindow;
uniform float uAmbient;
uniform float uBrightness;
uniform vec4 uSheet;
uniform float uSheetTop;
uniform vec2 uViewport;
uniform vec3 uWall;
uniform vec3 uWood;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec2 vUv;
${NOISE}
vec3 roomLight(vec3 p, vec3 n) {
  vec3 lc = uCandlePos - p;
  float dc = dot(lc, lc);
  float c = max(dot(n, lc) * inversesqrt(dc), 0.0) / (1.0 + 0.9 * dc);
  vec3 lw = uWindowPos - p;
  float dw = dot(lw, lw);
  float w = (0.3 + 0.7 * max(dot(n, lw) * inversesqrt(dw), 0.0)) / (1.0 + 0.45 * dw);
  return vec3(uAmbient) + uCandleColor * (uCandle * 3.6 * c) + uWindowColor * (uWindow * w);
}
float ggx(vec3 n, vec3 v, vec3 l, float a) {
  float h = max(dot(n, normalize(l + v)), 0.0);
  float nl = max(dot(n, l), 0.0);
  float nv = max(dot(n, v), 0.001);
  float d = h * h * (a * a - 1.0) + 1.0;
  return nl * a * a / (6.2832 * d * d * (nl * (nv * (1.0 - a) + a) + nv * (nl * (1.0 - a) + a)) + 0.00001);
}
vec3 gloss(vec3 p, vec3 n, float rough, vec3 f0) {
  vec3 v = normalize(cameraPosition - p);
  vec3 lc = uCandlePos - p;
  float dc = dot(lc, lc);
  float a = rough * rough;
  vec3 f = f0 + (1.0 - f0) * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  return f * (uCandleColor * (uCandle * 3.6 * ggx(n, v, lc * inversesqrt(dc), a) / (1.0 + 0.9 * dc)) + uWindowColor * (uWindow * 0.3 * ggx(n, v, normalize(uWindowPos - p), max(a, 0.3))));
}
vec3 roomEnv(vec3 p, vec3 n) {
  vec3 r = reflect(normalize(p - cameraPosition), n);
  return mix(uWood, uWall, smoothstep(-0.3, 0.2, r.y)) * (uAmbient + 0.3 * uWindow) * (1.0 - 0.6 * smoothstep(0.2, 0.9, r.y))
    + uWindowColor * (uWindow * pow(max(dot(r, normalize(uWindowPos - p)), 0.0), 8.0))
    + uCandleColor * (uCandle * 2.0 * pow(max(dot(r, normalize(uCandlePos - p)), 0.0), 40.0));
}
vec3 bumped(vec3 n, float h) {
  vec3 dx = dFdx(vWorld);
  vec3 dy = dFdy(vWorld);
  vec3 r1 = cross(dy, n);
  vec3 r2 = cross(n, dx);
  float det = dot(dx, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}
float fade(float x) {
  return smoothstep(0.2, 0.6, fwidth(x));
}
float stripes(float x, float frequency) {
  float f = x * frequency;
  return mix(0.5 + 0.5 * sin(f), 0.5, smoothstep(0.6, 2.4, fwidth(f)));
}
float wood(vec3 p, float seed, out float h) {
  vec2 q = p.yz + vec2(0.24 + 0.1 * fract(seed * 0.37), 0.08 * sin(seed * 5.0)) + p.x * vec2(0.015, 0.03);
  float r = length(q) * 95.0 + 1.5 * vnoise(vec2(p.x * 1.2, seed * 7.0)) + 0.6 * vnoise(vec2(p.x * 3.0, (p.y + p.z) * 40.0));
  float a = (p.y + p.z) * 500.0;
  float late = mix(smoothstep(0.55, 0.85, fract(r)) * smoothstep(1.0, 0.93, fract(r)), 0.3, fade(r));
  float fibre = mix(vnoise(vec2(p.x * 8.0, a)), 0.5, fade(a));
  h = 0.00012 * late - 0.00003 * fibre;
  return 1.05 - 0.34 * late - 0.16 * fibre;
}
float sheetShade() {
  vec2 d = vec2(max(uSheet.x - gl_FragCoord.x, gl_FragCoord.x - uSheet.y), gl_FragCoord.y - uSheetTop);
  return mix(1.0 - uSheet.w, 1.0, smoothstep(0.0, uSheet.z, length(max(d, 0.0))));
}
float vignette() {
  vec2 q = (gl_FragCoord.xy / uViewport - 0.5) * vec2(1.0, 0.8);
  return 1.0 - 0.3 * smoothstep(0.3, 0.8, length(q));
}
vec3 shoulder(vec3 c) {
  const float knee = 0.7;
  const float d = 1.0 - knee;
  float peak = max(c.r, max(c.g, c.b));
  if (peak <= knee) return c;
  return c * ((1.0 - d * d / (peak + d - knee)) / peak);
}
vec4 finish(vec3 linear) {
  vec3 exposed = linear * uBrightness * sheetShade() * vignette() * 1.12;
  vec4 o = linearToOutputTexel(vec4(shoulder(exposed), 1.0));
  o.rgb += (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
  return o;
}
`;

/**
 * One vertex shader for everything lit but the wax. vLocal is the point before the instance's transform, in
 * metres for an instance (position × its scale). A bracket (aTint.a = −1) is a box whose lower front edge goes
 * to the wall: a wedge, its front face the slope. mat3(instanceMatrix) = R·S, so a normal n of the unit shape
 * becomes R·S⁻¹·n = mat3(instanceMatrix)·(n / s²), right for curved normals too.
 */
const VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec2 vUv;
#ifdef USE_INSTANCING
attribute vec4 aTint;
varying vec4 vTint;
#endif
void main() {
  vec3 p = position;
  vec3 n = normal;
  vLocal = p;
  #ifdef USE_INSTANCING
  vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  if (aTint.a < -0.5) {
    if (p.y < 0.0) p.z = -0.5;
    if (n.z > 0.5) n = vec3(0.0, -0.7071, 0.7071);
  }
  vLocal = p * s;
  p = (instanceMatrix * vec4(p, 1.0)).xyz;
  n = mat3(instanceMatrix) * (n / (s * s));
  vTint = aTint;
  #endif
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * n);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/**
 * The shape of the wax's side, shared by its vertex shader, which builds the mesh with it, and its fragment
 * shader, which shades every pixel with the normal of this shape rather than the mesh's (a drip is narrower than
 * a few rows of any mesh worth drawing). a: the angle about the axis (lathe: x = r·sin a, z = r·cos a); y: the
 * height; metres at k = 1.
 *
 * runs — the runs of wax down the side, in radii above the body. Each is a rivulet, thin where it left the rim and
 * thicker below (the wax sets as it goes and what follows piles up behind), that wanders a little and ends in a
 * bead, a rounded drop wider than the rivulet: across, Gaussian ridges. The fresh run leaves the notch and grows
 * as the candle burns. The others formed at rims the candle has since burned down from, stratified between its
 * full height and its stub: one appears once the rim falls below the height where it formed, runs from the rim
 * (its upper part burned away) to a bead that stays where it set, and is gone once the rim passes the bead. So
 * a new candle has a single run, and the drips gather and are eaten as the reading goes on.
 *
 * body — the taper itself, a little uneven, as a dipped one is.
 */
const WAX_SHAPE = /* glsl */ `
uniform vec3 uWaxShape;
float runs(float a, float y) {
  float r = 0.0;
  for (int i = 0; i < 7; i++) {
    float f = float(i);
    float top = i == 0 ? uWaxShape.y : ${CANDLE_HEIGHT} - 0.03 * (f - 1.0 + hash21(vec2(f, 2.0)));
    float end = top - (i == 0 ? uWaxShape.y * (0.45 + 0.5 * uWaxShape.z) : 0.04 + 0.08 * hash21(vec2(f, 3.0)));
    float d = (mod(a + 0.4 - 2.4 * f + 0.04 * sin(y * 90.0 + f * 3.0) + 3.1416, 6.2832) - 3.1416) / (0.14 + 0.07 * hash21(vec2(f, 4.0)));
    float v = (y - end) / (0.25 * uWaxShape.x);
    float rivulet = smoothstep(0.5, 1.5, v) * smoothstep(top + 0.002, top - 0.008, y) * (0.06 + 0.07 * clamp((top - y) / (top - end), 0.0, 1.0));
    r += step(uWaxShape.y, top + 0.0001) * (exp(-d * d) * rivulet + 0.2 * exp(-d * d / 2.4 - v * v));
  }
  return r;
}
float body(float a, float y) {
  return 1.0 + 0.03 * vnoise(vec2(sin(a), cos(a)) * 2.0 + vec2(0.0, y * 30.0));
}
float radius(float a, float y) {
  return uWaxShape.x * (body(a, y) + runs(a, y));
}
`;

/**
 * The wax, shaped here on a grid of angle (uv.x) and a parameter s (position.y): s in [−1, 0] is the puddle on
 * the bobeche, from its edge to the candle; [0, 1] the side (WAX_SHAPE), from the puddle to the rim; [1, 2] the
 * top, from the rim to the wick. uWaxShape: radius, height and how much of the candle is spent (0…1), in metres
 * at k = 1 (the mesh carries the scale). The rim is notched where the cup overflowed, above the fresh run. Inside
 * the rim the top falls into a cup and a flat pool; the puddle spreads as wax runs down. The normal is that of
 * the shape itself, by finite differences.
 */
const WAX_VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec2 vUv;
${NOISE}
${WAX_SHAPE}
vec3 waxAt(float a, float s) {
  vec2 d = vec2(sin(a), cos(a));
  float g = mod(a + 0.4 + 3.1416, 6.2832) - 3.1416;
  float rim = uWaxShape.y - ${CUP} * exp(-8.0 * g * g) + 0.006 * (vnoise(d * 2.5 + 7.0) - 0.5);
  float base = 0.003 + 0.004 * uWaxShape.z;
  float y = mix(base, rim, clamp(s, 0.0, 1.0));
  float r = radius(a, y);
  if (s > 1.0) {
    float t = s - 1.0;
    r *= 1.0 - t;
    y += 0.002 * sin(3.1416 * min(t / 0.08, 1.0)) - (rim - uWaxShape.y + ${CUP}) * smoothstep(0.06, 0.34, t);
  }
  if (s < 0.0) {
    r -= s * uWaxShape.x * (0.2 + 0.5 * uWaxShape.z) * (0.5 + vnoise(d * 1.6 + 3.0));
    y *= 1.0 - 0.5 * s * s;
  }
  return vec3(d.x * r, y, d.y * r);
}
void main() {
  float a = 6.2832 * uv.x;
  float s = position.y;
  vec3 p = waxAt(a, s);
  vec3 n = normalize(cross(waxAt(a + 0.005, s) - p, waxAt(a, s + 0.005) - p));
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * n);
  vLocal = p;
  vUv = vec2(uv.x, s);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/**
 * Wax: satin where it set, smoother on the runs (they set from a liquid), glassy in the pool; and the flame's
 * light carried through it (Barré-Brisebois & Bouchard 2011), falling off exponentially with the depth it
 * travels: a glow in the cup and its thin rim, and a fainter one down the body. Tinted by the wax twice over,
 * because wax absorbs the blue first. Wax scatters more of the light it gets than the room around it does, so it
 * takes less of the ambient term, and less still down at the bobeche, which shades it.
 *
 * On the side the normal is that of WAX_SHAPE at the pixel: for r(a, y), n ∝ e_r − ∂r/∂y·e_y − (∂r/∂a)/r·e_t
 * (the cross product of the surface's two tangents), by finite differences. The wax stands upright at a uniform
 * scale (placeCandle), so a direction in its frame is one in the world.
 */
const WAX = /* glsl */ `
${COMMON}
${WAX_SHAPE}
uniform vec3 uTint;
void main() {
  float a = atan(vLocal.x, vLocal.z);
  float y = vLocal.y;
  float r = radius(a, y);
  float ra = radius(a + 0.02, y);
  float rb = radius(a - 0.02, y);
  float ry = radius(a, y + 0.0015);
  float rz = radius(a, y - 0.0015);
  vec3 o = vec3(sin(a), 0.0, cos(a));
  vec3 side = normalize(o - vec3(0.0, (ry - rz) / 0.003, 0.0) - vec3(o.z, 0.0, -o.x) * ((ra - rb) / (0.04 * r)));
  float cavity = clamp(((ra + rb - 2.0 * r) / (0.0004 * r * r) + (ry + rz - 2.0 * r) / 0.00000225) * 0.004, -1.0, 1.0);
  float onSide = step(0.0, vUv.y) * step(vUv.y, 1.0);
  vec3 n = onSide > 0.5 ? side : normalize(vNormal);
  float pool = smoothstep(1.3, 1.45, vUv.y);
  float depth = max(uWaxShape.y - y, 0.0);
  float glow = 2.4 * exp(-depth / 0.025) * (0.6 + 0.4 * pool) + 0.5 * exp(-depth / 0.1);
  float shade = 1.0 + onSide * (0.12 * max(-cavity, 0.0) - 0.45 * max(cavity, 0.0));
  vec3 light = (roomLight(vWorld, n) - 0.45 * uAmbient) * (0.7 + 0.3 * smoothstep(0.0, 0.08, y)) * shade;
  float drip = onSide * smoothstep(0.02, 0.06, r / uWaxShape.x - body(a, y));
  gl_FragColor = finish(uTint * light + uTint * uTint * uCandleColor * (uCandle * glow) + gloss(vWorld, n, mix(mix(0.4, 0.2, drip), 0.08, pool), vec3(0.04)));
}
`;

/**
 * Planks along x, each with its own tone, of solid wood with the pith of each plank elsewhere; seams between
 * them; wear where hands rest, which takes the varnish's sheen with it; and the shadow of what stands on the
 * desk, from the distance to its footprint, a rounded rectangle (the signed distance of Quílez): uBlob x, z and
 * half sizes; uBlobShape its turn about y, the radius of its corners and how dark it gets. A tight term where it
 * touches the desk, a wide one for the light it keeps off.
 */
const DESK = /* glsl */ `
${COMMON}
uniform vec4 uBlob[2];
uniform vec3 uBlobShape[2];
void main() {
  vec2 p = vWorld.xz;
  float row = p.y / 0.42 + 0.035 * vnoise(vec2(p.x * 0.7, 1.0));
  float plank = floor(row);
  float f = fract(row);
  float h;
  float g = wood(vec3(p.x + plank * 7.3, -0.02, (f - 0.5) * 0.42), plank, h);
  float seam = smoothstep(0.0, 0.03, min(f, 1.0 - f));
  float wear = vnoise(p * 1.3);
  vec3 albedo = uWood * (0.84 + 0.26 * hash21(vec2(plank, 3.0))) * g * mix(0.45, 1.0, seam) * (0.9 + 0.2 * wear);
  float contact = 1.0;
  for (int i = 0; i < 2; i++) {
    vec3 s = uBlobShape[i];
    vec2 d = p - uBlob[i].xy;
    vec2 q = abs(vec2(cos(s.x) * d.x - sin(s.x) * d.y, sin(s.x) * d.x + cos(s.x) * d.y)) - uBlob[i].zw + s.y;
    float sd = max(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - s.y, 0.0);
    contact *= 1.0 - s.z * (0.55 * exp(-sd / 0.015) + 0.45 * exp(-sd / 0.14));
  }
  vec3 n = bumped(normalize(vNormal), h + 0.0004 * seam);
  gl_FragColor = finish((albedo * roomLight(vWorld, n) + gloss(vWorld, n, 0.42 + 0.3 * wear, vec3(0.04))) * contact);
}
`;

/**
 * Plaster above — mottled, with a damp stain under the window, and a relief that the low light picks out — and
 * a wainscot of tongue-and-groove boards below, the grain upright, under a rounded rail. The shelves darken the
 * wall under them and behind their books (uShelfA, uShelfB: centre x, half width, height).
 */
const WALL = /* glsl */ `
${COMMON}
uniform vec3 uShelfA;
uniform vec3 uShelfB;
float shelfShade(vec2 p, vec3 s) {
  float within = smoothstep(s.y + 0.12, s.y - 0.02, abs(p.x - s.x));
  float under = smoothstep(0.3, 0.0, s.z - p.y) * step(p.y, s.z);
  float behind = smoothstep(0.55, 0.0, p.y - s.z) * step(s.z, p.y);
  return 1.0 - within * (0.4 * under + 0.28 * behind);
}
void main() {
  vec2 p = vWorld.xy;
  float mottle = 0.6 * vnoise(p * 1.1) + 0.4 * vnoise(p * 6.1);
  float stain = smoothstep(0.9, 0.0, length((p - vec2(uWindowPos.x, uWindowPos.y - 0.9)) * vec2(1.4, 1.0))) * vnoise(p * 3.0);
  vec3 plaster = uWall * (0.84 + 0.3 * mottle) * (1.0 - 0.2 * stain);
  float bx = p.x / 0.16;
  float board = floor(bx);
  float bf = fract(bx);
  float seam = smoothstep(0.0, 0.06, min(bf, 1.0 - bf));
  float panel = 1.0 - smoothstep(0.755, 0.76, p.y);
  float rail = smoothstep(0.695, 0.705, p.y) * panel;
  float h;
  float g = wood(rail > 0.5 ? vec3(p.x, 0.0, p.y - 0.73) : vec3(p.y, (bf - 0.5) * 0.16, 0.0), rail > 0.5 ? 11.0 : board, h);
  vec3 boards = uWood * (0.8 + 0.3 * hash21(vec2(board, 8.0))) * mix(0.5, 1.0, seam) * (1.0 - 0.35 * smoothstep(0.62, 0.7, p.y));
  vec3 albedo = mix(plaster, mix(boards, uWood * 1.2, rail) * g, panel) * shelfShade(p, uShelfA) * shelfShade(p, uShelfB);
  float relief = mix(0.0004 * (mottle + 0.5 * vnoise(p * 40.0)), h + mix(0.002 * seam, 0.008 * sin(52.36 * (p.y - 0.7)), rail), panel);
  gl_FragColor = finish(albedo * roomLight(vWorld, bumped(normalize(vNormal), relief)));
}
`;

/**
 * The window, set into the wall: this quad is the opening at the face of the wall, and the sash stands REVEAL
 * behind it. The ray from the eye through a point of the quad is followed to the sash's plane; where it leaves
 * the opening before getting there, it has met a side of the reveal — plaster at the jambs and the head, the
 * wooden sill at the bottom — lit more the nearer the glass.
 *
 * The sash is a sash window (two sashes on a meeting rail, each with a cross of glazing bars), each member of
 * solid wood with the grain along it and moulded towards the glass. Behind the old glass, which wavers a little,
 * the houses across the street at 60 m, in the haze of the rain: roofs and chimneys against an overcast sky,
 * their windows and three street lamps, out of focus, lit at night. Rain is two layers of drops sliding down tall
 * cells along paths bent by noise, each with a head and the trail it leaves; uRainfall thins them out. The lower
 * panes fog, and a trail wipes the fog where it ran, as does the reader's pointer (uWipe, a mask that fades as
 * the glass fogs over again). At night the pane is also a dark mirror: the candle shows in it.
 */
const WINDOW = /* glsl */ `
${COMMON}
uniform vec3 uGlass;
uniform vec2 uSize;
uniform float uScale;
uniform float uRain;
uniform float uRainfall;
uniform float uNight;
uniform sampler2D uWipe;
const vec3 REST = vec3(${CAMERA.x.toFixed(2)}, ${CAMERA.y.toFixed(2)}, ${CAMERA.z.toFixed(2)});
vec2 rainLayer(vec2 q, float t, float scale, float seed) {
  vec2 st = q * vec2(scale, scale * 0.28);
  float column = floor(st.x);
  st.y += t * (0.35 + 0.5 * hash21(vec2(column, seed))) + 10.0 * hash21(vec2(column, seed + 1.0));
  vec2 id = floor(st);
  vec2 f = fract(st);
  float n = hash21(id + seed);
  float x = 0.5 + (n - 0.5) * 0.5 + 0.16 * (vnoise(vec2(st.y * 1.7, n * 9.0)) - 0.5);
  float dx = (f.x - x) / scale;
  float dy = (f.y - 0.15) / (scale * 0.28);
  float size = 0.6 + 0.8 * fract(n * 7.3);
  float head = smoothstep(0.014 * size, 0.004 * size, length(vec2(dx, dy * 0.55)));
  float trail = smoothstep(0.005 * size, 0.0, abs(dx)) * smoothstep(0.15, 0.2, f.y) * (1.0 - smoothstep(0.2, 0.95, f.y));
  return step(1.0 - 0.5 * uRainfall, n) * vec2(head, trail);
}
void main() {
  float k = uScale;
  vec2 centre = vWorld.xy - (vUv - 0.5) * uSize;
  vec3 eye = vWorld - cameraPosition;
  vec3 back = vWorld + eye * (${REVEAL} * k / -eye.z);
  vec2 o = back.xy - centre;
  vec2 face = vWorld.xy - centre;
  vec2 beyond = abs(o) - uSize * 0.5;
  vec2 at = (sign(o) * uSize * 0.5 - face) / (o - face);
  float t = min(beyond.x > 0.0 ? at.x : 2.0, beyond.y > 0.0 ? at.y : 2.0);
  vec3 rn = beyond.x > 0.0 && (beyond.y <= 0.0 || at.x < at.y) ? vec3(-sign(o.x), 0.0, 0.0) : vec3(0.0, -sign(o.y), 0.0);
  vec3 rp = mix(vWorld, back, min(t, 1.0));
  vec3 side = mix(uWall * (0.9 + 0.2 * vnoise(rp.xy * 9.0 + rp.z * 7.0)), uWood * 1.15, step(0.5, rn.y));
  vec3 reveal = side * (roomLight(rp, rn) + uWindowColor * (uWindow * (0.15 + 0.45 * t) * (1.0 + 0.5 * rn.y)));
  float edge = max(beyond.x, beyond.y);
  float inReveal = smoothstep(-fwidth(edge), fwidth(edge), edge);
  vec2 a = o + uSize * 0.5;
  float vert = min(min(a.x, uSize.x - a.x) - 0.05 * k, abs(o.x) - 0.011 * k);
  float hori = min(min(a.y, uSize.y - a.y) - 0.05 * k, min(abs(o.y - 0.04 * uSize.y) - 0.022 * k, min(abs(o.y - 0.27 * uSize.y), abs(o.y + 0.21 * uSize.y)) - 0.01 * k));
  float m = min(vert, hori);
  float frame = smoothstep(fwidth(m), -fwidth(m), m);
  float along = step(vert, hori);
  float hh;
  float hv;
  float g = mix(wood(vec3(o / k, 0.0), 7.0, hh), wood(vec3(o.yx / k, 0.0), 3.0, hv), along);
  float mould = smoothstep(-0.008 * k, 0.0, m);
  vec3 n = bumped(vec3(0.0, 0.0, 1.0), mix(hh, hv, along) * k - 0.006 * k * mould * mould);
  vec3 sash = uWood * 1.1 * g * roomLight(back, n) + uWindowColor * (uWindow * 0.3 * mould);
  vec2 q = a / k;
  vec2 far = (eye.xy / -eye.z - (centre - REST.xy) / (REST.z - vWorld.z)) * 70.0 + 0.3 * (vnoise(q * 3.0) - 0.5);
  float house = floor(far.x / 7.0);
  float hx = fract(far.x / 7.0);
  float eaves = -2.5 + 4.0 * hash21(vec2(house, 4.0));
  float gable = step(0.55, hash21(vec2(house, 6.0)));
  float roof = eaves + mix(1.8, 2.4 * (1.0 - 2.0 * abs(hx - 0.5)), gable) + 1.3 * step(abs(hx - 0.2 - 0.6 * hash21(vec2(house, 5.0))), 0.025);
  float wall = smoothstep(0.06, -0.06, far.y - roof) * smoothstep(0.0, 0.01, min(hx, 1.0 - hx));
  vec2 cell = vec2(hx * 4.0, (far.y + 31.0) / 3.1);
  float pane = smoothstep(0.3, 0.12, abs(fract(cell.x) - 0.5)) * smoothstep(0.34, 0.16, abs(fract(cell.y) - 0.45)) * step(far.y, eaves - 0.8);
  vec3 sky = uGlass * mix(0.82, 1.12, smoothstep(-2.0, 12.0, far.y));
  vec3 front = uGlass * (0.5 + 0.14 * hash21(vec2(house, 7.0))) * (1.0 - 0.3 * (1.0 - gable) * step(eaves, far.y)) * (1.0 - 0.28 * pane);
  vec3 view = mix(sky, mix(front, sky, 0.35), wall);
  view += uCandleColor * (uNight * 0.4 * wall * pane * step(0.6, hash21(floor(cell) + 3.0 * house)));
  for (int i = 0; i < 3; i++) {
    float d = length(far - vec2(-10.0 + 9.0 * float(i) + 3.0 * hash21(vec2(float(i), 1.0)), -3.5 + hash21(vec2(float(i), 2.0))));
    view += uCandleColor * (uNight * (0.8 * exp(-d * d * 14.0) + 0.12 * exp(-d * d)));
  }
  vec2 rain = rainLayer(q, uRain, 9.0, 1.0) + 0.6 * rainLayer(q, uRain * 1.3, 17.0, 5.0);
  float fog = (0.25 + 0.75 * uRainfall) * smoothstep(0.9, 0.0, a.y / uSize.y) * (0.45 + 0.55 * vnoise(q * 5.0)) * (1.0 - 0.85 * min(1.0, rain.y + rain.x)) * (1.0 - texture2D(uWipe, a / uSize).r);
  float clearing = 1.0 + 0.3 * (1.0 - uRainfall);
  float seen = 1.0 - 0.7 * fog;
  vec3 glass = view * clearing * (1.0 + (0.55 * rain.x + 0.3 * rain.y) * seen + 0.12 * step(0.992, hash21(floor(q * 140.0))));
  glass = mix(glass, uGlass * mix(1.45, 1.05, uNight) * clearing + uCandleColor * (uNight * 0.22 * uCandle), 0.72 * fog);
  vec3 mirror = vec3(uCandlePos.xy, 2.0 * back.z - uCandlePos.z) - cameraPosition;
  vec2 r = (cameraPosition.xy + mirror.xy * ((back.z - cameraPosition.z) / mirror.z) - back.xy) / (k * vec2(0.012, 0.03));
  glass += uCandleColor * (uNight * uCandle * (1.0 - 0.6 * fog) * exp(-dot(r, r)));
  gl_FragColor = finish(mix(mix(glass * uWindow * 0.65, sash, frame), reveal, inReveal));
}
`;

/**
 * The wooden pieces, tinted by their instance; aTint.a is the kind of piece (Piece). Solid wood with the grain
 * along the piece: along a board, a sill or the head of a casing, up a bracket or a side of the casing. The front
 * edge of a board is rounded (a bullnose): its normal turns up and down across the face.
 */
const WOOD = /* glsl */ `
${COMMON}
varying vec4 vTint;
void main() {
  vec3 n = normalize(vNormal);
  float kind = vTint.a;
  if (abs(kind) < 0.5 && n.z > 0.5) n = normalize(n + vec3(0.0, 2.4 * vUv.y - 1.2, 0.0));
  float h;
  float g = wood(kind < -0.5 || kind > 1.5 ? vLocal.yxz : vLocal, floor((vWorld.x - vLocal.x) * 7.0) + kind, h);
  n = bumped(n, h);
  gl_FragColor = finish(vTint.rgb * g * roomLight(vWorld, n) + gloss(vWorld, n, 0.45, vec3(0.04)));
}
`;

/**
 * The books (geometry: book), tinted by their instance; aTint.a is the form (0 essay, 1 lab) plus a seed in
 * [0, 1). On the spine (uv.x 0.35…0.65): an essay bound in leather (seed ≥ 0.45) has raised bands over the cords
 * it is sewn on, a gilt fillet either side of each, and a dark title panel; one in cloth has gilt rules at the
 * head and the tail; both carry a gilt title. A lab is a notebook with a paper label and its title in ink. The
 * cloth has a grain, is faded on the spine by the light it has seen and rubbed at the caps, the joints and the
 * corners; the boards are blind-stamped with a frame, an essay's with a gilt lozenge too. The leaves are cream
 * with the lines of their gatherings, shadowed between the boards, and gilt at the head of some essays. Gilt is
 * a metal: the flame's hue reflecting the room.
 */
const BOOKS = /* glsl */ `
${COMMON}
uniform vec3 uGilt;
uniform vec3 uPages;
varying vec4 vTint;
void main() {
  vec3 n = normalize(vNormal);
  float seed = fract(vTint.a);
  float essay = 1.0 - step(1.0, vTint.a);
  float page = step(1.5, vUv.x);
  float x = (vUv.x - 0.5) / 0.3;
  float spine = step(abs(x), 0.5) * (1.0 - page);
  float board = (1.0 - spine) * (1.0 - page);
  float v = vUv.y;
  float leather = essay * step(0.45, seed);
  float band = abs(fract(v * 5.0 + 0.5) - 0.5) * 0.2 + step(0.4, abs(v - 0.5));
  float raised = leather * spine * smoothstep(0.011, 0.005, band);
  float title = spine * step(0.62, v) * step(v, 0.78) * step(abs(x), 0.42);
  float label = (1.0 - essay) * spine * step(0.56, v) * step(v, 0.76) * step(abs(x), 0.36);
  float letters = step(abs(x), 0.32) * step(abs(fract(v * 24.0) - 0.5), 0.13) * step(0.45, vnoise(vec2(x * 22.0 + seed * 40.0, floor(v * 24.0))));
  float bu = min(vUv.x, 1.0 - vUv.x) / 0.35;
  float e = min(min(bu, 1.0 - bu), min(v, 1.0 - v));
  float grain = mix(vnoise(vec2(vLocal.x + vLocal.z, vLocal.y) * 150.0), 0.5, fade(vLocal.y * 150.0));
  float wear = (spine * (smoothstep(0.05, 0.0, min(v, 1.0 - v)) + 0.6 * smoothstep(0.42, 0.5, abs(x))) + 0.7 * board * smoothstep(0.06, 0.0, min(bu, min(v, 1.0 - v)))) * (0.4 + 0.6 * vnoise(vLocal.xy * 90.0 + vLocal.z * 50.0));
  vec3 cloth = vTint.rgb * (0.9 + 0.2 * grain) * mix(1.0, 0.5, title * leather) * mix(1.0, 1.12, spine);
  cloth = mix(cloth, cloth * 1.7 + 0.03, 0.45 * wear) * (1.0 - 0.25 * board * smoothstep(0.012, 0.004, abs(e - 0.07)));
  cloth = mix(cloth, mix(uPages, vTint.rgb * 0.5, letters), label);
  vec3 leaves = uPages * (0.88 + 0.08 * stripes(vLocal.x, 900.0) + 0.06 * vnoise(vLocal.yz * 60.0)) * (1.0 - 0.35 * smoothstep(0.3, 0.5, abs(vUv.x - 2.5)));
  float gilt = clamp(leather * spine * smoothstep(0.004, 0.0015, abs(band - 0.016)) + essay * spine * smoothstep(0.004, 0.0015, abs(abs(v - 0.5) - 0.44)) + essay * title * letters + essay * board * step(abs(bu - 0.5) * 0.5 + abs(v - 0.5), 0.035) + essay * page * step(0.7, seed) * step(0.9, v), 0.0, 1.0);
  vec3 nb = bumped(n, 0.002 * raised + 0.0002 * grain * (1.0 - page));
  vec3 diffuse = mix(cloth, leaves, page) * roomLight(vWorld, nb) + gloss(vWorld, nb, mix(0.65, 0.4, leather), vec3(0.04));
  gl_FragColor = finish(mix(diffuse, uGilt * roomEnv(vWorld, nb) + gloss(vWorld, nb, 0.3, uGilt), gilt));
}
`;

/**
 * Turned brass, and the wick. uMatter: metal (0, 1), roughness, and how much the tip glows (the wick: its top
 * quarter, an ember). Brass reflects the room through its tint (F0); a tarnish varies its reflectance and its
 * roughness; anything else is a dielectric lit like the rest.
 */
const OBJECT = /* glsl */ `
${COMMON}
uniform vec3 uTint;
uniform vec3 uEmber;
uniform vec3 uMatter;
void main() {
  vec3 n = normalize(vNormal);
  float m = uMatter.x;
  float tarnish = 0.6 * vnoise(vWorld.xz * 140.0 + vWorld.y * 60.0) + 0.4 * vnoise(vWorld.xz * 30.0);
  vec3 f0 = mix(vec3(0.04), uTint * (0.84 + 0.18 * tarnish), m);
  vec3 c = (1.0 - m) * uTint * roomLight(vWorld, n) + m * f0 * roomEnv(vWorld, n) + gloss(vWorld, n, uMatter.y + 0.08 * m * tarnish, f0);
  gl_FragColor = finish(c + uEmber * (uMatter.z * uCandle * 3.0 * smoothstep(0.7, 1.0, vLocal.y)));
}
`;

const BILLBOARD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * The flame, in Faraday's zones: an envelope round at the base and drawn to a point (√t·(1 − t)^0.85), its edge
 * and tip moved by two bands of noise rising through it and leaning with uSway (its own sway plus the draught of
 * the page). Inside it: the blue of the base (uFlameBase), strongest low and at the sides; the dark zone of
 * unburnt vapour round the wick, where the wick shows; the luminous zone of glowing soot, washed towards white
 * in its hottest part; the tip cooling to orange (uEmber); and a faint mantle round it all.
 */
const FLAME = /* glsl */ `
uniform vec3 uCandleColor;
uniform vec3 uFlameBase;
uniform vec3 uEmber;
uniform float uCandle;
uniform float uBrightness;
uniform float uSway;
uniform float uTime;
uniform float uLive;
varying vec2 vUv;
${NOISE}
void main() {
  float y = vUv.y;
  float slow = vnoise(vec2(y * 3.0 - uTime * 2.2, uTime * 0.7)) - 0.5;
  float fast = vnoise(vec2(y * 7.0 - uTime * 4.0, 3.0 + uTime)) - 0.5;
  float t = clamp((y - 0.06) / 0.92, 0.0, 1.0);
  float x = vUv.x - 0.5 - (uSway + 0.1 * uLive * slow) * t * t - 0.03 * uLive * fast * t;
  float e = abs(x) / (0.52 * sqrt(t) * pow(1.0 - t, 0.85) * (1.0 + 0.12 * uLive * slow) + 0.0001);
  float lum = smoothstep(1.0, 0.45, e) * smoothstep(0.1, 0.35, t) * (1.0 - 0.75 * smoothstep(0.5, 0.1, e) * smoothstep(0.42, 0.15, t));
  float blue = smoothstep(1.05, 0.7, e) * smoothstep(0.42, 0.04, t) * (0.35 + 0.65 * smoothstep(0.1, 0.8, e));
  vec3 c = mix(uCandleColor, vec3(1.0), 0.7 * smoothstep(0.6, 0.0, e) * smoothstep(0.2, 0.45, t) * smoothstep(0.85, 0.5, t));
  c = mix(c, uEmber, 0.6 * smoothstep(0.55, 1.0, t)) * lum * (1.4 - 0.6 * t);
  c += uFlameBase * (1.1 * blue) + uCandleColor * (0.12 * smoothstep(1.5, 0.9, e) * step(0.06, y));
  gl_FragColor = linearToOutputTexel(vec4(c * uBrightness, min(1.0, uCandle)));
}
`;

const HALO = /* glsl */ `
uniform vec3 uCandleColor;
uniform float uCandle;
uniform float uBrightness;
varying vec2 vUv;
void main() {
  vec2 d = vUv - 0.5;
  float a = exp(-dot(d, d) * 36.0) * 0.4 * uCandle * uBrightness;
  gl_FragColor = linearToOutputTexel(vec4(uCandleColor, a));
}
`;

/** Dust in the candlelight: each mote rises slowly, drifts on two sinusoids of its own and wraps round. */
const MOTE_VERTEX = /* glsl */ `
attribute float aSeed;
uniform float uTime;
uniform float uPixel;
varying float vLight;
void main() {
  vec3 p = position;
  p.x += 0.12 * sin(uTime * 0.13 + aSeed * 41.0);
  p.z += 0.1 * cos(uTime * 0.11 + aSeed * 23.0);
  p.y = fract(p.y / 1.3 + uTime * 0.008 * (0.5 + aSeed)) * 1.3;
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = uPixel * (1.5 + 2.5 * aSeed) * 4.0 / max(1.0, -view.z);
  vLight = 1.0 / (1.0 + 4.0 * dot(p - vec3(0.0, 0.5, 0.0), p - vec3(0.0, 0.5, 0.0)));
}
`;
const MOTE = /* glsl */ `
uniform vec3 uCandleColor;
uniform float uCandle;
uniform float uBrightness;
varying float vLight;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.1, length(d)) * 0.5 * vLight * uCandle * uBrightness;
  gl_FragColor = linearToOutputTexel(vec4(uCandleColor, a));
}
`;

type V3 = readonly [x: number, y: number, z: number];
type V2 = readonly [u: number, v: number];
/** A profile for a lathe: [radius, height] points. */
type Profile = readonly V2[];
/** The kinds of wooden piece, carried in aTint.a (WOOD): a board, a bracket, a casing's head or side. */
const Piece = { board: 0, bracket: -1, head: 1, jamb: 2 } as const;

const geometry = (
  p: readonly number[],
  n: readonly number[],
  uv: readonly number[],
  index: number[],
): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  return g;
};

/**
 * Collects quads into a geometry. Each quad is given by its corners in order round it, their normals and uvs,
 * and is wound so that its front faces the way its first normal points.
 */
const quads = (): { add(c: readonly V3[], n: readonly V3[], uv: readonly V2[]): void; done(): BufferGeometry } => {
  const p: number[] = [];
  const n: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const zero: V3 = [0, 0, 0];
  return {
    add(corners, normals, uvs) {
      const a = corners[0] ?? zero;
      const b = corners[1] ?? a;
      const d = corners[3] ?? a;
      const m = normals[0] ?? zero;
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
      const f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const;
      const facing =
        (e[1] * f[2] - e[2] * f[1]) * m[0] + (e[2] * f[0] - e[0] * f[2]) * m[1] + (e[0] * f[1] - e[1] * f[0]) * m[2];
      const base = p.length / 3;
      corners.forEach((c, i) => {
        p.push(...c);
        n.push(...(normals[i] ?? m));
        uv.push(...(uvs[i] ?? [0, 0]));
      });
      index.push(...(facing < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map((k) => base + k));
    },
    done: () => geometry(p, n, uv, index),
  };
};

/**
 * A surface of revolution about y, as a turner makes a candlestick: the profile, from the bottom of the outside
 * up, revolved in `segments` steps (three's convention: x = r·sin φ, z = r·cos φ). The normal of a point is the
 * profile's tangent there turned outwards; a point repeated in the profile makes a crease. uv: φ / 2π and the
 * index of the point along the profile.
 */
const lathe = (profile: Profile, segments: number): BufferGeometry => {
  const p: number[] = [];
  const n: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const rows = profile.length;
  /** The neighbour of a point along the profile, or the point itself where there is none or it repeats. */
  const near = (other: V2 | undefined, point: V2): V2 =>
    other === undefined || (other[0] === point[0] && other[1] === point[1]) ? point : other;
  for (let i = 0; i <= segments; i++) {
    const phi = (2 * Math.PI * i) / segments;
    profile.forEach((point, j) => {
      const [r0, y0] = near(profile[j - 1], point);
      const [r1, y1] = near(profile[j + 1], point);
      const length = Math.hypot(r1 - r0, y1 - y0) || 1;
      const nr = (y1 - y0) / length;
      p.push(point[0] * Math.sin(phi), point[1], point[0] * Math.cos(phi));
      n.push(nr * Math.sin(phi), (r0 - r1) / length, nr * Math.cos(phi));
      uv.push(i / segments, j / (rows - 1));
      if (i < segments && j < rows - 1) {
        const a = i * rows + j;
        index.push(a, a + rows, a + 1, a + rows, a + rows + 1, a + 1);
      }
    });
  }
  return geometry(p, n, uv, index);
};

/** A box of unit size centred on the origin: four vertices a face, flat normals, uv across each face. */
const box = (): BufferGeometry => {
  const b = quads();
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [-0.5, 0.5]) {
      /** The point of this face at (i, j) across it: its axis fixed at `side`, the next two axes running. */
      const corner = (i: number, j: number, s = side): V3 => {
        const at = (k: number): number => (k === axis ? s : k === (axis + 1) % 3 ? i - 0.5 : j - 0.5);
        return [at(0), at(1), at(2)];
      };
      b.add(
        [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)],
        [corner(0.5, 0.5, side * 2)],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
    }
  }
  return b.done();
};

/** A unit square in the xy plane facing +z. */
const plane = (): BufferGeometry => {
  const b = quads();
  b.add(
    [
      [-0.5, -0.5, 0],
      [0.5, -0.5, 0],
      [0.5, 0.5, 0],
      [-0.5, 0.5, 0],
    ],
    [[0, 0, 1]],
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  );
  return b.done();
};

/**
 * A hardback in a box of unit size: x across its thickness, y up its height, z towards its spine. Two boards and
 * a spine rounded and backed, in one cover, and the block of leaves set in from the boards' edges by the squares:
 * the boards stand proud of the leaves at the head, the tail and the fore-edge (Roberts & Etherington,
 * Bookbinding and the Conservation of Books, 1982, "squares", "rounding and backing"). uv on the cover: from the
 * front board's fore-edge (0) round the spine (0.35…0.65) to the back board's (1), and up the height; on the
 * leaves: 2…3 across the thickness, and 1 at the head, 0 at the tail, 0.5 on the fore-edge.
 */
const book = (): BufferGeometry => {
  const board = 0.11;
  const square = 0.035;
  const round = 0.09;
  const b = quads();
  /** A point of the cover's outline seen from the head: where it is, its normal and its u. */
  type Edge = readonly [x: number, z: number, nx: number, nz: number, u: number];
  const outside: Edge[] = [[-0.5, -0.5, -1, 0, 0]];
  const inside: Edge[] = [[-0.5 + board, -0.5, 1, 0, 0]];
  for (let i = 0; i <= 8; i++) {
    const a = (Math.PI * i) / 8;
    const nx = -round * Math.cos(a);
    const nz = 0.5 * Math.sin(a);
    const u = 0.35 + (0.3 * i) / 8;
    outside.push([
      -0.5 * Math.cos(a),
      0.5 - round + round * Math.sin(a),
      nx / Math.hypot(nx, nz),
      nz / Math.hypot(nx, nz),
      u,
    ]);
    inside.push([-(0.5 - board) * Math.cos(a), 0.5 - round, 0, -1, u]);
  }
  outside.push([0.5, -0.5, 1, 0, 1]);
  inside.push([0.5 - board, -0.5, -1, 0, 1]);
  const edge = (list: readonly Edge[], i: number): Edge => list[i] ?? [0, 0, 0, 0, 0];
  const at = (list: readonly Edge[], i: number, y: number): V3 => [edge(list, i)[0], y, edge(list, i)[1]];
  const normalOf = (list: readonly Edge[], i: number): V3 => [edge(list, i)[2], 0, edge(list, i)[3]];
  const uOf = (i: number): number => edge(outside, i)[4];
  for (let i = 0; i + 1 < outside.length; i++) {
    b.add(
      [at(outside, i, -0.5), at(outside, i + 1, -0.5), at(outside, i + 1, 0.5), at(outside, i, 0.5)],
      [normalOf(outside, i), normalOf(outside, i + 1), normalOf(outside, i + 1), normalOf(outside, i)],
      [
        [uOf(i), 0],
        [uOf(i + 1), 0],
        [uOf(i + 1), 1],
        [uOf(i), 1],
      ],
    );
    for (const y of [-0.5, 0.5]) {
      b.add(
        [at(outside, i, y), at(outside, i + 1, y), at(inside, i + 1, y), at(inside, i, y)],
        [[0, y * 2, 0]],
        [
          [uOf(i), y + 0.5],
          [uOf(i + 1), y + 0.5],
          [uOf(i + 1), y + 0.5],
          [uOf(i), y + 0.5],
        ],
      );
    }
  }
  // The inside of each board, seen over the leaves, and its edge at the fore-edge.
  for (const [i, j] of [
    [0, 1],
    [10, 9],
  ] as const) {
    b.add(
      [at(inside, i, -0.5), at(inside, j, -0.5), at(inside, j, 0.5), at(inside, i, 0.5)],
      [normalOf(inside, i)],
      [
        [uOf(i), 0],
        [uOf(i), 0],
        [uOf(i), 1],
        [uOf(i), 1],
      ],
    );
    b.add(
      [at(outside, i, -0.5), at(inside, i, -0.5), at(inside, i, 0.5), at(outside, i, 0.5)],
      [[0, 0, -1]],
      [
        [uOf(i), 0],
        [uOf(i), 0],
        [uOf(i), 1],
        [uOf(i), 1],
      ],
    );
  }
  // The leaves: the head, the tail and the fore-edge.
  const x0 = -0.5 + board;
  const x1 = 0.5 - board;
  const y0 = -0.5 + square;
  const y1 = 0.5 - square;
  const z0 = -0.5 + square;
  const z1 = 0.5 - round;
  for (const y of [y0, y1]) {
    const v = y > 0 ? 1 : 0;
    b.add(
      [
        [x0, y, z0],
        [x1, y, z0],
        [x1, y, z1],
        [x0, y, z1],
      ],
      [[0, Math.sign(y), 0]],
      [
        [2, v],
        [3, v],
        [3, v],
        [2, v],
      ],
    );
  }
  b.add(
    [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y1, z0],
      [x0, y1, z0],
    ],
    [[0, 0, -1]],
    [
      [2, 0.5],
      [3, 0.5],
      [3, 0.5],
      [2, 0.5],
    ],
  );
  return b.done();
};

/**
 * The chamberstick, turned: [radius, height] in metres from the desk, at k = 1. The underside and the foot ring
 * on the desk; a dish that flares out to a rolled rim and falls back inside it; a fillet up into a stem with a
 * knop; the socket; and the bobeche, a flared lip at the top of the socket that catches the wax, falling inside
 * to the candle (SOCKET).
 */
const HOLDER: Profile = [
  [0, 0.004],
  [0.118, 0.004],
  [0.124, 0.0005],
  [0.13, 0],
  [0.136, 0.003],
  [0.14, 0.008],
  [0.143, 0.014],
  [0.1455, 0.019],
  [0.1455, 0.024],
  [0.143, 0.027],
  [0.139, 0.0275],
  [0.135, 0.025],
  [0.128, 0.019],
  [0.115, 0.012],
  [0.095, 0.009],
  [0.06, 0.008],
  [0.045, 0.009],
  [0.036, 0.012],
  [0.03, 0.017],
  [0.026, 0.024],
  [0.023, 0.032],
  [0.0225, 0.038],
  [0.025, 0.043],
  [0.029, 0.047],
  [0.031, 0.051],
  [0.029, 0.055],
  [0.025, 0.059],
  [0.0215, 0.063],
  [0.0215, 0.067],
  [0.024, 0.072],
  [0.028, 0.078],
  [0.032, 0.084],
  [0.035, 0.088],
  [0.042, 0.091],
  [0.05, 0.094],
  [0.056, 0.0965],
  [0.058, 0.099],
  [0.0565, 0.1012],
  [0.052, 0.1005],
  [0.044, 0.0975],
  [0.036, 0.0955],
  [0.032, SOCKET],
  [0.031, 0.07],
];

/** A circle of `radius` round [centre, 0], as a profile: a ball (centre 0, half the circle) or a ring. */
const circle = (centre: number, radius: number, steps: number, turn: number): Profile =>
  Array.from({ length: steps + 1 }, (_, i): V2 => {
    const a = (turn * Math.PI * i) / steps;
    return [centre + radius * Math.sin(a), -radius * Math.cos(a)];
  });

/** The rows of the wax's grid (WAX_VERTEX): the puddle, the side (denser) and the top. */
const WAX_ROWS: Profile = [
  -1,
  -0.6,
  -0.3,
  -0.1,
  ...Array.from({ length: 121 }, (_, i) => i / 120),
  1.02,
  1.05,
  1.09,
  1.15,
  1.25,
  1.4,
  1.6,
  1.8,
  1.995,
].map((s): V2 => [1, s]);

const linear = (target: Color, [r, g, b]: Rgb): Color => target.setRGB(r, g, b, SRGBColorSpace);

/** Draws from the seeded generator, threading its state (the core's PRNG is a pure transition). */
const stream = (seed: number): (() => number) => {
  let state: PrngState = seed;
  return () => {
    const [value, next] = mulberry32(state);
    state = next;
    return value;
  };
};

const thickness = (book: ShelfBook): number => (book.form === 'lab' ? 0.028 : 0.04) + 0.006 * book.size;

/** Instances of one shape: their matrices, their tints (aTint) and how many are placed. */
interface Batch {
  readonly mesh: InstancedMesh;
  readonly tints: InstancedBufferAttribute;
  count: number;
}

/**
 * Creates the scene on `canvas`, or returns null when no WebGL 2 context can be had. `onLost` is called if
 * the browser takes the context away; the room must then be disposed.
 */
export const createReadingRoom = (canvas: HTMLCanvasElement, onLost: () => void): ReadingRoom | null => {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: 'low-power',
    });
  } catch {
    return null;
  }
  renderer.autoClear = false;
  renderer.outputColorSpace = SRGBColorSpace;
  const lost = (event: Event): void => {
    event.preventDefault();
    onLost();
  };
  canvas.addEventListener('webglcontextlost', lost);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.5, 30);
  camera.position.copy(CAMERA);
  const tanHalf = Math.tan((FOV * Math.PI) / 360);

  // One object per uniform, shared by every material that declares it: an update reaches all of them.
  const shared = {
    uCandlePos: { value: new Vector3() },
    uCandleColor: { value: new Color() },
    uCandle: { value: 1 },
    uWindowPos: { value: new Vector3() },
    uWindowColor: { value: new Color() },
    uWindow: { value: 1 },
    uAmbient: { value: 0.5 },
    uBrightness: { value: 1 },
    uSheet: { value: new Vector4(0, 0, 1, 0) },
    uSheetTop: { value: -1e6 },
    uViewport: { value: new Vector2(1, 1) },
    uWall: { value: new Color() },
    uWood: { value: new Color() },
  } satisfies Record<string, IUniform>;
  const own = {
    uGlass: { value: new Color() },
    uSize: { value: new Vector2(1, 1) },
    uScale: { value: 1 },
    uRain: { value: 0 },
    uRainfall: { value: 1 },
    uNight: { value: 0 },
    uGilt: { value: new Color() },
    uPages: { value: new Color() },
    uWax: { value: new Color() },
    uWaxShape: { value: new Vector3(CANDLE_RADIUS, CANDLE_HEIGHT, 0) },
    uBrass: { value: new Color() },
    uWick: { value: new Color() },
    uEmber: { value: new Color() },
    uFlameBase: { value: new Color() },
    uSway: { value: 0 },
    uTime: { value: 0 },
    uLive: { value: 1 },
    uPixel: { value: 1 },
    uBlob: { value: [new Vector4(), new Vector4()] },
    uBlobShape: { value: [new Vector3(), new Vector3()] },
    uShelfA: { value: new Vector3(0, 0, 9) },
    uShelfB: { value: new Vector3(0, 0, 9) },
    uWipe: { value: new DataTexture(new Uint8Array(WIPE * WIPE), WIPE, WIPE, RedFormat) },
  } satisfies Record<string, IUniform>;
  const wiped = own.uWipe.value;
  wiped.magFilter = LinearFilter;
  wiped.minFilter = LinearFilter;
  wiped.needsUpdate = true;
  const mask = wiped.image.data as Uint8Array;
  let fogging = false;

  const lit = (fragmentShader: string, uniforms: Record<string, IUniform>, vertexShader = VERTEX): ShaderMaterial =>
    new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...uniforms } });
  const glowing = (
    fragmentShader: string,
    uniforms: Record<string, IUniform>,
    vertexShader = BILLBOARD_VERTEX,
  ): ShaderMaterial =>
    new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uCandleColor: shared.uCandleColor,
        uCandle: shared.uCandle,
        uBrightness: shared.uBrightness,
        ...uniforms,
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });

  const materials = {
    desk: lit(DESK, { uBlob: own.uBlob, uBlobShape: own.uBlobShape }),
    wall: lit(WALL, { uShelfA: own.uShelfA, uShelfB: own.uShelfB }),
    window: lit(WINDOW, {
      uGlass: own.uGlass,
      uSize: own.uSize,
      uScale: own.uScale,
      uRain: own.uRain,
      uRainfall: own.uRainfall,
      uNight: own.uNight,
      uWipe: own.uWipe,
    }),
    wood: lit(WOOD, {}),
    books: lit(BOOKS, { uGilt: own.uGilt, uPages: own.uPages }),
    brass: lit(OBJECT, { uTint: own.uBrass, uEmber: own.uEmber, uMatter: { value: new Vector3(1, 0.32, 0) } }),
    wick: lit(OBJECT, { uTint: own.uWick, uEmber: own.uEmber, uMatter: { value: new Vector3(0, 0.9, 1) } }),
    wax: lit(WAX, { uTint: own.uWax, uWaxShape: own.uWaxShape }, WAX_VERTEX),
    flame: glowing(FLAME, {
      uFlameBase: own.uFlameBase,
      uEmber: own.uEmber,
      uSway: own.uSway,
      uTime: own.uTime,
      uLive: own.uLive,
    }),
    halo: glowing(HALO, {}),
    motes: glowing(MOTE, { uTime: own.uTime, uPixel: own.uPixel }, MOTE_VERTEX),
  } satisfies Record<string, Material>;
  // The halo is light, not an object: the desk must not cut it where the quad dips below the surface.
  materials.halo.depthTest = false;

  const shapes = {
    plane: plane(),
    box: box(),
    book: book(),
    holder: lathe(HOLDER, 40),
    ring: lathe(circle(0.028, 0.006, 12, 2), 20),
    wax: lathe(WAX_ROWS, 128),
    wick: lathe(
      [
        [1, 0],
        [1, 0.8],
        [0.6, 1],
        [0, 1],
      ],
      8,
    ),
    ball: lathe(circle(0, 1, 10, 1), 18),
    rod: lathe(
      [
        [1, 0],
        [1, 1],
      ],
      10,
    ),
    dust: new BufferGeometry(),
  };
  // The wick is bent: its top curls over to the side, into the hot outer flame, as a braided wick does.
  {
    const p = shapes.wick.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 3 * p.getY(i) ** 2);
  }
  {
    const next = stream(SEED + 1);
    const positions = new Float32Array(MOTES * 3);
    const seeds = new Float32Array(MOTES);
    for (let i = 0; i < MOTES; i++) {
      positions[i * 3] = (next() - 0.5) * 1.1;
      positions[i * 3 + 1] = next() * 1.3;
      positions[i * 3 + 2] = (next() - 0.5) * 0.9;
      seeds[i] = next();
    }
    shapes.dust.setAttribute('position', new BufferAttribute(positions, 3));
    shapes.dust.setAttribute('aSeed', new BufferAttribute(seeds, 1));
  }

  const batch = (shape: BufferGeometry, material: ShaderMaterial, max: number): Batch => {
    const tints = new InstancedBufferAttribute(new Float32Array(max * 4), 4);
    shape.setAttribute('aTint', tints);
    const mesh = new InstancedMesh(shape, material, max);
    mesh.frustumCulled = false;
    return { mesh, tints, count: 0 };
  };
  const books = batch(shapes.book, materials.books, MAX_BOOKS);
  const boards = batch(shapes.box, materials.wood, MAX_BOARDS);

  const desk = new Mesh(shapes.plane, materials.desk);
  desk.rotation.x = -Math.PI / 2;
  desk.scale.set(24, 9, 1);
  desk.position.set(0, 0, WALL_Z + 4.5);
  const wall = new Mesh(shapes.plane, materials.wall);
  wall.scale.set(24, 8, 1);
  wall.position.set(0, 4, WALL_Z);
  const glass = new Mesh(shapes.plane, materials.window);
  const holder = new Mesh(shapes.holder, materials.brass);
  // The ring handle stands on the rim, to the right and back, its plane through the candle's axis.
  const handle = new Mesh(shapes.ring, materials.brass);
  handle.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(0.39, 0, 0.92));
  const wax = new Mesh(shapes.wax, materials.wax);
  const wick = new Mesh(shapes.wick, materials.wick);
  const flame = new Mesh(shapes.plane, materials.flame);
  const halo = new Mesh(shapes.plane, materials.halo);
  const motes = new Points(shapes.dust, materials.motes);
  motes.frustumCulled = false;
  // The simplex of the stratum in brass, as a model of balls and rods: one ball a vertex, one rod an edge.
  const balls = Array.from({ length: 4 }, () => new Mesh(shapes.ball, materials.brass));
  const rods = Array.from({ length: 6 }, () => new Mesh(shapes.rod, materials.brass));
  halo.renderOrder = 1;
  motes.renderOrder = 2;
  flame.renderOrder = 3;
  scene.add(
    desk,
    wall,
    glass,
    books.mesh,
    boards.mesh,
    holder,
    handle,
    wax,
    wick,
    halo,
    motes,
    flame,
    ...balls,
    ...rods,
  );

  let layout: RoomLayout = {
    width: 1,
    height: 1,
    pixelRatio: 1,
    sheetLeft: 0,
    sheetRight: 1,
    stage: 'gutters',
    bandTop: 0,
    bandBottom: 0,
  };
  let contents: RoomContents = { books: [], simplex: 0 };
  let covers: readonly Color[] = [new Color()];
  /** The candle's share of the light, before the flicker (set by recolor). */
  let strength = 1;
  /** Where the candle stands (the foot of its chamberstick) and its scale: on the desk, or smaller on the sill. */
  let candleX = 0;
  let candleY = 0;
  let candleZ = CANDLE_Z;
  let candleK = 1;
  const woodTint = new Color();
  const notebook = new Color();

  /** World x of the point that projects to `ndc` at depth z (the camera looks straight down −z). */
  const xAt = (ndc: number, z: number): number => ndc * (CAMERA.z - z) * tanHalf * camera.aspect;
  /** World width of `px` CSS pixels at depth z. */
  const spanAt = (px: number, z: number): number => (xAt(1, z) * 2 * px) / Math.max(1, layout.width);
  /** World y of the point `py` CSS px below the top of the viewport at depth z, the eye at rest (shift lens). */
  const yAt = (py: number, z: number): number =>
    CAMERA.y + ((2 - (2 * py) / Math.max(1, layout.height)) / FRAME - 1) * (CAMERA.z - z) * tanHalf;

  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const euler = new Euler();
  const position = new Vector3();
  const scale = new Vector3();
  const up = new Vector3(0, 1, 0);
  /** Places one instance of `into`, turned about y and then leaning about z; returns its index, or −1 if full. */
  const put = (
    into: Batch,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    tint: Color,
    a: number,
    turnY = 0,
    leanZ = 0,
  ): number => {
    if (into.count >= into.mesh.instanceMatrix.count) return -1;
    quaternion.setFromEuler(euler.set(0, turnY, leanZ));
    matrix.compose(position.set(x, y, z), quaternion, scale.set(sx, sy, sz));
    into.mesh.setMatrixAt(into.count, matrix);
    into.tints.setXYZW(into.count, tint.r, tint.g, tint.b, a);
    into.count += 1;
    return into.count - 1;
  };

  /**
   * A standing book: which work it is, its instance, its box (centre, size, lean) for picking and pulling,
   * and how far it comes out when pulled (PULL_OUT at the shelf's scale).
   */
  interface Spine {
    readonly book: number;
    readonly instance: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly sx: number;
    readonly sy: number;
    readonly sz: number;
    readonly lean: number;
    readonly reach: number;
  }
  const spines = new Map<number, Spine>();
  /** The book pointed at, and how far out it is: one instance's matrix is recomposed when either changes. */
  let pulledNow = -1;
  let pullNow = 0;

  const coverOf = (book: ShelfBook): Color => {
    const cloth = covers[STRATA.indexOf(book.stratum)] ?? woodTint;
    return book.form === 'lab' ? notebook.copy(cloth).lerp(own.uPages.value, 0.15) : cloth;
  };

  /**
   * One shelf: a board as long as its books need (so the shelf fills as the corpus grows), rounded at its front
   * edge and carried on two brackets; the books in the order given, their spines a little back from the edge and
   * not quite in line. The work being read is missing and its neighbour leans into the gap, as the last book of
   * the row leans on the one before: each rests on its lower corner with its top against its neighbour. Oldest
   * works are left out if the room cannot hold them all. `place` puts the board's centre for its width; `k`
   * scales the whole shelf (1 in the gutters). Returns the board for the wall's shadow.
   */
  const shelve = (
    row: readonly (readonly [book: ShelfBook, index: number])[],
    place: (width: number) => number,
    y: number,
    room: number,
    k: number,
    next: () => number,
  ): Vector3 => {
    let from = 0;
    const gap = 0.003 * k;
    const need = (): number => row.slice(from).reduce((sum, [b]) => sum + thickness(b) * k + gap, 0.1 * k);
    while (from < row.length - 1 && need() > room - 0.1 * k) from += 1;
    const width = Math.min(room, Math.max(0.3 * k, need() + 0.12 * k));
    const x0 = place(width);
    const deep = 0.26 * k;
    const top = y + 0.0225 * k;
    put(boards, x0, y, WALL_Z + deep / 2, width, 0.045 * k, deep, woodTint, Piece.board);
    for (const side of [-1, 1]) {
      const bx = x0 + side * (width / 2 - 0.1 * k);
      put(boards, bx, y - 0.0925 * k, WALL_Z + 0.1 * k, 0.03 * k, 0.14 * k, 0.2 * k, woodTint, Piece.bracket);
    }
    let x = x0 - width / 2 + 0.03 * k;
    let lean = false;
    const shown = row.slice(from);
    shown.forEach(([book, index], i) => {
      if (book.current) {
        lean = true;
        return;
      }
      const thick = thickness(book) * k;
      const tall = ((book.form === 'lab' ? 0.24 : 0.32) + (book.form === 'lab' ? 0.08 : 0.16) * next()) * k;
      const depth = (0.17 + 0.04 * next()) * k;
      const tilt = lean || i === shown.length - 1 ? 0.17 : (next() - 0.5) * 0.02;
      const cos = Math.cos(tilt);
      const sin = Math.abs(Math.sin(tilt));
      const spine: Spine = {
        book: index,
        instance: books.count,
        x: x + (thick / 2) * cos + (tall / 2) * sin,
        y: top + (thick / 2) * sin + (tall / 2) * cos,
        z: WALL_Z + deep - depth / 2 - 0.015 * k + (next() - 0.5) * 0.012 * k,
        sx: thick,
        sy: tall,
        sz: depth,
        lean: tilt,
        reach: PULL_OUT * k,
      };
      const instance = put(
        books,
        spine.x,
        spine.y,
        spine.z,
        thick,
        tall,
        depth,
        coverOf(book),
        (book.form === 'lab' ? 1 : 0) + 0.99 * next(),
        0,
        tilt,
      );
      if (index >= 0 && instance >= 0) spines.set(index, spine);
      lean = false;
      x += thick * cos + tall * sin + gap;
    });
    return new Vector3(x0, width / 2, y);
  };

  /**
   * The window in the wall: the opening, the casing round it on the face of the wall (a head over two jambs),
   * and under it a sill `deep` metres deep that runs `ledge` metres further left (in the band, deep and long
   * enough to hold the candle beside the window and the simplex before it).
   */
  const placeWindow = (x: number, y: number, w: number, h: number, deep: number, ledge: number, k: number): void => {
    glass.position.set(x, y, WALL_Z + 0.002);
    glass.scale.set(w, h, 1);
    own.uSize.value.set(w, h);
    own.uScale.value = k;
    shared.uWindowPos.value.set(x, y, WALL_Z + 0.4);
    const casing = 0.065 * k;
    const proud = 0.022 * k;
    put(
      boards,
      x - ledge / 2,
      y - h / 2 - 0.02 * k,
      WALL_Z + deep / 2,
      w + 2 * casing + 0.06 * k + ledge,
      0.04 * k,
      deep,
      woodTint,
      Piece.board,
    );
    put(
      boards,
      x,
      y + h / 2 + casing / 2,
      WALL_Z + proud / 2,
      w + 2 * casing + 0.03 * k,
      casing,
      proud,
      woodTint,
      Piece.head,
    );
    for (const side of [-1, 1]) {
      put(boards, x + side * (w / 2 + casing / 2), y, WALL_Z + proud / 2, casing, h, proud, woodTint, Piece.jamb);
    }
  };

  /** The chamberstick at (x, y, z), at scale k; the wax, the wick and the flame follow the reading (burnTo). */
  const placeCandle = (x: number, y: number, z: number, k: number): void => {
    candleX = x;
    candleY = y;
    candleZ = z;
    candleK = k;
    holder.position.set(x, y, z);
    holder.scale.setScalar(k);
    handle.position.set(x + 0.153 * k, y + 0.03 * k, z - 0.065 * k);
    handle.scale.setScalar(k);
    wax.position.set(x, y + SOCKET * k, z);
    wax.scale.setScalar(k);
    wick.scale.set(0.0022 * k, 0.03 * k, 0.0022 * k);
    flame.scale.set(0.05 * k, 0.12 * k, 1);
    halo.scale.set(1.1 * k, 1.1 * k, 1);
    motes.position.set(x, y, z);
    motes.scale.setScalar(k);
  };

  /**
   * The simplex of the stratum in brass, standing on (x, y, z) at scale k; only the essay's own is shown: a ball,
   * two balls on a rod, a triangle standing on an edge (△, the glyph, facing the eye), or a tetrahedron on a face.
   */
  const placeSimplex = (x: number, y: number, z: number, k: number): void => {
    const edge = 0.1 * k;
    const r = 0.012 * k;
    const n = contents.simplex + 1;
    const vs: Vector3[] = [];
    if (n === 2 || n === 3) vs.push(new Vector3(-edge / 2, 0, 0), new Vector3(edge / 2, 0, 0));
    if (n === 3) vs.push(new Vector3(0, (edge * Math.sqrt(3)) / 2, 0));
    if (n === 4) {
      for (let i = 0; i < 3; i++) {
        const a = (2 * Math.PI * i) / 3;
        vs.push(new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(edge / Math.sqrt(3)));
      }
      vs.push(new Vector3(0, edge * Math.sqrt(2 / 3), 0));
    }
    if (n === 1) vs.push(new Vector3());
    for (const v of vs) v.applyAxisAngle(up, 0.35).add(position.set(x, y + r, z));
    balls.forEach((ball, i) => {
      const v = vs[i];
      ball.visible = v !== undefined;
      if (v !== undefined) ball.position.copy(v);
      ball.scale.setScalar(r);
    });
    let edges = 0;
    vs.forEach((a, i) => {
      for (const b of vs.slice(i + 1)) {
        const rod = rods[edges];
        edges += 1;
        if (rod === undefined) continue;
        const d = scale.subVectors(b, a);
        rod.position.copy(a);
        rod.scale.set(0.0035 * k, d.length(), 0.0035 * k);
        rod.quaternion.setFromUnitVectors(up, d.normalize());
      }
    });
    rods.forEach((rod, i) => {
      rod.visible = i < edges;
    });
  };

  type Row = readonly (readonly [book: ShelfBook, index: number])[];

  /**
   * The gutters stage: the room in its own proportions, cut by the sheet. The window and the candle on the
   * right, on the wall and on the desk; the corpus on two shelves on the left (essays above, labs below), and
   * on the desk the work being read on top of the works published before and after it, with the simplex on it.
   */
  const furnishGutters = (next: () => number, essays: Row, labs: Row, anonymous: (n: number) => Row): void => {
    const { width, sheetLeft, sheetRight } = layout;
    const leftNdc = sheetLeft / width - 1;
    const rightNdc = sheetRight / width;

    const w = Math.min(1, Math.max(0.3, spanAt(width - sheetRight, WALL_Z) * 0.7));
    placeWindow(xAt(rightNdc, WALL_Z), 1.5, w, Math.min(1.3, w * 1.4), 0.14, 0, 1);
    placeCandle(xAt(rightNdc, CANDLE_Z), 0, CANDLE_Z, 1);

    const room = Math.min(1.6, Math.max(0.3, spanAt(sheetLeft, WALL_Z) * 0.82));
    const shelfX = xAt(leftNdc, WALL_Z);
    own.uShelfA.value.copy(shelve(essays.length > 0 ? essays : anonymous(9), () => shelfX, 1.52, room, 1, next));
    own.uShelfB.value.copy(shelve(labs.length > 0 ? labs : anonymous(7), () => shelfX, 0.92, room, 1, next));

    const row = (contents.books.some((b) => b.current && b.form === 'lab') ? labs : essays).map(([b]) => b);
    const at = row.findIndex((b) => b.current);
    const below = [row[at + 1], row[at - 1]].flatMap((b) => (b === undefined ? [] : [b]));
    const reading = row[at];
    const pile = reading === undefined ? anonymous(3).map(([b]) => b) : [...below, reading];
    const stackX = xAt(leftNdc, STACK_Z);
    const stackWidth = Math.min(0.46, Math.max(0.2, spanAt(sheetLeft, STACK_Z) * 0.6));
    let top = 0;
    // Lying on their backs, spines to the room: the book's thickness is the pile's height, its height across.
    pile.forEach((book, i) => {
      const thick = thickness(book) * 0.9 + 0.02;
      const shrink =
        1 - 0.06 * (pile.length - 1 - i) * (i === pile.length - 1 ? 0 : 1) - (i === pile.length - 1 ? 0.1 : 0);
      const turn = (next() - 0.5) * 0.5;
      put(
        books,
        stackX,
        top + thick / 2,
        STACK_Z,
        thick,
        stackWidth * shrink,
        stackWidth * 0.72 * shrink,
        coverOf(book),
        (book.form === 'lab' ? 1 : 0) + 0.99 * next(),
        turn,
        Math.PI / 2,
      );
      // The shadow is that of the book at the bottom of the pile, the one on the desk.
      if (i === 0) {
        own.uBlob.value[0]?.set(stackX, STACK_Z, (stackWidth * shrink) / 2, (stackWidth * 0.72 * shrink) / 2);
        own.uBlobShape.value[0]?.set(turn, 0.01, 0.55);
      }
      top += thick;
    });
    placeSimplex(stackX + stackWidth * 0.08, top, STACK_Z, 1);
    // The chamberstick stands on the ring of its foot.
    own.uBlob.value[1]?.set(candleX, CANDLE_Z, 0.13, 0.13);
    own.uBlobShape.value[1]?.set(0, 0.13, 0.5);
  };

  /**
   * The band stage: the strip of wall above the sheet, composed as one picture at the band's scale. One
   * shelf of the whole corpus on the left (essays, then labs); on the right the window, and on its sill the
   * candle beside the glass (never in front of it) and the simplex at the sill's front edge, where an eye
   * below the sill still sees it, before the lower panes. The middle, over
   * the title, is bare plaster in the candle's light.
   */
  const furnishBand = (next: () => number, essays: Row, labs: Row, anonymous: (n: number) => Row): void => {
    const top = yAt(layout.bandTop, WALL_Z);
    const bottom = yAt(layout.bandBottom, WALL_Z);
    const tall = Math.max(0.1, top - bottom);
    const k = Math.min(1, Math.max(0.3, tall / 0.8));
    const left = xAt(-1, WALL_Z);
    const right = xAt(1, WALL_Z);
    const pad = Math.max(0.1 * k, (right - left) * 0.04);

    const h = tall * 0.66;
    const w = Math.min(h, (right - left) * 0.2);
    const sill = bottom + tall * 0.16;
    const ledge = 0.38 * k;
    const wx = right - pad - w / 2 - 0.1 * k;
    placeWindow(wx, sill + 0.02 * k + h / 2, w, h, 0.32 * k, ledge, k);
    placeCandle(wx - w / 2 - 0.065 * k - 0.17 * k, sill + 0.02 * k, WALL_Z + 0.16 * k, k);
    placeSimplex(wx + w * 0.12, sill + 0.02 * k, WALL_Z + 0.25 * k, k);

    const room = Math.max(0.3 * k, Math.min(0.62 * (right - left), wx - w / 2 - ledge - 0.3 * k - (left + pad)));
    const row = [...essays, ...labs];
    own.uShelfA.value.copy(
      shelve(
        row.length > 0 ? row : anonymous(12),
        (width) => left + pad + width / 2,
        bottom + tall * 0.1,
        room,
        k,
        next,
      ),
    );
    own.uShelfB.value.set(0, 0, 99);

    // Nothing stands on the desk: no contact shadows on it.
    for (const shape of own.uBlobShape.value) shape.set(0, 0, 0);
  };

  /** Places everything for the current stage, sheet and contents. Deterministic: same input, same room. */
  const arrange = (): void => {
    const next = stream(SEED);
    books.count = 0;
    boards.count = 0;
    spines.clear();
    pulledNow = -1;
    const anonymous = (n: number): Row =>
      Array.from({ length: n }, () => [
        {
          stratum: STRATA[Math.floor(next() * STRATA.length)] ?? 'value',
          form: 'essay' as const,
          size: Math.floor(next() * 8),
          current: false,
        },
        -1,
      ]);
    const indexed = contents.books.map((b, i) => [b, i] as const);
    const essays = indexed.filter(([b]) => b.form === 'essay');
    const labs = indexed.filter(([b]) => b.form === 'lab');
    if (layout.stage === 'band') furnishBand(next, essays, labs, anonymous);
    else furnishGutters(next, essays, labs, anonymous);
    for (const b of [books, boards]) {
      b.mesh.count = b.count;
      b.mesh.instanceMatrix.needsUpdate = true;
      b.tints.needsUpdate = true;
    }
  };

  /**
   * The candle at what is left of it: the shape of the wax (WAX_VERTEX), the wick standing in the pool, the
   * flame round it and the light, at the luminous zone's centre.
   */
  const burnTo = (left: number): void => {
    const k = candleK;
    const height = CANDLE_HEIGHT * left;
    own.uWaxShape.value.set(CANDLE_RADIUS, height, (1 - left) / (1 - CANDLE_STUB));
    const pool = candleY + (SOCKET + height - CUP) * k;
    wick.position.set(candleX, pool, candleZ);
    flame.position.set(candleX + 0.003 * k, pool + 0.058 * k, candleZ + 0.002);
    halo.position.set(candleX, pool + 0.05 * k, candleZ + 0.01);
    shared.uCandlePos.value.set(candleX, pool + 0.05 * k, candleZ);
  };

  /** Recomposes one standing book's matrix, `out` of the way off the shelf (0 in place, 1 pulled). */
  const pose = (spine: Spine | undefined, out: number): void => {
    if (spine === undefined) return;
    quaternion.setFromEuler(euler.set(0, 0, spine.lean * (1 - out)));
    matrix.compose(
      position.set(spine.x, spine.y + 0.14 * spine.reach * out, spine.z + spine.reach * out),
      quaternion,
      scale.set(spine.sx, spine.sy, spine.sz),
    );
    books.mesh.setMatrixAt(spine.instance, matrix);
    books.mesh.instanceMatrix.needsUpdate = true;
  };

  /** The glass fogs over again: every texel of the wipe mask decays (refog) by the time since the last frame. */
  let lastTime = Number.NaN;
  const breathe = (time: number): void => {
    const dt = Number.isFinite(lastTime) ? Math.max(0, Math.min(0.1, time - lastTime)) : 0;
    lastTime = time;
    if (!fogging || dt === 0) return;
    const k = refog(1, dt);
    let any = false;
    for (let i = 0; i < mask.length; i++) {
      const v = Math.floor((mask[i] ?? 0) * k);
      mask[i] = v;
      any ||= v > 0;
    }
    fogging = any;
    wiped.needsUpdate = true;
  };

  /** A fingertip on the glass at (u, v): a soft disc of clear glass, round on the pane whatever its proportions. */
  const wipeAt = (u: number, v: number): void => {
    const aspect = own.uSize.value.x / Math.max(1e-6, own.uSize.value.y);
    const ru = WIPE_REACH;
    const rv = WIPE_REACH * aspect;
    for (let j = Math.max(0, Math.floor((v - rv) * WIPE)); j <= Math.min(WIPE - 1, Math.ceil((v + rv) * WIPE)); j++) {
      for (let i = Math.max(0, Math.floor((u - ru) * WIPE)); i <= Math.min(WIPE - 1, Math.ceil((u + ru) * WIPE)); i++) {
        const du = ((i + 0.5) / WIPE - u) / ru;
        const dv = ((j + 0.5) / WIPE - v) / rv;
        const d = du * du + dv * dv;
        if (d >= 1) continue;
        const k = j * WIPE + i;
        mask[k] = Math.max(mask[k] ?? 0, Math.round(255 * (1 - d) * (1 - d)));
      }
    }
    fogging = true;
    wiped.needsUpdate = true;
  };

  const origin = new Vector3();
  const direction = new Vector3();
  /** The ray from the eye through the viewport point (x, y), CSS px, in world space. */
  const rayAt = (x: number, y: number): void => {
    origin.copy(camera.position);
    direction
      .set((x / Math.max(1, layout.width)) * 2 - 1, 1 - (y / Math.max(1, layout.height)) * 2, 0.5)
      .unproject(camera)
      .sub(origin)
      .normalize();
  };
  /** Distance along the ray to an axis-aligned box (centre, half sizes), or Infinity (the slab method). */
  const hitBox = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number): number => {
    let near = 0;
    let far = Number.POSITIVE_INFINITY;
    for (const [o, d, c, h] of [
      [origin.x, direction.x, cx, hx],
      [origin.y, direction.y, cy, hy],
      [origin.z, direction.z, cz, hz],
    ] as const) {
      if (Math.abs(d) < 1e-9) {
        if (Math.abs(o - c) > h) return Number.POSITIVE_INFINITY;
        continue;
      }
      const a = (c - h - o) / d;
      const b = (c + h - o) / d;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
      if (near > far) return Number.POSITIVE_INFINITY;
    }
    return near;
  };

  let disposed = false;
  return {
    resize(next) {
      layout = next;
      renderer.setPixelRatio(next.pixelRatio);
      renderer.setSize(next.width, next.height, false);
      // The camera's own aspect is that of the taller frame; the view is its lower part.
      const frameHeight = next.height * FRAME;
      camera.aspect = next.width / Math.max(1, frameHeight);
      camera.setViewOffset(next.width, frameHeight, 0, frameHeight - next.height, next.width, next.height);
      shared.uSheet.value.set(
        next.sheetLeft * next.pixelRatio,
        next.sheetRight * next.pixelRatio,
        SHADE_REACH * next.pixelRatio,
        SHADE_DEPTH,
      );
      shared.uViewport.value.set(next.width * next.pixelRatio, next.height * next.pixelRatio);
      own.uPixel.value = next.pixelRatio;
      arrange();
    },
    recolor(colors, light) {
      linear(shared.uWall.value, colors.wall);
      linear(shared.uWood.value, colors.wood);
      linear(own.uGlass.value, colors.glass);
      linear(shared.uCandleColor.value, colors.flame);
      linear(shared.uWindowColor.value, colors.glass);
      linear(own.uFlameBase.value, colors.flameBase);
      linear(own.uEmber.value, colors.ember);
      linear(own.uWax.value, colors.wax);
      // The leaves are cream like the wax, but they have no flame of their own: at night they fall with the room.
      linear(own.uPages.value, colors.wax).multiplyScalar(light.night ? 0.22 : 0.9);
      // Brass and gilt reflect at the flame's hue (their F0); the charred wick is the wood's, all but black.
      linear(own.uBrass.value, colors.flame).multiplyScalar(0.8);
      linear(own.uGilt.value, colors.flame).multiplyScalar(0.7);
      linear(own.uWick.value, colors.wood).multiplyScalar(0.12);
      woodTint.copy(shared.uWood.value).multiplyScalar(1.15);
      covers = colors.covers.map((c) => linear(new Color(), c));
      own.uNight.value = light.night ? 1 : 0;
      // By day the window carries the room; at night the candle does and the rest falls into shadow.
      shared.uWindow.value = light.night ? 0.75 : 1.7;
      shared.uAmbient.value = light.night ? 0.5 : 0.42;
      renderer.setClearColor(shared.uWall.value, 1);
      strength = light.candle;
      arrange();
    },
    furnish(next) {
      contents = next;
      arrange();
    },
    render(frame) {
      if (disposed) return;
      // The drift is given in CSS px at the wall; the eye moves down by that much there, so the room rises.
      const perPx = (2 * (CAMERA.z - WALL_Z) * tanHalf) / (Math.max(1, layout.height) * FRAME);
      camera.position.set(CAMERA.x + frame.eye[0], CAMERA.y + frame.eye[1] - frame.drift * perPx, CAMERA.z);
      if (frame.pulled !== pulledNow || frame.pull !== pullNow) {
        if (frame.pulled !== pulledNow) pose(spines.get(pulledNow), 0);
        pulledNow = frame.pulled;
        pullNow = frame.pull;
        pose(spines.get(pulledNow), pullNow);
      }
      breathe(frame.time);
      burnTo(frame.burn);
      shared.uCandle.value = strength * frame.flicker;
      shared.uBrightness.value = 0.82 + 0.18 * frame.liveliness;
      own.uRain.value = frame.rainTime;
      own.uRainfall.value = frame.rainfall;
      own.uTime.value = frame.time;
      own.uLive.value = frame.liveliness;
      own.uSway.value =
        frame.liveliness * (0.06 * Math.sin(frame.time * 2.1) + 0.03 * Math.sin(frame.time * 5.3 + 1)) +
        0.32 * frame.gust;
      shared.uSheetTop.value = (layout.height - frame.paperTop) * layout.pixelRatio;
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);
      // Only what the page leaves uncovered is drawn: a scissor per region (WebGL's origin is bottom-left).
      for (const r of frame.regions) {
        renderer.setScissor(r.x, layout.height - r.y - r.height, r.width, r.height);
        renderer.render(scene, camera);
      }
    },
    pointAt(x, y, wipe) {
      if (disposed) return -1;
      rayAt(x, y);
      let best = -1;
      let nearest = Number.POSITIVE_INFINITY;
      for (const spine of spines.values()) {
        const t = hitBox(spine.x, spine.y, spine.z, spine.sx / 2 + 0.004, spine.sy / 2, spine.sz / 2);
        if (t < nearest) {
          nearest = t;
          best = spine.book;
        }
      }
      // The glass is the sash's, a reveal's depth behind the face of the wall.
      if (wipe && best < 0 && Math.abs(direction.z) > 1e-9) {
        const t = (glass.position.z - REVEAL * own.uScale.value - origin.z) / direction.z;
        const u = (origin.x + t * direction.x - glass.position.x) / glass.scale.x + 0.5;
        const v = (origin.y + t * direction.y - glass.position.y) / glass.scale.y + 0.5;
        if (t > 0 && u >= 0 && u <= 1 && v >= 0 && v <= 1) wipeAt(u, v);
      }
      return best;
    },
    flameAt() {
      origin.copy(flame.position).project(camera);
      return [((origin.x + 1) / 2) * layout.width, ((1 - origin.y) / 2) * layout.height];
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      wiped.dispose();
      canvas.removeEventListener('webglcontextlost', lost);
      for (const material of Object.values(materials)) material.dispose();
      for (const shape of Object.values(shapes)) shape.dispose();
      books.mesh.dispose();
      boards.mesh.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};
