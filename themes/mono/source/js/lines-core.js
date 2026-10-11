// Six Lines（ShaderToy DtXfDr 复刻）— 首页背景核心
// 6 条正弦波线：暗色主题保持深底光带，亮色主题用浅底 + 低饱和粉蓝线。
// 版权：ShaderToy DtXfDr 原作者（教育学习复刻，勿公开分发/商用）。
import * as THREE from 'three';

export function initLines(container, theme) {
  var renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  var camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  var clock = new THREE.Clock();
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SPEED = 0.35; // 慢速，背景感

  var uniforms = {
    uTime:       { value: 0 },
    uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    uLight:      { value: theme === 'light' ? 1 : 0 }
  };

  var vertexShader = `
    void main() { gl_Position = vec4(position, 1.0); }
  `;

  var fragmentShader = `
    uniform float uTime;
    uniform vec2  uResolution;
    uniform float uLight;

    #define S smoothstep

    float lineMask(vec2 uv, float speed, float height) {
      float env  = 1.0 - S(0., 1., abs(uv.x));
      uv.y += env * sin(uTime * speed + uv.x * height) * .2;
      float fade = .06 * S(.2, .9, abs(uv.x));
      float line = 1.0 - S(0., max(fade, 1e-4), abs(uv.y) - .004);
      float edge = 1.0 - S(.3, 1., abs(uv.x));
      return line * edge;
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy - .5 * uResolution.xy) / uResolution.y;
      // 暗色：深底 + 加法光带；亮色：浅底 + 低饱和粉蓝线
      vec3 bgDark  = vec3(0.035 + 0.01 * uv.y, 0.030 + 0.008 * uv.y, 0.040 + 0.010 * uv.y);
      vec3 bgLight = mix(vec3(0.965, 0.970, 0.982), vec3(0.982, 0.982, 0.992), uv.y * 0.5 + 0.5);
      vec4 O = vec4(mix(bgDark, bgLight, uLight), 1.0);

      for (float i = 0.; i <= 5.; i += 1.) {
        float t = i / 5.;
        float mask = lineMask(uv, 0.45 + t * 0.35, 4. + t);
        if (uLight > 0.5) {
          vec3 col = mix(vec3(0.76, 0.55, 0.65), vec3(0.33, 0.52, 0.74), t);
          O.rgb = mix(O.rgb, col, mask * (0.36 + 0.08 * t));
        } else {
          vec3 col = vec3(.2 + t * .7, .2 + t * .4, 0.3 + t * 0.3);
          O.rgb += mask * col;
        }
      }
      gl_FragColor = O;
    }
  `;

  var material = new THREE.ShaderMaterial({ uniforms: uniforms, vertexShader: vertexShader, fragmentShader: fragmentShader, depthTest: false, depthWrite: false, transparent: true });
  var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);

  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    renderer.getDrawingBufferSize(uniforms.uResolution.value);
    camera.left = -1; camera.right = 1; camera.top = 1; camera.bottom = -1;
    camera.updateProjectionMatrix();
    if (reduceMotion) renderer.render(scene, camera);
  }
  window.addEventListener('resize', resize);

  // 渐入：canvas opacity 0 → 1（1.5s ease-out，延迟 60ms 保证过渡触发）
  var canvas = renderer.domElement;
  canvas.style.opacity = '0';
  canvas.style.transition = 'opacity 1.5s ease-out';
  if (!reduceMotion) setTimeout(function () { canvas.style.opacity = '1'; }, 60);

  function animate() {
    requestAnimationFrame(animate);
    var dt = clock.getDelta();
    uniforms.uTime.value += dt * SPEED;
    renderer.render(scene, camera);
  }

  resize();
  if (reduceMotion) {
    // 固定相位渲染一帧，不跑 rAF 循环
    uniforms.uTime.value = 3.2;
    canvas.style.transition = 'none';
    canvas.style.opacity = '1';
    renderer.render(scene, camera);
  } else {
    animate();
  }

  return {
    setTheme: function (nextTheme) {
      uniforms.uLight.value = nextTheme === 'light' ? 1 : 0;
      if (reduceMotion) renderer.render(scene, camera);
    }
  };
}
