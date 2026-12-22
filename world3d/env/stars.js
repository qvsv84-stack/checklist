/* Stars — twinkle via shader */
(function(){
  "use strict";
  if (window.W3DStars) return;

  window.W3DStars = function(){
    let points = null;

    return {
      get object(){ return points; },
      init(scene){
        const THREE = window.THREE;
        const COUNT = 700;
        const pos = new Float32Array(COUNT * 3);
        const col = new Float32Array(COUNT * 3);
        const phase = new Float32Array(COUNT);

        for (let i = 0; i < COUNT; i++){
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(Math.random() * 0.85);
          const r = 450;
          const x = r * Math.sin(phi) * Math.cos(theta);
          const y = Math.abs(r * Math.cos(phi)) + 25;
          const z = r * Math.sin(phi) * Math.sin(theta);
          pos[i*3] = x; pos[i*3+1] = y; pos[i*3+2] = z;

          const tint = Math.random();
          let c;
          if (tint < 0.33) c = [1, 1, 1];
          else if (tint < 0.66) c = [0.82, 0.93, 1.0];
          else c = [1.0, 0.94, 0.76];
          col[i*3] = c[0]; col[i*3+1] = c[1]; col[i*3+2] = c[2];
          phase[i] = Math.random() * Math.PI * 2;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

        const mat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uSize: { value: 2.2 } },
          transparent: true, depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader: `
            uniform float uTime;
            uniform float uSize;
            attribute float aPhase;
            attribute vec3 color;
            varying vec3 vColor;
            varying float vTwinkle;
            void main(){
              vColor = color;
              vTwinkle = 0.45 + 0.55 * sin(uTime * 2.2 + aPhase);
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              gl_PointSize = uSize * (0.7 + 0.7 * vTwinkle) * (400.0 / -mv.z);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            varying vec3 vColor;
            varying float vTwinkle;
            void main(){
              vec2 d = gl_PointCoord - vec2(0.5);
              float r2 = dot(d, d);
              if (r2 > 0.25) discard;
              float alpha = (1.0 - r2 * 4.0) * vTwinkle;
              gl_FragColor = vec4(vColor, alpha);
            }
          `
        });

        points = new THREE.Points(geo, mat);
      },
      update(dt, t){
        if (points && points.material) points.material.uniforms.uTime.value = t;
      },
      dispose(){
        if (points){
          if (points.geometry) points.geometry.dispose();
          if (points.material) points.material.dispose();
        }
        points = null;
      }
    };
  };
})();
