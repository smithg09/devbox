import { useEffect, useRef, useState } from "react";
import classes from "./Light.module.css";

// Slow light behind ribbed glass: the same one as the DevBox website (devbox-web/src/lib/Light.svelte).
// Plain WebGL, one triangle. A CSS version sits underneath and is all you see without WebGL.

const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }";
const FRAG = `precision highp float;
  uniform vec2 res; uniform float t, ribs, seed; uniform vec2 m;
  float blob(vec2 p, vec2 c, vec2 s){ p = (p - c) / s; return exp(-dot(p, p)); }
  vec3 field(vec2 p, float w){
    float q = t * .11 + seed;
    p.y += .09 * sin(p.x * 3.1 + q * 2.2);
    vec3 c = vec3(.061);
    c += vec3(.06, .085, .3) * blob(p, vec2(w * (.72 + .1 * sin(q)) + m.x * .12, .62 + .1 * cos(q * 1.3) + m.y * .1), vec2(.62, .46));
    c += vec3(.14, .2, .6) * blob(p, vec2(w * (.9 + .07 * cos(q * .9)) + m.x * .2, .95 + .08 * sin(q * 1.1)), vec2(.3, .34));
    c += vec3(.42, .48, .78) * .5 * blob(p, vec2(w * (.62 + .13 * sin(q * .7 + 1.)) + m.x * .26, 1.06), vec2(.34, .15));
    c += vec3(.06, .08, .24) * .7 * blob(p, vec2(w * (.06 + .06 * cos(q)), .1), vec2(.5, .36));
    return c;
  }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main(){
    vec2 uv = gl_FragCoord.xy / res.y;
    float w = res.x / res.y;
    float n = floor(ribs * clamp(w / 1.6, .42, 2.));
    float x = gl_FragCoord.x / res.x * n;
    float f = fract(x) - .5;
    vec2 p = uv;
    p.x = (floor(x) + .5 + f * 2.9 + f * f * f * 5.) / n * w;      // each rib bends what is behind it
    vec3 c = field(p, w);
    c *= 1. - .34 * smoothstep(.12, .5, abs(f));
    c += field(p + vec2(.05, .0), w) * .35 * smoothstep(.36, .5, f);
    c = mix(vec3(.061), c, smoothstep(-.05, .55, uv.y));
    c += (hash(gl_FragCoord.xy + fract(t)) - .5) * .014;
    gl_FragColor = vec4(pow(max(c, 0.), vec3(.86)), 1.);
  }`;

const RIBS = 26;

export function Light() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false });
    if (!canvas || !gl) return;

    const prog = gl.createProgram()!;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(prog, shader);
    }
    gl.bindAttribLocation(prog, 0, "a");
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const at = (name: string) => gl.getUniformLocation(prog, name);
    const uRes = at("res");
    const uTime = at("t");
    const uMouse = at("m");
    gl.uniform1f(at("ribs"), RIBS);
    gl.uniform1f(at("seed"), 0);

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let visible = false;
    let clock = 8;
    let last = 0;
    let awake = 10; // drifts while someone is here, and rests when the page is idle
    let mx = 0;
    let my = 0;
    let tx = 0;
    let ty = 0;

    const draw = (now: number) => {
      raf = 0;
      mx += (tx - mx) * 0.04;
      my += (ty - my) * 0.04;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uMouse, mx, my);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      awake = Math.max(0, awake - dt);
      clock += dt * Math.min(1, awake / 3);
      gl.uniform1f(uTime, still ? 8 : clock);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (visible && !still && awake > 0) raf = requestAnimationFrame(draw);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };

    const resize = new ResizeObserver(([entry]) => {
      const density = Math.min(devicePixelRatio, 1.5);
      canvas.width = Math.round(entry.contentRect.width * density);
      canvas.height = Math.round(entry.contentRect.height * density);
      gl.viewport(0, 0, canvas.width, canvas.height);
      kick();
    });
    resize.observe(canvas);

    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) kick();
    });
    seen.observe(canvas);

    const move = (e: PointerEvent) => {
      if (!visible || still || e.pointerType === "touch") return;
      awake = Math.max(awake, 6);
      tx = (e.clientX / innerWidth - 0.5) * 2;
      ty = (0.5 - e.clientY / innerHeight) * 2;
      kick();
    };
    window.addEventListener("pointermove", move, { passive: true });
    setReady(true);

    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      seen.disconnect();
      window.removeEventListener("pointermove", move);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return (
    <div className={classes.light} aria-hidden>
      <canvas ref={canvasRef} data-ready={ready || undefined} />
    </div>
  );
}
